'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { apiFetch, clearSession, decodeJwtPayload, getToken, saveSession, type ApiEnvelope } from '@/lib/api';
import { UserDrawer } from '@/components/drawers/UserDrawer';
import { PostDrawer } from '@/components/drawers/PostDrawer';
import { ReportDrawer } from '@/components/drawers/ReportDrawer';
import { TransactionModal } from '@/components/drawers/TransactionModal';
import { GlobalSearchModal } from '@/components/drawers/GlobalSearchModal';
import { FeeModal } from '@/components/drawers/FeeModal';
import { PaystackModeModal } from '@/components/drawers/PaystackModeModal';
import { CheckIcon, XIcon, AlertIcon } from '@/components/Icons';
import type { PaystackModeStatus } from '@/lib/types';

interface AuthContextValue {
  ready: boolean;
  token: string | null;
  loginRequest: (
    email: string,
    password: string,
    remember: boolean,
  ) => Promise<{ requires2fa: true; challengeToken: string } | { requires2fa: false }>;
  loginChallenge: (challengeToken: string, code: string, remember: boolean) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <Providers>');
  return ctx;
}

type ToastKind = 'success' | 'error' | 'info';

interface UiContextValue {
  toast: (message: string, kind?: ToastKind) => void;
  dataVersion: number;
  bumpDataVersion: () => void;
  openUser: (id: string) => void;
  openReport: (id: string) => void;
  openTransaction: (id: string) => void;
  openPost: (id: string) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  feeOpen: boolean;
  setFeeOpen: (open: boolean) => void;
  paystackModeOpen: boolean;
  setPaystackModeOpen: (open: boolean) => void;
  paystackModeStatus: PaystackModeStatus | null;
}

const UiContext = createContext<UiContextValue | null>(null);

export function useUi(): UiContextValue {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUi must be used inside <Providers>');
  return ctx;
}

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

interface SignInPayload {
  access_token?: string;
  refresh_token?: string;
  requires2fa?: boolean;
  challengeToken?: string;
}

const AUTH_CHANGE_EVENT = 'kova-admin-auth-change';

