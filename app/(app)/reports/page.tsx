'use client';

import { Fragment, Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon, SearchIcon, StarIcon } from '@/components/Icons';
import { formatCount, formatDate, personName } from '@/lib/format';
import {
  REPORT_STATUS_LABELS,
  REPORT_STATUS_OPTIONS,
  REPORT_TAG_OPTIONS,
  type AdminUserListItem,
  type BulkReportResult,
  type ReportAlert,
  type ReportItem,
  type ReviewItem,
} from '@/lib/types';

const PAGE_SIZE = 20;

interface Counts {
  total: number | null;
  PENDING: number | null;
  IN_REVIEW: number | null;
  ESCALATED: number | null;
  RESOLVED: number | null;
  DISMISSED: number | null;
  user: number | null;
  post: number | null;
}

const EMPTY_COUNTS: Counts = { total: null, PENDING: null, IN_REVIEW: null, ESCALATED: null, RESOLVED: null, DISMISSED: null, user: null, post: null };

function CountCard({ title, value, sub }: { title: string; value: number | null; sub: string }) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <span className="stat-card-title">{title}</span>
      </div>
      <div className="stat-card-value">{value === null ? '—' : formatCount(value)}</div>
      <div className="stat-card-footer"><span>{sub}</span></div>
    </div>
  );
}

function stars(rating: number) {
  const full = Math.round(rating);
  return '★'.repeat(Math.min(5, Math.max(0, full))) + '☆'.repeat(5 - Math.min(5, Math.max(0, full)));
}

function ReportsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { openReport, toast, bumpDataVersion, dataVersion } = useUi();

  const [subTab, setSubTab] = useState<'reports' | 'ratings'>(() => (searchParams.get('tab') === 'ratings' ? 'ratings' : 'reports'));

  // Reports tab state
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') ?? '');
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [targetType, setTargetType] = useState<'all' | 'user' | 'post'>(() => {
    const t = searchParams.get('target');
    return t === 'user' || t === 'post' ? t : 'all';
  });
  const [tag, setTag] = useState(() => searchParams.get('tag') ?? 'all');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? 'all');
  const [reportedId, setReportedId] = useState('');
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p > 0 ? Math.floor(p) : 1;
  });

  // URL-synced filters (shareable links, back-button friendly).
  useEffect(() => {
    const params = new URLSearchParams();
    if (subTab === 'ratings') params.set('tab', 'ratings');
    if (search) params.set('search', search);
    if (targetType !== 'all') params.set('target', targetType);
    if (tag !== 'all') params.set('tag', tag);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (page > 1) params.set('page', String(page));
    const qsString = params.toString();
    router.replace(qsString ? `/reports?${qsString}` : '/reports', { scroll: false });
  }, [subTab, search, targetType, tag, statusFilter, page, router]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState('IN_REVIEW');
  const [bulkAssigneeId, setBulkAssigneeId] = useState('');
  const [bulkReason, setBulkReason] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState('');

  // Ratings tab state
  const [reviewSearchInput, setReviewSearchInput] = useState('');
  const [reviewSearch, setReviewSearch] = useState('');
  const [moderationFilter, setModerationFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewAction, setReviewAction] = useState<{ id: string; target: 'HIDDEN' | 'VISIBLE' } | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewActionError, setReviewActionError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => { setReviewSearch(reviewSearchInput.trim()); setReviewPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [reviewSearchInput]);

  const countsQuery = useAsyncData<Counts>(`counts|${dataVersion}`, async (signal) => {
    const probes: Array<[keyof Counts, string]> = [
      ['total', qs({ limit: 1 })],
      ['PENDING', qs({ limit: 1, status: 'PENDING' })],
      ['IN_REVIEW', qs({ limit: 1, status: 'IN_REVIEW' })],
      ['ESCALATED', qs({ limit: 1, status: 'ESCALATED' })],
      ['RESOLVED', qs({ limit: 1, status: 'RESOLVED' })],
      ['DISMISSED', qs({ limit: 1, status: 'DISMISSED' })],
      ['user', qs({ limit: 1, targetType: 'user' })],
      ['post', qs({ limit: 1, targetType: 'post' })],
    ];
    const settled = await Promise.allSettled(
      probes.map(([, query]) => apiFetch<Paginated<ReportItem>>(`/admin/reports${query}`, { signal })),
    );
    const next = { ...EMPTY_COUNTS };
    settled.forEach((result, i) => {
      next[probes[i][0]] = result.status === 'fulfilled' ? (result.value.total ?? 0) : null;
    });
    return next;
  });
  const counts = countsQuery.data ?? EMPTY_COUNTS;

  const emptyPage = { success: true, data: [] as never[], page: 1, limit: PAGE_SIZE, total: 0, hasNext: false };
  const reportsQuery = useAsyncData<Paginated<ReportItem>>(
    subTab === 'reports'
      ? `reports|${page}|${search}|${tag}|${statusFilter}|${targetType}|${reportedId}|${dataVersion}`
      : 'off',
    async (signal) => {
      if (subTab !== 'reports') return emptyPage as Paginated<ReportItem>;
      return apiFetch<Paginated<ReportItem>>(
        `/admin/reports${qs({
          page,
          limit: PAGE_SIZE,
          search: search || undefined,
          tag: tag === 'all' ? undefined : tag,
          status: statusFilter === 'all' ? undefined : statusFilter,
          targetType: targetType === 'all' ? undefined : targetType,
          reportedId: reportedId || undefined,
        })}`,
        { signal },
      );
    },
  );
  const reports = reportsQuery.data?.data ?? [];
  const reportsTotal = reportsQuery.data?.total ?? 0;
  const reportsHasNext = Boolean(reportsQuery.data?.hasNext);
  const reportsStatus = reportsQuery.isLoading ? 'loading' : reportsQuery.error ? 'error' : 'ready';
  const reportsError = reportsQuery.error ?? '';

  const reviewsQuery = useAsyncData<Paginated<ReviewItem>>(
    subTab === 'ratings'
      ? `reviews|${reviewPage}|${reviewSearch}|${moderationFilter}|${ratingFilter}|${dataVersion}`
      : 'off',
    async (signal) => {
      if (subTab !== 'ratings') return emptyPage as Paginated<ReviewItem>;
      return apiFetch<Paginated<ReviewItem>>(
        `/admin/reviews${qs({
          page: reviewPage,
          limit: PAGE_SIZE,
          search: reviewSearch || undefined,
          moderationStatus: moderationFilter === 'all' ? undefined : moderationFilter,
          rating: ratingFilter === 'all' ? undefined : ratingFilter,
        })}`,
        { signal },
      );
    },
  );
  const reviews = reviewsQuery.data?.data ?? [];
  const reviewsTotal = reviewsQuery.data?.total ?? 0;
  const reviewsHasNext = Boolean(reviewsQuery.data?.hasNext);
  const reviewsStatus = reviewsQuery.isLoading ? 'loading' : reviewsQuery.error ? 'error' : 'ready';
  const reviewsError = reviewsQuery.error ?? '';

  const bulkAssigneesQuery = useAsyncData<Array<{ id: string; name: string; username: string | null; role: string }>>(
    subTab === 'reports' ? 'bulk-assignees' : 'off',
    async (signal) => {
      if (subTab !== 'reports') return [];
      const settled = await Promise.allSettled([
        apiFetch<Paginated<AdminUserListItem>>(`/admin/users${qs({ role: 'SUPERADMIN', limit: 50 })}`, { signal }),
        apiFetch<Paginated<AdminUserListItem>>(`/admin/users${qs({ role: 'ADMIN', limit: 50 })}`, { signal }),
        apiFetch<Paginated<AdminUserListItem>>(`/admin/users${qs({ role: 'MODERATOR', limit: 50 })}`, { signal }),
      ]);
      const merged = new Map<string, { id: string; name: string; username: string | null; role: string }>();
      for (const result of settled) {
        if (result.status !== 'fulfilled') continue;
        for (const u of result.value.data ?? []) merged.set(u.id, { id: u.id, name: u.name, username: u.username, role: u.role });
      }
      return [...merged.values()];
    },
  );

  const alertsQuery = useAsyncData<ReportAlert[]>(`alerts|${dataVersion}`, async (signal) => {
    try {
      const payload = await apiFetch<ApiEnvelope<{ threshold: number; alerts: ReportAlert[] }>>(
        `/admin/reports/alerts${qs({ threshold: 5 })}`,
        { signal },
      );
      return payload.data?.alerts ?? [];
    } catch {
      return [];
    }
  });
  const alerts = alertsQuery.data ?? [];

  function refreshAll() {
    countsQuery.reload();
    reportsQuery.reload();
    reviewsQuery.reload();
    alertsQuery.reload();
  }

  const pageIds = reports.map((r) => r.id);
  const effectiveSelected = pageIds.filter((id) => selectedIds.has(id));
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAllPage(checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function applyBulk() {
    if (effectiveSelected.length === 0) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      const needsReason = bulkStatus === 'RESOLVED' || bulkStatus === 'DISMISSED';
      if (needsReason && bulkReason.trim().length < 3) {
        setBulkError('A reason of at least 3 characters is required to resolve or dismiss reports (recorded in the audit log).');
        setBulkBusy(false);
        return;
      }
      const payload = await apiFetch<ApiEnvelope<BulkReportResult>>('/admin/reports/bulk', {
        method: 'PATCH',
        body: {
          ids: effectiveSelected,
          status: bulkStatus,
          ...(bulkAssigneeId ? { assigneeId: bulkAssigneeId } : {}),
          ...(bulkReason.trim() ? { reason: bulkReason.trim() } : {}),
        },
      });
      const succeeded = payload.data?.succeeded?.length ?? 0;
      const failed = payload.data?.failed?.length ?? 0;
      toast(
        failed > 0
          ? `${succeeded} updated, ${failed} failed. ${payload.data?.failed?.[0]?.error ?? ''}`
          : `${succeeded} report${succeeded === 1 ? '' : 's'} moved to ${REPORT_STATUS_LABELS[bulkStatus] ?? bulkStatus}.`,
        failed > 0 ? 'error' : 'success',
      );
      setSelectedIds(new Set());
      setBulkReason('');
      bumpDataVersion();
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setBulkBusy(false);
    }
  }

  function resetReportFilters() {
    setSearchInput('');
    setSearch('');
    setTargetType('all');
    setTag('all');
    setStatusFilter('all');
    setReportedId('');
    setPage(1);
  }

  function resetReviewFilters() {
    setReviewSearchInput('');
    setReviewSearch('');
    setModerationFilter('all');
    setRatingFilter('all');
    setReviewPage(1);
    setReviewAction(null);
  }

  async function submitReviewModeration(review: ReviewItem) {
    if (!reviewAction) return;
    setReviewBusy(true);
    setReviewActionError('');
    try {
      if (reviewAction.target === 'HIDDEN' && reviewReason.trim().length < 3) {
        setReviewActionError('A reason of at least 3 characters is required to hide a review (recorded in the audit log).');
        setReviewBusy(false);
        return;
      }
      await apiFetch(`/admin/reviews/${encodeURIComponent(review.id)}`, {
        method: 'PATCH',
        body: {
          moderationStatus: reviewAction.target,
          ...(reviewReason.trim() ? { reason: reviewReason.trim() } : {}),
        },
      });
      toast(reviewAction.target === 'HIDDEN' ? 'Review hidden.' : 'Review restored.', 'success');
      setReviewAction(null);
      setReviewReason('');
      bumpDataVersion();
      refreshAll();
    } catch (err) {
      setReviewActionError(err instanceof Error ? err.message : 'Moderation action failed.');
    } finally {
      setReviewBusy(false);
    }
  }

  const pills = useMemo(
    () => [
      { key: 'all' as const, label: 'All', count: counts.total },
      { key: 'user' as const, label: 'Users', count: counts.user },
      { key: 'post' as const, label: 'Listings', count: counts.post },
    ],
    [counts],
  );

  return (
    <section className="view-container active" aria-label="Reports and reviews">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Reports &amp; Reviews</h1>
          <p>Moderation queue for user-submitted reports and customer ratings across the marketplace.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => refreshAll()}>
            <RefreshIcon size={15} /> Refresh
          </button>
        </div>
      </div>

      <div className="reports-stat-grid">
        <CountCard title="Total Reports" value={counts.total} sub="All submitted cases" />
        <CountCard title="New" value={counts.PENDING} sub="Awaiting triage" />
        <CountCard title="Under Review" value={counts.IN_REVIEW} sub="Being investigated" />
        <CountCard title="Escalated" value={counts.ESCALATED} sub="Needs senior attention" />
        <CountCard title="Resolved" value={counts.RESOLVED} sub="Actioned cases" />
        <CountCard title="Dismissed" value={counts.DISMISSED} sub="Closed without action" />
      </div>

      {alerts.length > 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }} role="group" aria-label="Repeat-report alerts">
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--badge-orange-text)' }}>Repeat reports (≥5 open):</span>
          {alerts.map((alert) => (
            <button
              key={alert.reportedId}
              type="button"
              className="btn btn-outline btn-sm"
              title="Filter reports against this user"
              aria-pressed={reportedId === alert.reportedId}
              onClick={() => { setReportedId(reportedId === alert.reportedId ? '' : alert.reportedId); setPage(1); setSubTab('reports'); }}
            >
              {alert.user?.name || alert.user?.username || alert.reportedId} — {alert.openReports} open
            </button>
          ))}
        </div>
      ) : null}

      <div className="reports-subtabs" role="tablist" aria-label="Moderation sections">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'reports'}
          className={`btn ${subTab === 'reports' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setSubTab('reports')}
        >
          Incident Reports
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'ratings'}
          className={`btn ${subTab === 'ratings' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setSubTab('ratings')}
        >
          Ratings Moderation
        </button>
      </div>

      {subTab === 'reports' ? (
        <div role="tabpanel" aria-label="Incident reports">
          <div className="pill-row" style={{ marginBottom: 14 }} role="group" aria-label="Filter by target type">
            {pills.map((pill) => (
              <button
                key={pill.key}
                type="button"
                className={`btn btn-sm ${targetType === pill.key ? 'btn-primary' : 'btn-outline'}`}
                aria-pressed={targetType === pill.key}
                onClick={() => { setTargetType(pill.key); setPage(1); }}
              >
                {pill.label}
                {pill.count !== null ? <span className="pill-count" style={targetType === pill.key ? { background: 'rgba(255,255,255,0.25)', color: '#fff' } : undefined}>{formatCount(pill.count)}</span> : null}
              </button>
            ))}
          </div>

          {reportedId ? (
            <div className="alert-info" role="status" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span>Showing reports against a single reported user (from repeat-report alerts).</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { setReportedId(''); setPage(1); }}>
                Clear user filter
              </button>
            </div>
          ) : null}

          <div className="filter-bar" role="group" aria-label="Report filters">
            <div className="search-input-wrapper">
              <span className="search-icon-inline" aria-hidden="true">
                <SearchIcon size={16} />
              </span>
              <label className="sr-only" htmlFor="report-search-input">Search reports</label>
              <input
                type="text"
                id="report-search-input"
                className="search-input"
                placeholder="Search reason or report ID…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <label className="sr-only" htmlFor="report-filter-tag">Report category</label>
              <select id="report-filter-tag" className="select-custom" value={tag} onChange={(e) => { setTag(e.target.value); setPage(1); }}>
                {REPORT_TAG_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sr-only" htmlFor="report-filter-status">Report status</label>
              <select id="report-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                {REPORT_STATUS_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="dashboard-card">
            <div className="card-header">
              <div className="card-title-group">
                <h2>Submitted Reports ({reportsStatus === 'ready' ? formatCount(reportsTotal) : '…'})</h2>
                <p>Open a case to inspect the report, read investigation notes, and transition its status.</p>
              </div>
            </div>
            {reportsStatus === 'loading' ? (
              <SkeletonRows count={5} />
            ) : reportsStatus === 'error' ? (
              <ErrorState message={reportsError} onRetry={() => refreshAll()} />
            ) : reports.length === 0 ? (
              <EmptyState title="No Reports Found" message="No reports match your current filters." actionLabel="Clear Filters" onAction={resetReportFilters} />
            ) : (
              <>
                {effectiveSelected.length > 0 ? (
                  <div className="inline-action" role="group" aria-label="Bulk actions" style={{ marginBottom: 14 }}>
                    <strong style={{ alignSelf: 'center', fontSize: '0.84rem' }}>{effectiveSelected.length} selected</strong>
                    <label className="sr-only" htmlFor="bulk-status-select">Bulk status</label>
                    <select id="bulk-status-select" className="select-custom" style={{ flex: '0 1 170px', minWidth: 150 }} value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                      {(['IN_REVIEW', 'ESCALATED', 'RESOLVED', 'DISMISSED', 'CLOSED'] as const).map((s) => (
                        <option key={s} value={s}>{REPORT_STATUS_LABELS[s] ?? s}</option>
                      ))}
                    </select>
                    <label className="sr-only" htmlFor="bulk-assignee-select">Bulk assignee</label>
                    <select id="bulk-assignee-select" className="select-custom" style={{ flex: '0 1 210px', minWidth: 170 }} value={bulkAssigneeId} onChange={(e) => setBulkAssigneeId(e.target.value)}>
                      <option value="">Keep assignees</option>
                      {(bulkAssigneesQuery.data ?? []).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}{u.username ? ` (@${u.username})` : ''} · {u.role}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="field-input"
                      value={bulkReason}
                      onChange={(e) => setBulkReason(e.target.value)}
                      placeholder="Reason (required for resolve/dismiss, audited)"
                      aria-label="Bulk action reason"
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void applyBulk()} disabled={bulkBusy}>
                      {bulkBusy ? 'Applying…' : 'Apply to selected'}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedIds(new Set())} disabled={bulkBusy}>Clear</button>
                  </div>
                ) : null}
                {bulkError ? <div className="alert-error" role="alert" style={{ marginBottom: 14 }}>{bulkError}</div> : null}
                <div className="table-wrapper">
                  <table className="data-table">
                    <caption className="sr-only">Submitted reports</caption>
                    <thead>
                      <tr>
                        <th scope="col">
                          <input
                            type="checkbox"
                            checked={allPageSelected}
                            onChange={(e) => toggleAllPage(e.target.checked)}
                            aria-label="Select all reports on this page"
                            style={{ width: 18, height: 18 }}
                          />
                        </th>
                        <th scope="col" className="sticky-col">Reporter → Reported</th>
                        <th scope="col">Report ID &amp; Date</th>
                        <th scope="col">Target</th>
                        <th scope="col">Type &amp; Description</th>
                        <th scope="col">Status</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.map((r) => {
                        const tags = Array.isArray(r.tag) ? r.tag : [];
                        const postName = r.post?.product?.productName ?? r.post?.property?.listingName ?? null;
                        return (
                          <tr key={r.id}>
                            <td>
                              <input
                                type="checkbox"
                                checked={selectedIds.has(r.id)}
                                onChange={(e) => toggleRow(r.id, e.target.checked)}
                                aria-label={`Select report ${r.id}`}
                                style={{ width: 18, height: 18 }}
                              />
                            </td>
                            <td className="sticky-col" style={{ minWidth: 170 }}>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{personName(r.reporter)}</div>
                              <div style={{ fontSize: '0.76rem', color: 'var(--danger-emphasis)', fontWeight: 600 }}>→ {personName(r.reported)}</div>
                            </td>
                            <td>
                              <div className="mono-id">{r.id}</div>
                              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{formatDate(r.createdAt)}</div>
                            </td>
                            <td>
                              <span className="status-badge">{r.targetType === 'post' ? 'Post' : 'User'}</span>
                              {postName ? <div style={{ fontSize: '0.78rem', marginTop: 4 }}>{postName}</div> : null}
                            </td>
                            <td>
                              <div style={{ maxWidth: 340 }}>
                                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--danger-emphasis)' }}>{tags.join(', ')}</div>
                                <div style={{ fontSize: '0.79rem', color: 'var(--text-main)', lineHeight: 1.45, overflowWrap: 'anywhere' }}>{r.reason}</div>
                              </div>
                            </td>
                            <td>
                              <span className={`status-badge status-${r.status.toLowerCase()}`}>
                                {REPORT_STATUS_LABELS[r.status] ?? r.status}
                              </span>
                            </td>
                            <td>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => openReport(r.id)} aria-label={`Review case ${r.id}`}>
                                Review Case
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="pagination-bar">
                  <span aria-live="polite">Page {page} · {formatCount(reportsTotal)} reports</span>
                  <div className="pagination-actions">
                    <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedIds(new Set()); }}>
                      <ChevronLeftIcon size={15} /> Prev
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={!reportsHasNext} onClick={() => { setPage((p) => p + 1); setSelectedIds(new Set()); }}>
                      Next <ChevronRightIcon size={15} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div role="tabpanel" aria-label="Ratings moderation">
          <div className="filter-bar" role="group" aria-label="Review filters">
            <div className="search-input-wrapper">
              <span className="search-icon-inline" aria-hidden="true">
                <SearchIcon size={16} />
              </span>
              <label className="sr-only" htmlFor="review-search-input">Search reviews</label>
              <input
                type="text"
                id="review-search-input"
                className="search-input"
                placeholder="Search comment or reviewer…"
                value={reviewSearchInput}
                onChange={(e) => setReviewSearchInput(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <label className="sr-only" htmlFor="review-filter-moderation">Moderation status</label>
              <select id="review-filter-moderation" className="select-custom" value={moderationFilter} onChange={(e) => { setModerationFilter(e.target.value); setReviewPage(1); }}>
                <option value="all">All Moderation Statuses</option>
                <option value="VISIBLE">Visible</option>
                <option value="HIDDEN">Hidden</option>
              </select>
            </div>
            <div>
              <label className="sr-only" htmlFor="review-filter-rating">Rating</label>
              <select id="review-filter-rating" className="select-custom" value={ratingFilter} onChange={(e) => { setRatingFilter(e.target.value); setReviewPage(1); }}>
                <option value="all">Any Rating</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={String(n)}>{n} stars</option>
                ))}
              </select>
            </div>
          </div>

          <div className="dashboard-card">
            <div className="card-header">
              <div className="card-title-group">
                <h2>Ratings &amp; Reviews ({reviewsStatus === 'ready' ? formatCount(reviewsTotal) : '…'})</h2>
                <p>Hiding a review removes it from public ratings; a reason is required and audited.</p>
              </div>
            </div>
            {reviewsStatus === 'loading' ? (
              <SkeletonRows count={5} />
            ) : reviewsStatus === 'error' ? (
              <ErrorState message={reviewsError} onRetry={() => refreshAll()} />
            ) : reviews.length === 0 ? (
              <EmptyState title="No Reviews Found" message="No reviews match your current filters." actionLabel="Clear Filters" onAction={resetReviewFilters} />
            ) : (
              <>
                <div className="table-wrapper">
                  <table className="data-table">
                    <caption className="sr-only">Ratings and reviews</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="sticky-col">Reviewer → Merchant</th>
                        <th scope="col">Rating</th>
                        <th scope="col">Comment</th>
                        <th scope="col">Moderation</th>
                        <th scope="col">Date</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviews.map((r) => {
                        const postName = r.post?.product?.productName ?? r.post?.property?.listingName ?? null;
                        const merchantName = r.merchant?.user ? personName(r.merchant.user) : 'Merchant';
                        const expanded = reviewAction?.id === r.id;
                        return (
                          <Fragment key={r.id}>
                            <tr>
                              <td className="sticky-col" style={{ minWidth: 170 }}>
                                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{personName(r.reviewer)}</div>
                                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                  → {merchantName}
                                  <div>{postName || (r.targetType === 'post' ? 'Post review' : 'Merchant review')}</div>
                                </div>
                              </td>
                              <td>
                                <span role="img" aria-label={`Rated ${r.rating} out of 5`} style={{ color: 'var(--amber-text)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                  <StarIcon size={15} /> {stars(Number(r.rating))} {Number(r.rating).toFixed(1)}
                                </span>
                              </td>
                              <td style={{ maxWidth: 340, overflowWrap: 'anywhere' }}>{r.comment ?? '—'}</td>
                              <td>
                                <span className={`status-badge status-${r.moderationStatus.toLowerCase()}`}>{r.moderationStatus}</span>
                              </td>
                              <td className="nowrap-cell">{formatDate(r.createdAt)}</td>
                              <td>
                                {r.moderationStatus === 'HIDDEN' ? (
                                  <button
                                    type="button"
                                    className="btn btn-success btn-sm"
                                    aria-expanded={expanded}
                                    onClick={() => { setReviewAction(expanded ? null : { id: r.id, target: 'VISIBLE' }); setReviewActionError(''); }}
                                  >
                                    Restore
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    aria-expanded={expanded}
                                    onClick={() => { setReviewAction(expanded ? null : { id: r.id, target: 'HIDDEN' }); setReviewActionError(''); }}
                                  >
                                    Hide
                                  </button>
                                )}
                              </td>
                            </tr>
                            {expanded && reviewAction ? (
                              <tr>
                                <td colSpan={6} style={{ background: 'var(--bg-surface)' }}>
                                  <div className="inline-action" role="group" aria-label={`${reviewAction.target === 'HIDDEN' ? 'Hide' : 'Restore'} review`}>
                                    <input
                                      type="text"
                                      className="field-input"
                                      value={reviewReason}
                                      onChange={(e) => setReviewReason(e.target.value)}
                                      placeholder={reviewAction.target === 'HIDDEN' ? 'Reason for hiding (min. 3 characters, audited)' : 'Optional reason (audited when given)'}
                                      aria-label="Reason for review moderation"
                                      data-autofocus
                                    />
                                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitReviewModeration(r)} disabled={reviewBusy}>
                                      {reviewBusy ? 'Working…' : reviewAction.target === 'HIDDEN' ? 'Confirm Hide' : 'Confirm Restore'}
                                    </button>
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReviewAction(null)} disabled={reviewBusy}>Cancel</button>
                                  </div>
                                  {reviewActionError ? <div className="alert-error" role="alert" style={{ marginTop: 8 }}>{reviewActionError}</div> : null}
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
                  <span aria-live="polite">Page {reviewPage} · {formatCount(reviewsTotal)} reviews</span>
                  <div className="pagination-actions">
                    <button type="button" className="btn btn-outline btn-sm" disabled={reviewPage <= 1} onClick={() => setReviewPage((p) => Math.max(1, p - 1))}>
                      <ChevronLeftIcon size={15} /> Prev
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={!reviewsHasNext} onClick={() => setReviewPage((p) => p + 1)}>
                      Next <ChevronRightIcon size={15} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <section className="view-container active" aria-label="Reports and reviews">
          <SkeletonRows count={6} />
        </section>
      }
    >
      <ReportsPageInner />
    </Suspense>
  );
}
