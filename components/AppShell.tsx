'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiFetch, decodeJwtPayload, qs, type ApiEnvelope } from '@/lib/api';
import { Avatar } from '@/components/Avatar';
import type { AdminUserDetail } from '@/lib/types';
import { useAuth, useUi } from '@/components/providers';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  AlertIcon,
  BadgeCheckIcon,
  ChatIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CrownIcon,
  GridIcon,
  ImageIcon,
  KeyboardIcon,
  LogoutIcon,
  MenuIcon,
  PackageIcon,
  PercentIcon,
  ScrollIcon,
  SearchIcon,
  SettingsIcon,
  ShoppingBagIcon,
  TagIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from '@/components/Icons';
import { useDialogLifecycle } from '@/lib/useDialog';

const NAV_CORE = [
  { href: '/dashboard', label: 'Dashboard', icon: GridIcon, page: 'dashboard' },
  { href: '/users', label: 'Users', icon: UsersIcon, page: 'users' },
  { href: '/reports', label: 'Reports', icon: AlertIcon, page: 'reports' },
] as const;

const NAV_PLATFORM = [
  { href: '/verifications', label: 'Verifications', icon: BadgeCheckIcon, page: 'verifications', adminOnly: true },
  { href: '/posts', label: 'Listings', icon: PackageIcon, page: 'posts', adminOnly: false },
  { href: '/transactions', label: 'Transactions', icon: WalletIcon, page: 'transactions', adminOnly: false },
  { href: '/referrals', label: 'Referrals', icon: PercentIcon, page: 'referrals', adminOnly: true },
  { href: '/orders', label: 'Orders', icon: ShoppingBagIcon, page: 'orders', adminOnly: false },
  { href: '/conversations', label: 'Conversations', icon: ChatIcon, page: 'conversations', adminOnly: true },
  { href: '/media', label: 'Media', icon: ImageIcon, page: 'media', adminOnly: false },
  { href: '/categories', label: 'Categories', icon: TagIcon, page: 'categories', adminOnly: true },
  { href: '/plans', label: 'Plans', icon: CrownIcon, page: 'plans', adminOnly: true },
  { href: '/audit-logs', label: 'Audit Logs', icon: ScrollIcon, page: 'audit-logs', adminOnly: true },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout, token } = useAuth();
  const { dataVersion, setSearchOpen, setFeeOpen, setPaystackModeOpen, paystackModeStatus } = useUi();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingReports, setPendingReports] = useState<number | null>(null);
  const [feeRate, setFeeRate] = useState<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const subscribeCollapsed = useCallback((onChange: () => void) => {
    window.addEventListener('storage', onChange);
    window.addEventListener('kova-sidebar-collapsed', onChange);
    return () => {
      window.removeEventListener('storage', onChange);
      window.removeEventListener('kova-sidebar-collapsed', onChange);
    };
  }, []);
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    () => {
      try {
        return localStorage.getItem('kova-sidebar-collapsed') === '1';
      } catch {
        return false;
      }
    },
    () => false,
  );

  function toggleCollapsed() {
    try {
      localStorage.setItem('kova-sidebar-collapsed', collapsed ? '0' : '1');
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event('kova-sidebar-collapsed'));
  }

  useEffect(() => {
    if (!sidebarOpen) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shortcutsRef = useDialogLifecycle(shortcutsOpen, () => setShortcutsOpen(false));

  // "?" opens the shortcuts help (when not typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      e.preventDefault();
      setShortcutsOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Ctrl/Cmd+K opens global search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setSearchOpen]);

  // Pending-reports badge (single count probe; refreshes after mutations).
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<ApiEnvelope<unknown> & { total?: number }>(`/admin/reports${qs({ limit: 1, status: 'PENDING' })}`, {
      signal: controller.signal,
    })
      .then((payload) => setPendingReports(payload.total ?? 0))
      .catch(() => setPendingReports(null));
    return () => controller.abort();
  }, [dataVersion]);

  // Signed-in admin identity: name/avatar/role from their own user record.
  const [fetchedProfile, setFetchedProfile] = useState<{ name: string; avatar: string | null; role: string | null } | null>(null);
  const fallbackProfile = useMemo(() => {
    const claims = decodeJwtPayload(token);
    const email = typeof claims?.email === 'string' ? claims.email : null;
    const role = typeof claims?.role === 'string' ? claims.role : null;
    return email ? { name: email.split('@')[0], avatar: null as string | null, role } : null;
  }, [token]);
  const adminProfile = fetchedProfile ?? fallbackProfile;
  useEffect(() => {
    const claims = decodeJwtPayload(token);
    const userId = typeof claims?.id === 'string' ? claims.id : null;
    if (!userId) return;
    const controller = new AbortController();
    apiFetch<ApiEnvelope<AdminUserDetail>>(`/admin/users/${encodeURIComponent(userId)}`, { signal: controller.signal })
      .then((payload) => {
        setFetchedProfile({
          name: payload.data.name,
          avatar: payload.data.profilePicture ?? null,
          role: payload.data.role,
        });
      })
      .catch(() => {
        /* keep the token-claims fallback identity */
      });
    return () => controller.abort();
  }, [token]);

  const adminRoleLabel = adminProfile?.role
    ? { SUPERADMIN: 'Super Administrator', ADMIN: 'Administrator', MODERATOR: 'Moderator', MERCHANT: 'Merchant', CUSTOMER: 'Customer' }[adminProfile.role] ?? adminProfile.role
    : 'Administrator';

  // Platform fee pill (ADMIN-only endpoint; moderators see an em dash).
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<ApiEnvelope<{ ratePercent: number }>>('/admin/settings/platform-fee', { signal: controller.signal })
      .then((payload) => setFeeRate(payload.data.ratePercent))
      .catch(() => setFeeRate(null));
    return () => controller.abort();
  }, [dataVersion]);

  function handleLogout() {
    logout();
    router.replace('/login');
  }

  const todayLabel = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <div className="app-layout" data-sidebar={collapsed ? 'collapsed' : 'expanded'}>
      <div
        className={`sidebar-overlay${sidebarOpen ? ' active' : ''}`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />

      <aside id="primary-sidebar" className={`sidebar${sidebarOpen ? ' mobile-open' : ''}`} aria-label="Primary">
        <div className="sidebar-header">
          <Link href="/dashboard" className="sidebar-logo-link" title="KOVA Admin" aria-label="KOVA Admin dashboard" onClick={() => setSidebarOpen(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/kova_logo.png"
              alt="Kova Logo"
              className="sidebar-logo"
              onError={(e) => {
                e.currentTarget.src = '/images/kova_logo.svg';
              }}
            />
          </Link>
          <button
            ref={closeBtnRef}
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <XIcon size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Admin sections">
          <div className="nav-section-title">Core Management</div>
          {NAV_CORE.map((item) => {
            const Icon = item.icon;
            const active = pathname?.startsWith(item.href) ?? false;
            return (
              <Link key={item.page} href={item.href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => setSidebarOpen(false)} title={collapsed ? item.label : undefined}>
                <span className="nav-item-icon">
                  <Icon size={18} />
                </span>
                <span className="nav-label">{item.label}</span>
                {item.page === 'reports' && pendingReports !== null && pendingReports > 0 ? (
                  <span className="nav-badge" aria-label={`${pendingReports} new reports`}>{pendingReports}</span>
                ) : null}
              </Link>
            );
          })}

          <div className="nav-section-title" style={{ marginTop: 20 }}>Platform</div>
          {NAV_PLATFORM.filter((item) => !item.adminOnly || adminProfile?.role === 'ADMIN' || adminProfile?.role === 'SUPERADMIN').map((item) => {
            const Icon = item.icon;
            const active = pathname?.startsWith(item.href) ?? false;
            return (
              <Link key={item.page} href={item.href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => setSidebarOpen(false)} title={collapsed ? item.label : undefined}>
                <span className="nav-item-icon">
                  <Icon size={18} />
                </span>
                <span className="nav-label">{item.label}</span>
              </Link>
            );
          })}

          <div className="nav-section-title" style={{ marginTop: 20 }}>Platform Quick-Tools</div>

          <button
            type="button"
            className="nav-item nav-search-trigger"
            onClick={() => setSearchOpen(true)}
            aria-label="Search anything (Control K)"
          >
            <span className="nav-search-icon" aria-hidden="true">
              <SearchIcon size={16} />
            </span>
            <span className="nav-search-text">
              <span className="nav-search-label">Search Anything</span>
              <span className="nav-search-hint">Users · listings · txns</span>
            </span>
            <kbd>Ctrl+K</kbd>
          </button>

          <button type="button" className="nav-item" onClick={() => setFeeOpen(true)} title={collapsed ? 'Platform Fee Settings' : undefined}>
            <span className="nav-item-icon">
              <SettingsIcon size={18} />
            </span>
            <span className="nav-label">Platform Fee Settings</span>
          </button>

          <button type="button" className="nav-item" onClick={() => setPaystackModeOpen(true)} title={collapsed ? 'Paystack Mode (Sandbox / Live)' : undefined}>
            <span className="nav-item-icon">
              <WalletIcon size={18} />
            </span>
            <span className="nav-label">Paystack Mode</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="admin-card">
            <Avatar url={adminProfile?.avatar} name={adminProfile?.name ?? 'Kova Administrator'} />
            <div className="admin-info">
              <span className="admin-name">{adminProfile?.name ?? 'Kova Administrator'}</span>
              <span className="admin-role">{adminRoleLabel}</span>
            </div>
          </div>
          <div className="sidebar-actions">
            <button
              type="button"
              className="sidebar-collapse-btn"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRightIcon size={16} /> : <ChevronLeftIcon size={16} />}
            </button>
            <button type="button" className="btn-sidebar-action logout" onClick={handleLogout} title="Safely sign out of admin session" aria-label="Logout">
              <LogoutIcon size={14} />
              <span className="logout-label">Logout</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={sidebarOpen}
              aria-controls="primary-sidebar"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              <MenuIcon size={20} />
            </button>

            <button type="button" className="global-search-trigger" onClick={() => setSearchOpen(true)} aria-label="Global search">
              <SearchIcon size={16} />
              <span>Search users, products, properties, transactions, reports…</span>
              <kbd>Ctrl+K</kbd>
            </button>
          </div>

          <div className="topbar-right">
            {paystackModeStatus ? (
              <button
                type="button"
                className="platform-pill"
                onClick={() => setPaystackModeOpen(true)}
                title={
                  paystackModeStatus.mode === 'live'
                    ? 'Paystack LIVE mode — real charges. Click to switch.'
                    : 'Paystack SANDBOX mode — test keys, no real charges. Click to switch.'
                }
                aria-label={`Paystack mode: ${paystackModeStatus.mode === 'live' ? 'Live' : 'Sandbox'}. Open Paystack mode settings.`}
                style={
                  paystackModeStatus.mode === 'live'
                    ? { background: 'var(--status-failed-bg)', borderColor: 'var(--badge-danger-border)', color: 'var(--danger-emphasis)' }
                    : { background: 'var(--status-pending-bg)', borderColor: 'var(--badge-warning-border)', color: 'var(--warning-emphasis)' }
                }
              >
                <span
                  className="live-indicator-dot"
                  aria-hidden="true"
                  style={{ backgroundColor: paystackModeStatus.mode === 'live' ? 'var(--status-failed)' : 'var(--warning-emphasis)' }}
                />
                <span>{paystackModeStatus.mode === 'live' ? 'LIVE' : 'SANDBOX'}</span>
              </button>
            ) : null}

            <button
              type="button"
              className="platform-pill"
              onClick={() => setFeeOpen(true)}
              title="Configurable platform fee rate"
              style={{ fontFamily: 'inherit' }}
            >
              <span className="live-indicator-dot" aria-hidden="true" />
              <span>Fee: {feeRate !== null ? `${feeRate}%` : '—'}</span>
            </button>

            <div className="topbar-date-pill">
              <span>Platform Date:</span>
              <strong style={{ color: 'var(--text-main)' }}>{todayLabel}</strong>
            </div>

            <button
              type="button"
              className="btn btn-icon btn-outline"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <KeyboardIcon size={18} />
            </button>

            <ThemeToggle />

            <span title={adminProfile?.name ? `Signed in as ${adminProfile.name}` : undefined} aria-label={adminProfile?.name ? `Signed in as ${adminProfile.name}` : undefined} role="img" style={{ display: 'inline-flex' }}>
              <Avatar url={adminProfile?.avatar} name={adminProfile?.name ?? 'Kova Administrator'} className="admin-topbar-avatar" />
            </span>
          </div>
        </header>

        {children}
      </main>

      {shortcutsOpen ? (
        <div className="modal-overlay active" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setShortcutsOpen(false); }}>
          <div className="modal-dialog" ref={shortcutsRef} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" tabIndex={-1} style={{ maxWidth: 420 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Keyboard shortcuts</h3>
              <button type="button" className="btn btn-icon btn-outline" onClick={() => setShortcutsOpen(false)} aria-label="Close shortcuts">
                <XIcon size={16} />
              </button>
            </div>
            <div style={{ display: 'grid', gap: 10, fontSize: '0.86rem' }}>
              {[
                ['Ctrl + K (⌘K on Mac)', 'Open global search'],
                ['↑ / ↓ + Enter', 'Navigate and open a search result'],
                ['Esc', 'Close dialog, drawer, or mobile menu'],
                ['Tab / Shift + Tab', 'Move through controls (trapped inside dialogs)'],
                ['?', 'This shortcuts help'],
              ].map(([keys, desc]) => (
                <div key={keys} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <kbd style={{ fontFamily: 'inherit', fontSize: '0.74rem', fontWeight: 700, background: 'var(--bg-surface)', border: '1px solid var(--border-light)', boxShadow: '0 1px 0 var(--border-light)', padding: '2px 8px', borderRadius: 'var(--radius-sm)', whiteSpace: 'nowrap' }}>{keys}</kbd>
                  <span style={{ color: 'var(--text-muted)', textAlign: 'right' }}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
