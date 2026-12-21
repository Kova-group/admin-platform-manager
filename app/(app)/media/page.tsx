'use client';

import { Fragment, useState } from 'react';
import { apiFetch, qs, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon } from '@/components/Icons';
import { formatDate, personName } from '@/lib/format';
import type { MediaItem } from '@/lib/types';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = ['PENDING', 'UPLOADING', 'UPLOADED', 'FAILED'];
const TYPE_OPTIONS = ['POST', 'AVATAR', 'VERIFICATION_DOCUMENT'];
const PATCHABLE = ['UPLOADED', 'FAILED', 'PENDING'] as const;

export default function MediaPage() {
  const { openPost, openUser } = useUi();
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [userIdInput, setUserIdInput] = useState('');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);

  const [patchingId, setPatchingId] = useState<string | null>(null);
  const [patchStatus, setPatchStatus] = useState<'UPLOADED' | 'FAILED' | 'PENDING'>('FAILED');
  const [patchReason, setPatchReason] = useState('');
  const [patchBusy, setPatchBusy] = useState(false);
  const [patchError, setPatchError] = useState('');

  const query = qs({
    page,
    limit: PAGE_SIZE,
    status: statusFilter === 'all' ? undefined : statusFilter,
    type: typeFilter === 'all' ? undefined : typeFilter,
    userId: userIdInput.trim() || undefined,
  });

  const mediaQuery = useAsyncData<Paginated<MediaItem>>(`media|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<MediaItem>>(`/admin/media${query}`, { signal }),
  );
  const items = mediaQuery.data?.data ?? [];
  const total = mediaQuery.data?.total ?? 0;
  const hasNext = Boolean(mediaQuery.data?.hasNext);
  const filtersActive = statusFilter !== 'all' || typeFilter !== 'all' || userIdInput.trim();

  async function applyPatch(item: MediaItem) {
    setPatchBusy(true);
    setPatchError('');
    try {
      await apiFetch(`/admin/media/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: { status: patchStatus, ...(patchReason.trim() ? { reason: patchReason.trim() } : {}) },
      });
      setPatchingId(null);
      setPatchReason('');
      setNonce((v) => v + 1);
    } catch (err) {
      setPatchError(err instanceof Error ? err.message : 'Update failed. Please retry.');
    } finally {
      setPatchBusy(false);
    }
  }

  return (
    <section className="view-container active" aria-label="Media">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Media</h1>
          <p>Uploaded files across listings, avatars, and verification documents.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          {filtersActive ? (
            <button type="button" className="btn btn-secondary" onClick={() => { setStatusFilter('all'); setTypeFilter('all'); setUserIdInput(''); setPage(1); }}>Reset Filters</button>
          ) : null}
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Media filters">
        <div>
          <label className="sr-only" htmlFor="media-filter-status">Media status</label>
          <select id="media-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="media-filter-type">Media type</label>
          <select id="media-filter-type" className="select-custom" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
            <option value="all">All Types</option>
            {TYPE_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="search-input-wrapper">
          <label className="sr-only" htmlFor="media-user-filter">Filter by user ID</label>
          <input id="media-user-filter" type="text" className="search-input" style={{ paddingLeft: 12 }} placeholder="Filter by user ID…" value={userIdInput} onChange={(e) => { setUserIdInput(e.target.value); setPage(1); }} autoComplete="off" />
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>All media ({mediaQuery.isLoading ? '…' : total})</h2>
            <p>Fail or restore uploads (audited when a reason is given).</p>
          </div>
        </div>
        {mediaQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : mediaQuery.error ? (
          <ErrorState message={mediaQuery.error} onRetry={() => mediaQuery.reload()} />
        ) : items.length === 0 ? (
          <EmptyState title="No media found" message="No uploads match these filters." />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Media uploads</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Owner</th>
                    <th scope="col">Type</th>
                    <th scope="col">Status</th>
                    <th scope="col">Size</th>
                    <th scope="col">Post</th>
                    <th scope="col">Created</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const expanded = patchingId === item.id;
                    return (
                      <Fragment key={item.id}>
                        <tr>
                          <td className="sticky-col">
                            <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openUser(item.userId)} aria-label={`View owner ${personName(item.user)}`}>
                              <span className="entity-details">
                                <span className="entity-name">{personName(item.user)}</span>
                                <span className="mono-id">{item.id}</span>
                              </span>
                            </button>
                          </td>
                          <td><span className="type-badge">{item.type}</span></td>
                          <td><span className={`status-badge ${item.status === 'UPLOADED' ? 'status-completed' : item.status === 'FAILED' ? 'status-failed' : 'status-pending'}`}>{item.status}</span></td>
                          <td>{item.fileSize != null ? `${item.fileSize} B` : '—'}{item.hasFile === false ? <span className="entity-meta"> · no file</span> : null}</td>
                          <td>
                            {item.postId ? (
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => openPost(item.postId as string)} aria-label="Open linked listing">Listing</button>
                            ) : '—'}
                          </td>
                          <td className="nowrap-cell">{formatDate(item.createdAt)}</td>
                          <td>
                            <button type="button" className="btn btn-outline btn-sm" aria-expanded={expanded} onClick={() => { setPatchingId(expanded ? null : item.id); setPatchError(''); }}>
                              Update status
                            </button>
                          </td>
                        </tr>
                        {expanded ? (
                          <tr>
                            <td colSpan={7} style={{ background: 'var(--bg-surface)' }}>
                              <div className="inline-action" role="group" aria-label={`Update status for media ${item.id}`}>
                                <label className="sr-only" htmlFor={`media-status-${item.id}`}>New status</label>
                                <select id={`media-status-${item.id}`} className="select-custom" style={{ flex: '0 1 160px', minWidth: 140 }} value={patchStatus} onChange={(e) => setPatchStatus(e.target.value as 'UPLOADED' | 'FAILED' | 'PENDING')}>
                                  {PATCHABLE.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                                <input type="text" className="field-input" value={patchReason} onChange={(e) => setPatchReason(e.target.value)} placeholder="Reason (optional, audited when given)" aria-label="Reason" />
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => void applyPatch(item)} disabled={patchBusy}>
                                  {patchBusy ? 'Working…' : 'Apply'}
                                </button>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPatchingId(null)} disabled={patchBusy}>Cancel</button>
                              </div>
                              {patchError ? <div className="alert-error" role="alert" style={{ marginTop: 8 }}>{patchError}</div> : null}
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} items</span>
              <div className="pagination-actions">
                <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeftIcon size={15} /> Prev
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={!hasNext} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRightIcon size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
