/** Display formatting helpers. Backend money values are kobo (BigInt strings). */
import type { ChartMetric, ChartPoint } from './types';

export function formatPoint(point: ChartPoint, metric: ChartMetric): string {
  return metric === 'volume' ? `${formatCount(point.volume)} orders` : formatKobo(pointValueKobo(point, metric));
}

function pointValueKobo(point: ChartPoint, metric: ChartMetric): number {
  const raw = metric === 'value' ? point.value : metric === 'revenue' ? point.revenue : point.profit;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Format a kobo amount as naira: kobo "1159000000" -> "₦11,590,000".
 * String-based so values beyond Number.MAX_SAFE_INTEGER stay exact.
 */
export function formatKobo(kobo: string | number | bigint | null | undefined): string {
  if (kobo === null || kobo === undefined || kobo === '') return '₦0';
  let raw: string;
  try {
    raw = BigInt(typeof kobo === 'number' ? Math.trunc(kobo) : kobo).toString();
  } catch {
    const n = Number(kobo);
    if (!Number.isFinite(n)) return '₦0';
    raw = BigInt(Math.trunc(n)).toString();
  }
  const negative = raw.startsWith('-');
  const digits = (negative ? raw.slice(1) : raw).padStart(3, '0');
  const units = digits.slice(0, -2).replace(/^0+(?=\d)/, '');
  const cents = digits.slice(-2);
  const grouped = units.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = cents === '00' ? '' : `.${cents}`;
  return `${negative ? '-' : ''}₦${grouped}${fraction}`;
}

export function formatCount(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return String(value);
  return Math.round(n).toLocaleString('en-US');
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function personName(user: {
  firstname?: string | null;
  lastname?: string | null;
  username?: string | null;
  name?: string | null;
} | null | undefined): string {
  if (!user) return 'Unknown';
  if (typeof user.name === 'string' && user.name.trim()) return user.name.trim();
  const name = [user.firstname, user.lastname].filter(Boolean).join(' ').trim();
  return name || user.username || 'Unknown';
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'K';
}

/** Today in Africa/Lagos (the backend's analytics timezone) as YYYY-MM-DD. */
export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isoDaysFromToday(daysAgo: number): string {
  const now = new Date();
  const shifted = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(shifted);
}

export function monthStartISO(): string {
  return `${todayISO().slice(0, 7)}-01`;
}

export function lastMonthRange(): { from: string; to: string } {
  const today = todayISO();
  const [y, m] = today.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1, 0)); // last day of previous month
  const from = `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const to = `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, '0')}-${String(last.getUTCDate()).padStart(2, '0')}`;
  return { from, to };
}

export function yearStartISO(): string {
  return `${todayISO().slice(0, 4)}-01-01`;
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = Date.parse(`${fromISO}T00:00:00Z`);
  const b = Date.parse(`${toISO}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000) + 1;
}

export function shortId(id: string | null | undefined): string {
  if (!id) return '—';
  return id.length > 13 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}
