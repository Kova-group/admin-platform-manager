'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiFetch, qs, type ApiEnvelope } from '@/lib/api';
import { useAuth, useUi } from '@/components/providers';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  AlertIcon,
  GridIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  SettingsIcon,
  UsersIcon,
  XIcon,
} from '@/components/Icons';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: GridIcon, page: 'dashboard' },
  { href: '/users', label: 'Users', icon: UsersIcon, page: 'users' },
  { href: '/reports', label: 'Reports', icon: AlertIcon, page: 'reports' },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const { dataVersion, setSearchOpen, setFeeOpen } = useUi();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingReports, setPendingReports] = useState<number | null>(null);
  const [feeRate, setFeeRate] = useState<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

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
    <div className="app-layout">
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
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname?.startsWith(item.href) ?? false;
            return (
              <Link key={item.page} href={item.href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => setSidebarOpen(false)}>
                <span className="nav-item-icon">
                  <Icon size={18} />
                </span>
                <span>{item.label}</span>
                {item.page === 'reports' && pendingReports !== null && pendingReports > 0 ? (
                  <span className="nav-badge" aria-label={`${pendingReports} new reports`}>{pendingReports}</span>
                ) : null}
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

          <button type="button" className="nav-item" onClick={() => setFeeOpen(true)}>
            <span className="nav-item-icon">
              <SettingsIcon size={18} />
            </span>
            <span>Platform Fee Settings</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="admin-card">
            <span className="admin-initials" aria-hidden="true">KA</span>
            <div className="admin-info">
              <span className="admin-name">Kova Administrator</span>
              <span className="admin-role">Internal admin portal</span>
            </div>
          </div>
          <div className="sidebar-actions">
            <button type="button" className="btn-sidebar-action logout" onClick={handleLogout} title="Safely sign out of admin session">
              <LogoutIcon size={14} />
              Logout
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
            <ThemeToggle />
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

            <span className="admin-initials" style={{ width: 32, height: 32, fontSize: '0.68rem' }} title="Kova Administrator" aria-label="Signed in as Kova Administrator" role="img">
              KA
            </span>
          </div>
        </header>

        {children}
      </main>
    </div>
  );
}
