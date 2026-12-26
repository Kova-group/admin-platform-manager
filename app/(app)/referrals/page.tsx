'use client';

import { useEffect, useState } from 'react';
import { apiFetch, qs, type Paginated, type ApiEnvelope } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useDialogLifecycle } from '@/lib/useDialog';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon, SearchIcon, XIcon } from '@/components/Icons';
import { formatDate, formatDateTime, formatKobo } from '@/lib/format';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = ['PENDING', 'ACTIVE', 'COMPLETED'];

interface ReferralUser {
  id: string;
  username: string | null;
  email: string;
  firstname: string | null;
  lastname: string | null;
  fullName?: string;
  profilePicture?: string | null;
  legacyCode?: string;
  shareableCode?: string;
}

interface EarningEvent {
  id: string;
  amount: number;
  currency: string;
  status: string;
  rewardBaseKobo: string | null;
  rewardRateBps: number | null;
  creditTransactionId: string | null;
  qualifyingTransactionId: string | null;
  createdAt: string;
}

interface ReferralUseItem {
  id: string;
  status: string;
  commissionsEarned: number;
  commissionsTotal: number;
  createdAt: string;
  referrer: ReferralUser | null;
  referredUser: ReferralUser | null;
  earnings: { count: number; total: number; paid: number; pending: number; cancelled: number; events: EarningEvent[] };
}

interface ReferralSummary {
  byStatus: Record<string, number>;
  earnings: { total: number; pending: number; paid: number; cancelled: number; currency: string };
  reservedCheckouts: number;
}

interface ReferrerItem {
  referrerUser: ReferralUser | null;
  legacyCode: string;
  shareableCode: string;
  referralCount: number;
  lifetimeReferrals: number;
  completedCount: number;
  earnings: { total: number; pending: number; paid: number; currency: string };
  referralSince: string;
}

interface ReferralDetail extends Omit<ReferralUseItem, 'earnings'> {
  updatedAt: string;
  referrer: (ReferralUser & {
    totals?: { totalEarnings: number; pendingEarnings: number; paidEarnings: number; referralCount: number; activeCount: number; referralSince: string };
  }) | null;
  earnings: Array<EarningEvent & {
    creditTransaction: { id: string; amount: string; status: string; currency: string; createdAt: string } | null;
    qualifyingTransaction: { id: string; amountKobo: string; type: string; status: string; currency: string; payerId: string | null; payeeId: string | null; postId: string | null; platformChargeKobo: string; createdAt: string } | null;
  }>;
}

function userLabel(user: ReferralUser | null): string {
  if (!user) return '—';
  return user.fullName || user.username || user.email;
}

function StatCard({ title, value, footer }: { title: string; value: string; footer: string }) {
  return (
    <div className="stat-card">
      <div className="stat-card-top"><span className="stat-card-title">{title}</span></div>
      <div className="stat-card-value">{value}</div>
      <div className="stat-card-footer"><span>{footer}</span></div>
    </div>
  );
}

