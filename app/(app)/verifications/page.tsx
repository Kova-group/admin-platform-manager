'use client';

import { Fragment, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { Avatar } from '@/components/Avatar';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { BadgeCheckIcon, ChevronLeftIcon, ChevronRightIcon, RefreshIcon, XIcon } from '@/components/Icons';
import { formatDateTime, personName } from '@/lib/format';
import type { VerificationDetail, VerificationListItem } from '@/lib/types';

const PAGE_SIZE = 20;

const STATUS_OPTIONS: Array<[string, string]> = [
  ['all', 'All Statuses'],
  ['PENDING_CONFIRMATION', 'Pending confirmation'],
  ['VERIFIED', 'Verified'],
  ['FAILED', 'Failed'],
  ['IDLE', 'Idle (not started)'],
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'VERIFIED':
      return 'status-completed';
    case 'FAILED':
      return 'status-failed';
    case 'PENDING_CONFIRMATION':
      return 'status-pending';
    default:
      return 'status-dismissed';
  }
}

type ActionKind = 'approve' | 'reject' | 'revoke';

function DetailModal({ merchantId, onClose }: { merchantId: string | null; onClose: () => void }) {
  const open = merchantId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);
  const detailQuery = useAsyncData<VerificationDetail>(merchantId ? `verification:${merchantId}` : 'off', async (signal) => {
    if (!merchantId) return null as unknown as VerificationDetail;
    const payload = await apiFetch<ApiEnvelope<VerificationDetail>>(`/admin/verifications/${encodeURIComponent(merchantId)}`, { signal });
    return payload.data;
  });

  if (!open) return null;
  const detail = detailQuery.data;

  return (
    <div className="modal-overlay active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Verification details" tabIndex={-1} style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 10 }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Verification detail</h3>
            {detail ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {personName(detail.user)} · {detail.user?.email ?? ''}
              </div>
            ) : null}
          </div>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close verification details">
            <XIcon size={16} />
          </button>
        </div>
        {detailQuery.isLoading ? (
          <SkeletonRows count={4} />
        ) : detailQuery.error ? (
          <ErrorState message={detailQuery.error} onRetry={() => detailQuery.reload()} />
        ) : detail ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="info-card" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`status-badge ${statusBadgeClass(detail.verificationStatus)}`}>{detail.verificationStatus}</span>
                {detail.isVerified ? <span className="sub-badge sub-badge-gold">Badge active</span> : null}
                {detail.activeSubscription ? <span className="type-badge">{detail.activeSubscription.planName}</span> : null}
              </div>
              <div className="mono-id" style={{ marginTop: 8 }}>{detail.merchantId}</div>
              {detail.category ? <div style={{ fontSize: '0.82rem', marginTop: 4 }}>Category: {detail.category.name}</div> : null}
            </div>
            {detail.verification ? (
              <div className="history-entry">
                <div className="kicker-label">Verification record</div>
                <pre style={{ fontSize: '0.74rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 260, overflowY: 'auto', margin: 0 }}>
                  {JSON.stringify(detail.verification, null, 2)}
                </pre>
              </div>
            ) : (
              <EmptyState title="No verification record" message="This merchant has not started identity verification (manual override requires an existing record)." />
            )}
            {detail.verification?.createdAt ? (
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Record created {formatDateTime(String(detail.verification.createdAt))}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function VerificationsPageInner() {
  const searchParams = useSearchParams();
  const { toast, bumpDataVersion } = useUi();
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? 'all');
  const [merchantSearch, setMerchantSearch] = useState('');
  const [merchantId, setMerchantId] = useState('');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const [action, setAction] = useState<{ merchantId: string; merchantName: string; kind: ActionKind } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => { setMerchantId(merchantSearch.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [merchantSearch]);

  const query = qs({
    page,
    limit: PAGE_SIZE,
    status: statusFilter === 'all' ? undefined : statusFilter,
    merchantId: merchantId || undefined,
  });

  const listQuery = useAsyncData<Paginated<VerificationListItem>>(`verifications|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<VerificationListItem>>(`/admin/verifications${query}`, { signal }),
  );
  const items = listQuery.data?.data ?? [];
  const total = listQuery.data?.total ?? 0;
  const hasNext = Boolean(listQuery.data?.hasNext);

  async function submitAction(item: VerificationListItem) {
    if (!action) return;
    setActionBusy(true);
    setActionError('');
    try {
      if (actionReason.trim().length < 3) {
        setActionError('A reason of at least 3 characters is required (recorded in the audit log).');
        setActionBusy(false);
        return;
      }
      if (action.kind === 'revoke') {
        await apiFetch(`/admin/verifications/${encodeURIComponent(item.merchantId)}/revoke-badge`, {
          method: 'POST',
          body: { reason: actionReason.trim() },
        });
        toast('Verification badge revoked.', 'info');
      } else {
        await apiFetch(`/admin/verifications/${encodeURIComponent(item.merchantId)}/override`, {
          method: 'POST',
          body: { decision: action.kind, reason: actionReason.trim() },
        });
        toast(action.kind === 'approve' ? 'Verification approved.' : 'Verification rejected.', 'success');
      }
      setAction(null);
      setActionReason('');
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed. Please retry.');
    } finally {
      setActionBusy(false);
    }
  }

  function openAction(item: VerificationListItem, kind: ActionKind) {
    setAction({ merchantId: item.merchantId, merchantName: personName(item.user), kind });
    setActionReason('');
    setActionError('');
  }

  return (
    <section className="view-container active" aria-label="Verifications">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Verifications</h1>
          <p>Merchant identity-verification queue. Manual decisions require a reason and are audited. Admin role required.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Verification filters">
        <div className="search-input-wrapper">
          <label className="sr-only" htmlFor="verification-merchant-search">Merchant ID</label>
          <input
            type="text"
            id="verification-merchant-search"
            className="search-input"
            style={{ paddingLeft: 12 }}
            placeholder="Filter by merchant ID…"
            value={merchantSearch}
            onChange={(e) => setMerchantSearch(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="sr-only" htmlFor="verification-status-filter">Verification status</label>
          <select id="verification-status-filter" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            {STATUS_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>Merchants ({listQuery.isLoading ? '…' : total})</h2>
            <p>Approve or reject pending verifications, or revoke an active badge.</p>
          </div>
        </div>
        {listQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : listQuery.error ? (
          <ErrorState message={listQuery.error} onRetry={() => listQuery.reload()} />
        ) : items.length === 0 ? (
          <EmptyState title="No merchants found" message="No merchants match these filters." actionLabel="Clear filters" onAction={() => { setMerchantSearch(''); setMerchantId(''); setStatusFilter('all'); setPage(1); }} />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Merchant verifications</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Merchant</th>
                    <th scope="col">Category</th>
                    <th scope="col">Verification</th>
                    <th scope="col">Badge</th>
                    <th scope="col">Subscription</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const name = personName(item.user);
                    const expanded = action?.merchantId === item.merchantId;
                    const hasRecord = item.nin !== null;
                    return (
                      <Fragment key={item.merchantId}>
                        <tr>
                          <td className="sticky-col">
                            <div className="entity-cell">
                              <Avatar url={item.user?.profilePicture} name={name} />
                              <div className="entity-details">
                                <span className="entity-name">{name}</span>
                                <span className="entity-meta">{item.user?.email ?? ''}</span>
                              </div>
                            </div>
                          </td>
                          <td>{item.category?.name ?? '—'}</td>
                          <td><span className={`status-badge ${statusBadgeClass(item.verificationStatus)}`}>{item.verificationStatus}</span></td>
                          <td>{item.isVerified ? <span className="sub-badge sub-badge-gold"><BadgeCheckIcon size={13} /> Verified</span> : '—'}</td>
                          <td>{item.activeSubscription?.planName ?? '—'}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelected(item.merchantId)} aria-label={`View verification for ${name}`}>View</button>
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                disabled={!hasRecord}
                                title={hasRecord ? 'Approve this verification' : 'No verification record exists to override'}
                                aria-expanded={expanded && action?.kind === 'approve'}
                                onClick={() => openAction(item, 'approve')}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={!hasRecord}
                                title={hasRecord ? 'Reject this verification' : 'No verification record exists to override'}
                                aria-expanded={expanded && action?.kind === 'reject'}
                                onClick={() => openAction(item, 'reject')}
                              >
                                Reject
                              </button>
                              {item.isVerified ? (
                                <button type="button" className="btn btn-warning btn-sm" aria-expanded={expanded && action?.kind === 'revoke'} onClick={() => openAction(item, 'revoke')}>
                                  Revoke badge
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                        {expanded && action ? (
                          <tr>
                            <td colSpan={6} style={{ background: 'var(--bg-surface)' }}>
                              <div className="inline-action" role="group" aria-label={`${action.kind} verification for ${action.merchantName}`}>
                                <input
                                  type="text"
                                  className="field-input"
                                  value={actionReason}
                                  onChange={(e) => setActionReason(e.target.value)}
                                  placeholder={`Reason to ${action.kind} (min. 3 characters, audited)`}
                                  aria-label={`Reason to ${action.kind}`}
                                  data-autofocus
                                />
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitAction(item)} disabled={actionBusy}>
                                  {actionBusy ? 'Working…' : action.kind === 'revoke' ? 'Confirm revoke' : `Confirm ${action.kind}`}
                                </button>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAction(null)} disabled={actionBusy}>Cancel</button>
                              </div>
                              {actionError ? <div className="alert-error" role="alert" style={{ marginTop: 8 }}>{actionError}</div> : null}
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
              <span aria-live="polite">Page {page} · {total} merchants</span>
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

      <DetailModal merchantId={selected} onClose={() => setSelected(null)} />
    </section>
  );
}

export default function VerificationsPage() {
  return (
    <Suspense
      fallback={
        <section className="view-container active" aria-label="Verifications">
          <SkeletonRows count={6} />
        </section>
      }
    >
      <VerificationsPageInner />
    </Suspense>
  );
}
