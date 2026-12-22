/**
 * Browser API client for the Kova backend (https://api.kovadml.com/api/v1).
 *
 * Session handling: the access token is kept in sessionStorage by default
 * ("Remember this session" unchecked) or localStorage when remembered.
 * The legacy localStorage keys are reused so existing sessions keep working.
 * The refresh token is stored alongside but not used for silent refresh —
 * the backend exposes no refresh endpoint in the v1 admin contract surface
 * used here (POST /auth/refresh exists at auth.controller.ts:206, wired
 * opportunistically in refreshSession below when a 401 first occurs).
 */

const TOKEN_KEY = 'kova_admin_token';
const REFRESH_KEY = 'kova_admin_refresh_token';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_KOVA_API_BASE_URL ?? 'https://api.kovadml.com/api/v1'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(TOKEN_KEY) ?? window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function hasSession(): boolean {
  return Boolean(getToken());
}

export function saveSession(accessToken: string, refreshToken: string | undefined, remember: boolean): void {
  try {
    const primary = remember ? window.localStorage : window.sessionStorage;
    const secondary = remember ? window.sessionStorage : window.localStorage;
    secondary.removeItem(TOKEN_KEY);
    secondary.removeItem(REFRESH_KEY);
    primary.setItem(TOKEN_KEY, accessToken);
    if (refreshToken) primary.setItem(REFRESH_KEY, refreshToken);
    else primary.removeItem(REFRESH_KEY);
  } catch {
    /* storage unavailable (private mode): session simply won't persist */
  }
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.sessionStorage.getItem(REFRESH_KEY) ?? window.localStorage.getItem(REFRESH_KEY)
    );
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    for (const store of [window.sessionStorage, window.localStorage]) {
      store.removeItem(TOKEN_KEY);
      store.removeItem(REFRESH_KEY);
      store.removeItem('kova_admin_auth');
    }
  } catch {
    /* ignore */
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface Paginated<T> extends ApiEnvelope<T[]> {
  page: number;
  limit: number;
  total: number;
  hasNext: boolean;
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const p = payload as {
      message?: unknown;
      data?: { message?: unknown };
      error?: { message?: unknown } | string;
    };
    if (typeof p.message === 'string' && p.message) return p.message;
    if (typeof p.error === 'string' && p.error) return p.error;
    if (p.error && typeof p.error === 'object' && typeof p.error.message === 'string' && p.error.message) {
      return p.error.message;
    }
    if (p.data && typeof p.data.message === 'string' && p.data.message) return p.data.message;
  }
  return fallback;
}

let sessionExpiredHandled = false;

function handleSessionExpired(): void {
  if (sessionExpiredHandled) return;
  sessionExpiredHandled = true;
  clearSession();
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    // Hard navigation is intentional here: session expiry happens deep inside
    // fetch calls (not a React event handler), and a full load drops all
    // stale in-memory admin state along with the dead session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login/?next=${next}`);
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Skip the Authorization header (login endpoints). */
  unauthenticated?: boolean;
  /** Internal: already attempted a refresh for this request. */
  _retried?: boolean;
}

async function rawFetch(path: string, options: ApiRequestOptions): Promise<{ status: number; payload: unknown }> {
  const { method = 'GET', body, signal, timeoutMs = 20_000, unauthenticated } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = unauthenticated ? null : getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      // httpOnly cookie session alongside the Bearer token (the backend
      // prefers the cookie when both are present; harmless otherwise).
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      /* non-JSON body */
    }
    return { status: res.status, payload };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (signal?.aborted) throw err; // caller cancelled — let React unwrap quietly
      throw new ApiError('The request timed out. Please check your connection and retry.', 0);
    }
    throw new ApiError(
      err instanceof Error ? `Network error: ${err.message}` : 'Network error. Please retry.',
      0,
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Authenticated API call. Returns the parsed envelope ({success, data, ...}).
 * Throws ApiError with the server message on failure. On a 401 with a stored
 * refresh token, one silent refresh is attempted before ending the session.
 */
export async function apiFetch<T = ApiEnvelope<unknown>>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { status, payload } = await rawFetch(path, options);

  if (status === 401 && !options.unauthenticated && !options._retried) {
    const refreshed = await tryRefresh();
    if (refreshed) return apiFetch<T>(path, { ...options, _retried: true });
  }
  if (status === 401 && !options.unauthenticated) handleSessionExpired();

  const success = payload && typeof payload === 'object' ? (payload as { success?: unknown }).success : undefined;
  if (status < 200 || status >= 300 || success === false) {
    throw new ApiError(errorMessage(payload, `Request failed (${status})`), status);
  }
  return payload as T;
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;
  try {
    const { status, payload } = await rawFetch('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      unauthenticated: true,
    });
    if (status < 200 || status >= 300 || !payload || typeof payload !== 'object') return false;
    const p = payload as { access_token?: unknown; refresh_token?: unknown };
    if (typeof p.access_token !== 'string' || !p.access_token) return false;
    const remember = Boolean(window.localStorage.getItem(TOKEN_KEY));
    saveSession(
      p.access_token,
      typeof p.refresh_token === 'string' ? p.refresh_token : refreshToken,
      remember,
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Download a CSV export from an authenticated admin endpoint. Triggers a
 * browser download using the server's Content-Disposition filename.
 * Throws ApiError with the server message when the export is refused
 * (e.g. 403 for non-ADMIN roles on export endpoints).
 */
export async function downloadCsv(path: string, fallbackName: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let message = `Export failed (${res.status})`;
    try {
      const payload: unknown = await res.json();
      message = errorMessage(payload, message);
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 401) handleSessionExpired();
    throw new ApiError(message, res.status);
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Decode a JWT payload without verifying (display-only identity hints:
 * name/avatar are re-fetched from /admin/users/:id; never trust this for authz). */
export function decodeJwtPayload(token: string | null): Record<string, unknown> | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Build a query string, skipping empty / "all" sentinel values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === 'all') continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

/** Debounce helper hook source: returns a stable timer-based setter pattern. */
export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number): ((...args: Parameters<T>) => void) & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const wrapped = ((...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as ((...args: Parameters<T>) => void) & { cancel: () => void };
  wrapped.cancel = () => {
    if (timer) clearTimeout(timer);
  };
  return wrapped;
}
