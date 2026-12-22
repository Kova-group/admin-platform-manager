'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, qs, type ApiEnvelope } from '@/lib/api';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { Avatar } from '@/components/Avatar';
import { SearchIcon, XIcon } from '@/components/Icons';
import { formatKobo, shortId } from '@/lib/format';
import type { SearchResults } from '@/lib/types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface FlatItem {
  key: string;
  activate: () => void;
  content: React.ReactNode;
}

const LISTBOX_ID = 'global-search-results';

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const { openUser, openTransaction, openReport } = useUi();
  const dialogRef = useDialogLifecycle(open, onClose);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setStatus('loading');
      apiFetch<ApiEnvelope<SearchResults>>(`/admin/search${qs({ q, limit: 5 })}`, { signal: controller.signal })
        .then((payload) => {
          setResults(payload.data);
          setStatus('ready');
          setError('');
          setActiveIndex(0);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setStatus('error');
          setError(err instanceof Error ? err.message : 'Search failed. Please retry.');
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const closeAnd = useCallback(
    (fn: () => void) => () => {
      onClose();
      fn();
    },
    [onClose],
  );

  const items: FlatItem[] = [];
  if (results) {
    for (const user of results.users) {
      items.push({
        key: `user-${user.id}`,
        activate: closeAnd(() => openUser(user.id)),
        content: (
          <>
            <Avatar url={user.profilePicture} name={user.name} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</span>
              <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email} · {user.role}
              </span>
            </span>
          </>
        ),
      });
    }
    for (const listing of results.listings) {
      items.push({
        key: `listing-${listing.id}`,
        activate: closeAnd(() => {
          if (listing.merchantId) openUser(listing.merchantId);
        }),
        content: (
          <>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {listing.title ?? 'Untitled listing'}
              </span>
              <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {listing.listingType ?? 'Listing'} · {listing.status} · Owner profile
              </span>
            </span>
          </>
        ),
      });
    }
    for (const tx of results.transactions) {
      items.push({
        key: `tx-${tx.id}`,
        activate: closeAnd(() => openTransaction(tx.id)),
        content: (
          <>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem' }}>{formatKobo(tx.amount)}</span>
              <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {tx.listingName ?? shortId(tx.id)} · {tx.status}
              </span>
            </span>
          </>
        ),
      });
    }
    for (const report of results.reports) {
      items.push({
        key: `report-${report.id}`,
        activate: closeAnd(() => openReport(report.id)),
        content: (
          <>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{report.reason}</span>
              <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Report · {report.status} · {(report.tag ?? []).join(', ')}
              </span>
            </span>
          </>
        ),
      });
    }
  }

  const sectionStart = (kind: string) => {
    if (!results) return -1;
    if (kind === 'users') return 0;
    if (kind === 'listings') return results.users.length;
    if (kind === 'transactions') return results.users.length + results.listings.length;
    return results.users.length + results.listings.length + results.transactions.length;
  };

  function renderSection(title: string, kind: 'users' | 'listings' | 'transactions' | 'reports', slice: FlatItem[]) {
    if (slice.length === 0) return null;
    const start = sectionStart(kind);
    return (
      <li key={kind}>
        <div className="search-section-title">{title}</div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {slice.map((item, i) => {
            const idx = start + i;
            return (
              <li key={item.key} id={`search-opt-${idx}`} role="option" aria-selected={idx === activeIndex}>
                <button
                  type="button"
                  tabIndex={-1}
                  className={`search-result-btn${idx === activeIndex ? ' is-active' : ''}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.activate}
                >
                  {item.content}
                </button>
              </li>
            );
          })}
        </ul>
      </li>
    );
  }

  function onInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length === 0) return;
      setActiveIndex((prev) => (e.key === 'ArrowDown' ? (prev + 1) % items.length : (prev - 1 + items.length) % items.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[activeIndex]?.activate();
    }
  }

  if (!open) return null;

  const q = query.trim();
  const activeId = items[activeIndex] ? `search-opt-${activeIndex}` : undefined;

  return (
    <div className="modal-overlay active" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Global search" tabIndex={-1} style={{ maxWidth: 620, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg-card)' }}>
          <SearchIcon size={18} />
          <label className="sr-only" htmlFor="global-search-input">Search users, listings, transactions and reports</label>
          <input
            ref={inputRef}
            id="global-search-input"
            type="text"
            role="combobox"
            aria-expanded={q.length >= 2}
            aria-controls={LISTBOX_ID}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            placeholder="Type name, email, item, transaction ID, or report…"
            style={{ flex: 1, fontSize: '0.95rem', color: 'var(--text-main)', border: 'none', outline: 'none', minWidth: 0 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            data-autofocus
          />
          <kbd style={{ fontSize: '0.7rem', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: '2px 6px', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)' }}>ESC</kbd>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close search">
            <XIcon size={16} />
          </button>
        </div>
        <div id={LISTBOX_ID} role="listbox" aria-label="Search results" style={{ maxHeight: 400, overflowY: 'auto' }} aria-live="polite">
          {q.length < 2 ? (
            <p style={{ padding: '18px 16px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>Type at least 2 characters to search users, listings, transactions and reports.</p>
          ) : status === 'loading' ? (
            <p style={{ padding: '18px 16px', fontSize: '0.84rem', color: 'var(--text-muted)' }} role="status">Searching…</p>
          ) : status === 'error' ? (
            <p style={{ padding: '18px 16px', fontSize: '0.84rem', color: 'var(--danger-emphasis)' }} role="alert">{error}</p>
          ) : status === 'ready' && items.length === 0 ? (
            <p style={{ padding: '18px 16px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>No results for “{q}”.</p>
          ) : (
            <ul ref={listRef} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {renderSection('Users', 'users', items.slice(sectionStart('users'), sectionStart('users') + (results?.users.length ?? 0)))}
              {renderSection('Listings', 'listings', items.slice(sectionStart('listings'), sectionStart('listings') + (results?.listings.length ?? 0)))}
              {renderSection('Transactions', 'transactions', items.slice(sectionStart('transactions'), sectionStart('transactions') + (results?.transactions.length ?? 0)))}
              {renderSection('Reports', 'reports', items.slice(sectionStart('reports')))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