function subscribeAuth(onChange: () => void): () => void {
  window.addEventListener(AUTH_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function notifyAuthChanged(): void {
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

function getServerTokenSnapshot(): string | null {
  return null;
}

function subscribeAlwaysMounted(): () => void {
  return () => {};
}

export function Providers({ children }: { children: ReactNode }) {
  const token = useSyncExternalStore(subscribeAuth, getToken, getServerTokenSnapshot);
  const ready = useSyncExternalStore(
    subscribeAlwaysMounted,
    () => true,
    () => false,
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState<string | null>(null);
  const [postId, setPostId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [feeOpen, setFeeOpen] = useState(false);
  const [paystackModeOpen, setPaystackModeOpen] = useState(false);
  const [paystackModeStatus, setPaystackModeStatus] = useState<PaystackModeStatus | null>(null);
  const toastId = useRef(0);

  const toast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  }, []);

  // Warn once per token when the 15-minute access token is about to expire.
  // The silent refresh flow renews it on the next API call, so this is a
  // heads-up, not a hard logout.
  const warnedForExp = useRef<number | null>(null);
  useEffect(() => {
    const checkExpiry = () => {
      const claims = decodeJwtPayload(getToken());
      const exp = typeof claims?.exp === 'number' ? claims.exp : null;
      if (!exp || warnedForExp.current === exp) return;
      const remaining = exp - Math.floor(Date.now() / 1000);
      if (remaining > 0 && remaining < 120) {
        warnedForExp.current = exp;
        toast('Your session expires in about 2 minutes — it will refresh automatically on your next action.', 'info');
      }
    };
    checkExpiry();
    const timer = setInterval(checkExpiry, 30_000);
    return () => clearInterval(timer);
  }, [toast]);

  const loginRequest = useCallback<AuthContextValue['loginRequest']>(
    async (email, password, remember) => {
      const payload = await apiFetch<ApiEnvelope<SignInPayload> & SignInPayload>('/auth/signin/email', {
        method: 'POST',
        body: { email, password },
        unauthenticated: true,
      });
      if (payload.requires2fa && payload.challengeToken) {
        return { requires2fa: true, challengeToken: payload.challengeToken };
      }
      if (!payload.access_token) throw new Error('Sign-in succeeded but no session token was returned.');
      saveSession(payload.access_token, payload.refresh_token, remember);
      notifyAuthChanged();
      return { requires2fa: false };
    },
    [],
  );

  const loginChallenge = useCallback<AuthContextValue['loginChallenge']>(
    async (challengeToken, code, remember) => {
      const payload = await apiFetch<ApiEnvelope<SignInPayload> & SignInPayload>('/auth/2fa/challenge', {
        method: 'POST',
        body: { challengeToken, code },
        unauthenticated: true,
      });
      if (!payload.access_token) throw new Error('Verification succeeded but no session token was returned.');
      saveSession(payload.access_token, payload.refresh_token, remember);
      notifyAuthChanged();
    },
    [],
  );

  const logout = useCallback(() => {
    clearSession();
    notifyAuthChanged();
    setUserId(null);
    setReportId(null);
    setTransactionId(null);
    setPostId(null);
    setSearchOpen(false);
    setFeeOpen(false);
    setPaystackModeOpen(false);
  }, []);

  const bumpDataVersion = useCallback(() => setDataVersion((v) => v + 1), []);

  // Current Paystack mode for the topbar badge and mode-scoped data views.
  // ADMIN-only endpoint: moderators (403) and signed-out states stay null,
  // which hides the badge. Refetched whenever dataVersion bumps (the mode
  // modal bumps it after a successful switch).
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiFetch<ApiEnvelope<PaystackModeStatus>>('/admin/settings/paystack-mode')
      .then((payload) => {
        if (!cancelled) setPaystackModeStatus(payload.data);
      })
      .catch(() => {
        if (!cancelled) setPaystackModeStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, dataVersion]);

  const ui = useMemo<UiContextValue>(
    () => ({
      toast,
      dataVersion,
      bumpDataVersion,
      openUser: (id) => setUserId(id),
      openReport: (id) => setReportId(id),
      openTransaction: (id) => setTransactionId(id),
      openPost: (id) => setPostId(id),
      searchOpen,
      setSearchOpen,
      feeOpen,
      setFeeOpen,
      paystackModeOpen,
      setPaystackModeOpen,
      paystackModeStatus,
    }),
    [toast, dataVersion, bumpDataVersion, searchOpen, feeOpen, paystackModeOpen, paystackModeStatus],
  );

  const auth = useMemo<AuthContextValue>(
    () => ({ ready, token, loginRequest, loginChallenge, logout }),
    [ready, token, loginRequest, loginChallenge, logout],
  );

  return (
    <AuthContext.Provider value={auth}>
      <UiContext.Provider value={ui}>
        {children}
        {/* Keyed remounts: each drawer/modal starts with clean form state per entity/open. */}
        <UserDrawer key={userId ?? 'closed'} userId={userId} onClose={() => setUserId(null)} />
        <ReportDrawer key={reportId ?? 'closed'} reportId={reportId} onClose={() => setReportId(null)} />
        <TransactionModal key={transactionId ?? 'closed'} transactionId={transactionId} onClose={() => setTransactionId(null)} />
        <PostDrawer key={postId ?? 'closed'} postId={postId} onClose={() => setPostId(null)} />
        <GlobalSearchModal key={searchOpen ? 'open' : 'closed'} open={searchOpen} onClose={() => setSearchOpen(false)} />
        <FeeModal key={feeOpen ? 'open' : 'closed'} open={feeOpen} onClose={() => setFeeOpen(false)} />
        <PaystackModeModal key={paystackModeOpen ? 'open' : 'closed'} open={paystackModeOpen} onClose={() => setPaystackModeOpen(false)} />
        <div className="toast-container" aria-live="polite" aria-atomic="false">
          {toasts.map((item) => (
            <div key={item.id} className={`toast toast-${item.kind}`} role={item.kind === 'error' ? 'alert' : 'status'}>
              <span aria-hidden="true" style={{ display: 'inline-flex', color: item.kind === 'error' ? 'var(--status-failed)' : item.kind === 'info' ? 'var(--info-accent)' : 'var(--kova-emerald-dark)' }}>
                {item.kind === 'error' ? <AlertIcon size={18} /> : item.kind === 'info' ? <AlertIcon size={18} /> : <CheckIcon size={18} />}
              </span>
              <span style={{ flex: 1 }}>{item.message}</span>
              <button
                type="button"
                className="btn btn-icon"
                style={{ width: 36, height: 36, minHeight: 36 }}
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== item.id))}
              >
                <XIcon size={14} />
              </button>
            </div>
          ))}
        </div>
      </UiContext.Provider>
    </AuthContext.Provider>
  );
}