function ReferralDetailModal({ referralUseId, onClose }: { referralUseId: string; onClose: () => void }) {
  const dialogRef = useDialogLifecycle(true, onClose);
  const detailQuery = useAsyncData<ApiEnvelope<ReferralDetail>>(`referral-detail|${referralUseId}`, async (signal) =>
    apiFetch<ApiEnvelope<ReferralDetail>>(`/admin/referrals/${referralUseId}`, { signal }),
  );
  const detail = detailQuery.data?.data;

  return (
    <div className="modal-overlay active" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Referral ${referralUseId}`} tabIndex={-1} style={{ maxWidth: 640 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>Referral Detail</h3>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close referral detail">
            <XIcon size={16} />
          </button>
        </div>

        {detailQuery.isLoading ? (
          <SkeletonRows count={4} />
        ) : detailQuery.error || !detail ? (
          <ErrorState message={detailQuery.error || 'Referral not found.'} onRetry={() => detailQuery.reload()} />
        ) : (
          <div className="field-stack">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div className="field-label">Referrer</div>
                <p style={{ fontWeight: 600, color: 'var(--text-main)' }}>{userLabel(detail.referrer)}</p>
                <p className="entity-meta">
                  {detail.referrer?.username ? `@${detail.referrer.username} · ` : ''}
                  {detail.referrer?.email ?? ''}
                </p>
                <p className="entity-meta">Shareable: <span className="mono-id">{detail.referrer?.shareableCode ?? '—'}</span></p>
                {detail.referrer?.legacyCode ? <p className="entity-meta">Legacy code: <span className="mono-id">{detail.referrer.legacyCode}</span></p> : null}
              </div>
              <div>
                <div className="field-label">Referred buyer</div>
                <p style={{ fontWeight: 600, color: 'var(--text-main)' }}>{userLabel(detail.referredUser)}</p>
                <p className="entity-meta">
                  {detail.referredUser?.username ? `@${detail.referredUser.username} · ` : ''}
                  {detail.referredUser?.email ?? ''}
                </p>
                <p className="entity-meta">Joined {formatDate(detail.createdAt)}</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              <span>Status: <span className={`status-badge status-${detail.status.toLowerCase()}`}>{detail.status}</span></span>
              <span>Reward: <strong style={{ color: 'var(--text-main)' }}>{detail.commissionsEarned}/{detail.commissionsTotal}</strong></span>
              {detail.referrer?.totals ? (
                <span>
                  Referrer lifetime: <strong style={{ color: 'var(--text-main)' }}>{formatKobo(detail.referrer.totals.totalEarnings)}</strong>
                  {' '}({detail.referrer.totals.referralCount} referrals)
                </span>
              ) : null}
            </div>

            <div>
              <div className="field-label">Earnings</div>
              {detail.earnings.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No reward earned yet — the one-time reward triggers on the buyer&apos;s first qualifying sale (subtotal ₦10,000+).</p>
              ) : (
                <div className="field-stack" style={{ gap: 10 }}>
                  {detail.earnings.map((e) => (
                    <div key={e.id} style={{ border: '1px solid var(--border-color, #e5e7eb)', borderRadius: 'var(--radius-md)', padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong style={{ color: 'var(--text-main)' }}>{formatKobo(e.amount)}</strong>
                        <span className={`status-badge status-${e.status.toLowerCase()}`}>{e.status}</span>
                        <span className="entity-meta">{formatDateTime(e.createdAt)}</span>
                      </div>
                      <p className="entity-meta" style={{ marginTop: 6 }}>
                        {e.rewardBaseKobo !== null ? `Platform fee base ${formatKobo(e.rewardBaseKobo)} · ` : ''}
                        {e.rewardRateBps !== null ? `Rate ${e.rewardRateBps / 100}% · ` : ''}
                        {e.creditTransaction ? `Credit ${e.creditTransaction.id} ` : ''}
                      </p>
                      {e.qualifyingTransaction ? (
                        <p className="entity-meta">
                          Qualifying sale {e.qualifyingTransaction.id} · {formatKobo(e.qualifyingTransaction.amountKobo)} · {e.qualifyingTransaction.type} · {e.qualifyingTransaction.status}
                        </p>
                      ) : e.qualifyingTransactionId ? (
                        <p className="entity-meta">Qualifying sale {e.qualifyingTransactionId} (legacy record)</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReferralsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [refPage, setRefPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); setRefPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = qs({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
  });
  const referrersQueryString = qs({
    page: refPage,
    limit: PAGE_SIZE,
    search: search || undefined,
  });

  const referralsQuery = useAsyncData<Paginated<ReferralUseItem> & { summary?: ReferralSummary }>(
    `referrals|${query}|${nonce}`,
    async (signal) => apiFetch<Paginated<ReferralUseItem> & { summary?: ReferralSummary }>(`/admin/referrals${query}`, { signal }),
  );
  const referrersQuery = useAsyncData<Paginated<ReferrerItem>>(
    `admin-referrers|${referrersQueryString}|${nonce}`,
    async (signal) => apiFetch<Paginated<ReferrerItem>>(`/admin/referrals/referrers${referrersQueryString}`, { signal }),
  );

  const items = referralsQuery.data?.data ?? [];
  const total = referralsQuery.data?.total ?? 0;
  const hasNext = Boolean(referralsQuery.data?.hasNext);
  const summary = referralsQuery.data?.summary;
  const referrers = referrersQuery.data?.data ?? [];
  const referrersTotal = referrersQuery.data?.total ?? 0;
  const referrersHasNext = Boolean(referrersQuery.data?.hasNext);

  const filtersActive = searchInput || statusFilter !== 'all';
  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setStatusFilter('all');
    setPage(1);
    setRefPage(1);
  }

  return (
    <section className="view-container active" aria-label="Referrals">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Referrals</h1>
          <p>Who referred whom, first-sale rewards, and program totals. Reward is paid on the referred buyer&apos;s first qualifying sale only.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          {filtersActive ? (
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>Reset Filters</button>
          ) : null}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
        <StatCard title="Paid rewards" value={formatKobo(summary?.earnings.paid ?? 0)} footer={`${formatKobo(summary?.earnings.total ?? 0)} lifetime`} />
        <StatCard title="Pending rewards" value={formatKobo(summary?.earnings.pending ?? 0)} footer="Recorded, not yet split-settled" />
        <StatCard title="Cancelled rewards" value={formatKobo(summary?.earnings.cancelled ?? 0)} footer="Reversed after refund" />
        <StatCard title="Reserved checkouts" value={String(summary?.reservedCheckouts ?? 0)} footer="Split checkouts awaiting settlement" />
      </div>

      <div className="filter-bar" role="group" aria-label="Referral filters">
        <div className="search-input-wrapper">
          <span className="search-icon-inline" aria-hidden="true"><SearchIcon size={16} /></span>
          <label className="sr-only" htmlFor="referrals-search-input">Search referrals</label>
          <input id="referrals-search-input" type="text" className="search-input" placeholder="Search referrer or buyer name, @username, email…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="sr-only" htmlFor="referrals-filter-status">Referral status</label>
          <select id="referrals-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>Referral records ({referralsQuery.isLoading ? '…' : total})</h2>
            <p>
              Completed: {summary?.byStatus.COMPLETED ?? 0} · Pending: {summary?.byStatus.PENDING ?? 0} · Active: {summary?.byStatus.ACTIVE ?? 0}.
              Open a record for the earning calculation (fee base, rate, qualifying sale).
            </p>
          </div>
        </div>
        {referralsQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : referralsQuery.error ? (
          <ErrorState message={referralsQuery.error} onRetry={() => referralsQuery.reload()} />
        ) : items.length === 0 ? (
          <EmptyState title="No referrals found" message="No referral records match these filters." actionLabel={filtersActive ? 'Clear Filters' : undefined} onAction={filtersActive ? resetFilters : undefined} />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Referral records</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Referrer</th>
                    <th scope="col">Referred buyer</th>
                    <th scope="col">Status</th>
                    <th scope="col">Reward</th>
                    <th scope="col">Earned</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((use) => (
                    <tr key={use.id}>
                      <td className="sticky-col">
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{userLabel(use.referrer)}</div>
                        <div className="entity-meta">
                          {use.referrer?.username ? `@${use.referrer.username}` : (use.referrer?.shareableCode ?? use.referrer?.email ?? '—')}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>{userLabel(use.referredUser)}</div>
                        <div className="entity-meta">{use.referredUser?.username ? `@${use.referredUser.username}` : (use.referredUser?.email ?? '')}</div>
                      </td>
                      <td><span className={`status-badge status-${use.status.toLowerCase()}`}>{use.status}</span></td>
                      <td className="nowrap-cell">{use.commissionsEarned}/{use.commissionsTotal}</td>
                      <td className="price-tag nowrap-cell">
                        {formatKobo(use.earnings.paid)}
                        {use.earnings.pending > 0 ? <div className="entity-meta">{formatKobo(use.earnings.pending)} pending</div> : null}
                        {use.earnings.cancelled > 0 ? <div className="entity-meta">{formatKobo(use.earnings.cancelled)} cancelled</div> : null}
                      </td>
                      <td className="nowrap-cell">{formatDate(use.createdAt)}</td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedId(use.id)} aria-label={`Details for referral ${use.id}`}>
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} referrals</span>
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

      <div className="dashboard-card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <div className="card-title-group">
            <h2>Top referrers ({referrersQuery.isLoading ? '…' : referrersTotal})</h2>
            <p>Shareable code shown is the @username when set; legacy codes remain for older accounts.</p>
          </div>
        </div>
        {referrersQuery.isLoading ? (
          <SkeletonRows count={4} />
        ) : referrersQuery.error ? (
          <ErrorState message={referrersQuery.error} onRetry={() => referrersQuery.reload()} />
        ) : referrers.length === 0 ? (
          <EmptyState title="No referrers yet" message="Referrer aggregates appear once users share referral codes." />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Top referrers</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Referrer</th>
                    <th scope="col">Shareable code</th>
                    <th scope="col">Referrals</th>
                    <th scope="col">Completed</th>
                    <th scope="col">Paid earnings</th>
                    <th scope="col">Pending</th>
                    <th scope="col">Since</th>
                  </tr>
                </thead>
                <tbody>
                  {referrers.map((r) => (
                    <tr key={r.legacyCode}>
                      <td className="sticky-col">
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{userLabel(r.referrerUser)}</div>
                        <div className="entity-meta">{r.referrerUser?.email ?? ''}</div>
                      </td>
                      <td><span className="mono-id">{r.shareableCode}</span></td>
                      <td className="nowrap-cell">{r.lifetimeReferrals}</td>
                      <td className="nowrap-cell">{r.completedCount}</td>
                      <td className="price-tag nowrap-cell">{formatKobo(r.earnings.paid)}</td>
                      <td className="fee-tag nowrap-cell">{formatKobo(r.earnings.pending)}</td>
                      <td className="nowrap-cell">{formatDate(r.referralSince)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {refPage} · {referrersTotal} referrers</span>
              <div className="pagination-actions">
                <button type="button" className="btn btn-outline btn-sm" disabled={refPage <= 1} onClick={() => setRefPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeftIcon size={15} /> Prev
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={!referrersHasNext} onClick={() => setRefPage((p) => p + 1)}>
                  Next <ChevronRightIcon size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {selectedId ? <ReferralDetailModal referralUseId={selectedId} onClose={() => setSelectedId(null)} /> : null}
    </section>
  );
}
