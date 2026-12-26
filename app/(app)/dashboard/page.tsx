'use client';

import { useMemo, useState, type ComponentType } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { apiFetch, downloadCsv, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { Avatar } from '@/components/Avatar';
import { EnvironmentBadge } from '@/components/EnvironmentBadge';
import { ErrorState, EmptyState, SkeletonCards } from '@/components/States';
import {
  AnalyticsIcon,
  CrownIcon,
  DownloadIcon,
  MoneyIcon,
  PackageIcon,
  PercentIcon,
  RefreshIcon,
  SettingsIcon,
  StoreIcon,
  UsersIcon,
  WalletIcon,
} from '@/components/Icons';
import { formatCount, formatDate, formatKobo, formatPoint, todayISO, isoDaysFromToday, monthStartISO, lastMonthRange, yearStartISO, daysBetween, personName } from '@/lib/format';
import type {
  AnalyticsOverview,
  ChartMetric,
  ChartPoint,
  Funnel,
  ReportItem,
  RetentionData,
  SearchAnalytics,
  VerificationListItem,
  TopCategory,
  TopMerchant,
  TransactionSummary,
} from '@/lib/types';

const DynamicChart = dynamic(() => import('@/components/MetricChart').then((m) => m.MetricChart), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: 280 }} aria-hidden="true" />,
});

type RangeKey = 'today' | '7d' | '30d' | 'this_month' | 'last_month' | 'this_year' | 'custom';

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'this_year', label: 'This Year' },
  { key: 'custom', label: 'Custom' },
];

const METRICS: Array<{ key: ChartMetric; label: string }> = [
  { key: 'value', label: 'Transacted Value' },
  { key: 'volume', label: 'Volume' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'profit', label: 'Profit' },
];

interface DashData {
  overview: AnalyticsOverview | null;
  chart: ChartPoint[];
  vendors: TopMerchant[];
  agents: TopMerchant[];
  categories: TopCategory[];
  recentTx: TransactionSummary[];
  funnel: Funnel | null;
  retention: RetentionData | null;
  searchAnalytics: SearchAnalytics | null;
}

const EMPTY: DashData = { overview: null, chart: [], vendors: [], agents: [], categories: [], recentTx: [], funnel: null, retention: null, searchAnalytics: null };

function StatCard({
  title,
  value,
  pill,
  sub,
  icon: Icon,
  accentClass,
}: {
  title: string;
  value: string;
  pill: string;
  sub: string;
  icon: ComponentType<{ size?: number }>;
  accentClass?: string;
}) {
  return (
    <div className={`stat-card${accentClass ? ` ${accentClass}` : ''}`}>
      <div className="stat-card-top">
        <span className="stat-card-title">{title}</span>
        <span className="stat-card-icon" aria-hidden="true">
          <Icon size={17} />
        </span>
      </div>
      <div className="stat-card-value">{value}</div>
      <div className="stat-card-footer">
        <span className="stat-pill">{pill}</span>
        <span>{sub}</span>
      </div>
    </div>
  );
}

function TopMerchantList({
  title,
  subtitle,
  merchants,
  onOpen,
}: {
  title: string;
  subtitle: string;
  merchants: TopMerchant[];
  onOpen: (merchantId: string) => void;
}) {
  return (
    <div className="dashboard-card" style={{ marginBottom: 0 }}>
      <div className="card-header" style={{ marginBottom: 10 }}>
        <div className="card-title-group">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      {merchants.length === 0 ? (
        <EmptyState title="No data yet" message="No merchants recorded activity in this period." />
      ) : (
        <div>
          {merchants.map((m) => {
            const name = personName(m.merchant?.user);
            return (
              <button key={m.merchantId} type="button" className="performer-row" onClick={() => onOpen(m.merchantId)} aria-label={`View ${name} profile`}>
                <Avatar url={m.merchant?.user?.profilePicture} name={name} className="avatar-fallback" />
                <span className="performer-main">
                  <span className="performer-name">{name}</span>
                  <span className="performer-meta">
                    {m.merchant?.category?.name ?? 'Uncategorized'}
                    {m.merchant?.ratingAvg != null ? ` · ★ ${Number(m.merchant.ratingAvg).toFixed(1)}` : ''}
                    {m.paidOrders > 0 ? ` · ${formatCount(m.paidOrders)} paid orders` : ''}
                  </span>
                </span>
                <span className="price-tag">{formatKobo(m.grossKobo)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { openUser, openTransaction, setFeeOpen, toast, paystackModeStatus } = useUi();
  const [retentionGrain, setRetentionGrain] = useState<'week' | 'month'>('week');

  const [rangeKey, setRangeKey] = useState<RangeKey>('this_year');
  const [customFrom, setCustomFrom] = useState(monthStartISO());
  const [customTo, setCustomTo] = useState(todayISO());
  const [appliedCustom, setAppliedCustom] = useState<{ from: string; to: string } | null>(null);
  const [metric, setMetric] = useState<ChartMetric>('value');
  const [nonce, setNonce] = useState(0);

  const range = useMemo((): { from: string; to: string } => {
    const today = todayISO();
    switch (rangeKey) {
      case 'today':
        return { from: today, to: today };
      case '7d':
        return { from: isoDaysFromToday(6), to: today };
      case '30d':
        return { from: isoDaysFromToday(29), to: today };
      case 'this_month':
        return { from: monthStartISO(), to: today };
      case 'last_month':
        return lastMonthRange();
      case 'custom':
        return appliedCustom ?? { from: monthStartISO(), to: today };
      case 'this_year':
      default:
        return { from: yearStartISO(), to: today };
    }
  }, [rangeKey, appliedCustom]);

  const bucket = daysBetween(range.from, range.to) > 62 ? 'month' : 'day';

  // Money data follows the active Paystack mode (topbar badge): the
  // backend computes overview/chart/recent-tx money figures for the
  // requested environment live from transactions. When the mode is not
  // yet known (moderators), no environment is sent and the backend
  // returns all-environment figures.
  const envParam = paystackModeStatus ? (paystackModeStatus.mode === 'live' ? 'LIVE' : 'TEST') : undefined;

  const dashQuery = useAsyncData<DashData>(
    `${range.from}|${range.to}|${bucket}|${metric}|${nonce}|${retentionGrain}|${envParam ?? 'ALL'}`,
    async (signal) => {
      const rangeQs = { from: range.from, to: range.to };
      const settled = await Promise.allSettled([
        apiFetch<ApiEnvelope<AnalyticsOverview>>(`/admin/analytics/overview${qs({ ...rangeQs, environment: envParam })}`, { signal }),
        apiFetch<ApiEnvelope<{ series: ChartPoint[] }>>(`/admin/analytics/chart${qs({ ...rangeQs, bucket, metric, environment: envParam })}`, { signal }),
        apiFetch<ApiEnvelope<TopMerchant[]>>(`/admin/analytics/top-merchants${qs({ ...rangeQs, kind: 'vendors', limit: 5 })}`, { signal }),
        apiFetch<ApiEnvelope<TopMerchant[]>>(`/admin/analytics/top-merchants${qs({ ...rangeQs, kind: 'agents', limit: 5 })}`, { signal }),
        apiFetch<ApiEnvelope<TopCategory[]>>(`/admin/analytics/top-categories${qs({ ...rangeQs, limit: 5 })}`, { signal }),
        apiFetch<ApiEnvelope<TransactionSummary[]>>(`/admin/dashboard/recent-transactions${qs({ limit: 8, environment: envParam })}`, { signal }),
        apiFetch<ApiEnvelope<Funnel>>(`/admin/analytics/funnel${qs(rangeQs)}`, { signal }),
        apiFetch<ApiEnvelope<RetentionData>>(`/admin/analytics/retention${qs({ ...rangeQs, grain: retentionGrain })}`, { signal }),
        apiFetch<ApiEnvelope<SearchAnalytics>>(`/admin/analytics/search${qs(rangeQs)}`, { signal }),
      ]);
      const [overview, chart, vendors, agents, categories, recentTx, funnel, retention, searchAnalytics] = settled;
      const asArray = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
      const next: DashData = {
        overview: overview.status === 'fulfilled' ? overview.value.data : null,
        chart: chart.status === 'fulfilled' ? asArray<ChartPoint>(chart.value.data?.series) : [],
        vendors: vendors.status === 'fulfilled' ? asArray<TopMerchant>(vendors.value.data) : [],
        agents: agents.status === 'fulfilled' ? asArray<TopMerchant>(agents.value.data) : [],
        categories: categories.status === 'fulfilled' ? asArray<TopCategory>(categories.value.data) : [],
        recentTx: recentTx.status === 'fulfilled' ? asArray<TransactionSummary>(recentTx.value.data) : [],
        funnel:
          funnel.status === 'fulfilled' && funnel.value.data && Array.isArray(funnel.value.data.stages)
            ? funnel.value.data
            : null,
        retention:
          retention.status === 'fulfilled' && retention.value.data && Array.isArray(retention.value.data.cohorts)
            ? retention.value.data
            : null,
        searchAnalytics: searchAnalytics.status === 'fulfilled' ? (searchAnalytics.value.data ?? null) : null,
      };
      if (next.overview?.current && !Array.isArray(next.overview.current.activeSubscriptionsByPlan)) {
        next.overview.current.activeSubscriptionsByPlan = [];
      }
      if (!next.overview) {
        const firstError = settled.find((s) => s.status === 'rejected');
        if (firstError && firstError.status === 'rejected') {
          throw firstError.reason instanceof Error ? firstError.reason : new Error('Could not load the dashboard.');
        }
      }
      return next;
    },
  );
  const data = dashQuery.data ?? EMPTY;
  const status = dashQuery.isLoading ? 'loading' : dashQuery.error ? 'error' : 'ready';
  const error = dashQuery.error ?? '';

  const opsQuery = useAsyncData<{ pendingVerifications: number | null; newReports: number | null }>(`ops-widgets|${nonce}`, async (signal) => {
    const [verifs, reports] = await Promise.allSettled([
      apiFetch<Paginated<VerificationListItem>>(`/admin/verifications${qs({ status: 'PENDING_CONFIRMATION', limit: 1 })}`, { signal }),
      apiFetch<Paginated<ReportItem>>(`/admin/reports${qs({ status: 'PENDING', limit: 1 })}`, { signal }),
    ]);
    return {
      pendingVerifications: verifs.status === 'fulfilled' ? (verifs.value.total ?? 0) : null,
      newReports: reports.status === 'fulfilled' ? (reports.value.total ?? 0) : null,
    };
  });

  const overview = data.overview;
  const totals = overview?.totals;
  const current = overview?.current;
  const maxFunnel = data.funnel ? Math.max(...data.funnel.stages.map((s) => s.count), 1) : 1;

  return (
    <section className="view-container active" aria-label="Platform dashboard">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Platform Dashboard</h1>
          <p>Real-time marketplace oversight, revenue metrics, subscriptions &amp; transactions</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh Data
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setFeeOpen(true)}>
            <SettingsIcon size={15} /> Platform Fee Settings
          </button>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Date range">
        <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.06em', color: 'var(--text-subtle)' }}>TIMEFRAME:</span>
        <div className="date-filter-group" role="group" aria-label="Timeframe presets">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`filter-chip${rangeKey === option.key ? ' active' : ''}`}
              aria-pressed={rangeKey === option.key}
              onClick={() => setRangeKey(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        {rangeKey === 'custom' ? (
          <form
            className="custom-date-inputs"
            onSubmit={(e) => {
              e.preventDefault();
              if (customFrom && customTo && customFrom <= customTo) setAppliedCustom({ from: customFrom, to: customTo });
            }}
          >
            <label>
              <span className="sr-only">From date</span>
              <span aria-hidden="true">From</span>{' '}
              <input type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} required />
            </label>
            <label>
              <span className="sr-only">To date</span>
              <span aria-hidden="true">To</span>{' '}
              <input type="date" value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} required />
            </label>
            <button type="submit" className="btn btn-primary btn-sm">Apply</button>
          </form>
        ) : null}
        <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          {formatDate(range.from)} – {formatDate(range.to)}
        </span>
      </div>

      {overview?.partialHistory ? (
        <div className="alert-warn" role="status" style={{ marginBottom: 20 }}>
          Analytics rollups for part of this range are not yet available — totals cover {overview.rollupDays} day(s) of recorded data.
        </div>
      ) : null}

      {status === 'loading' ? (
        <>
          <SkeletonCards count={8} />
          <div className="skeleton" style={{ height: 320, marginBottom: 24 }} aria-hidden="true" />
        </>
      ) : status === 'error' ? (
        <div className="dashboard-card">
          <ErrorState message={error} onRetry={() => setNonce((v) => v + 1)} />
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <StatCard title="Total Users" value={formatCount(current?.totalUsers)} pill="All time" sub="Registered accounts" icon={UsersIcon} />
            <StatCard title="Merchants" value={formatCount(current?.totalMerchants)} pill="Vendors & agents" sub="Seller accounts" icon={StoreIcon} />
            <StatCard title="Active Listings" value={formatCount(current?.activeListings)} pill="Live now" sub="Products & properties" icon={PackageIcon} />
            <StatCard title="Active Subscriptions" value={formatCount(current?.activeSubscriptions)} pill="Current" sub="Across all plans" icon={CrownIcon} />
            <StatCard title="Orders in Period" value={formatCount(totals?.orders)} pill="Period" sub={`${formatDate(range.from)} – ${formatDate(range.to)}`} icon={AnalyticsIcon} />
            <StatCard
              title="Paid Orders"
              value={formatCount(totals?.paidOrders)}
              pill={totals ? `${Math.round((totals.paidConversion ?? 0) * 100)}% conversion` : 'Period'}
              sub={`${formatCount(totals?.newUsers)} new users in period`}
              icon={WalletIcon}
            />
            <StatCard title="Total Transacted Value" value={formatKobo(totals?.grossKobo)} pill="Gross Volume" sub="All sales & rentals in period" icon={MoneyIcon} accentClass="card-transacted" />
            <StatCard title="Platform Revenue" value={formatKobo(totals?.platformRevenueKobo)} pill="Kova commission" sub="From platform charges" icon={PercentIcon} accentClass="card-profit" />
          </div>

          {opsQuery.data && (opsQuery.data.pendingVerifications !== null || opsQuery.data.newReports !== null) ? (
            <div className="reports-stat-grid" style={{ marginBottom: 24 }} role="group" aria-label="Operational queues">
              {opsQuery.data.pendingVerifications !== null ? (
                <button type="button" className="stat-card" style={{ textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer' }} onClick={() => router.push('/verifications?status=PENDING_CONFIRMATION')} aria-label={`Review ${formatCount(opsQuery.data.pendingVerifications)} pending verifications`}>
                  <div className="stat-card-top"><span className="stat-card-title">Pending Verifications</span></div>
                  <div className="stat-card-value">{formatCount(opsQuery.data.pendingVerifications)}</div>
                  <div className="stat-card-footer"><span className="stat-pill">Review queue</span><span>Awaiting decision</span></div>
                </button>
              ) : null}
              {opsQuery.data.newReports !== null ? (
                <button type="button" className="stat-card" style={{ textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer' }} onClick={() => router.push('/reports?status=PENDING')} aria-label={`Triage ${formatCount(opsQuery.data.newReports)} new reports`}>
                  <div className="stat-card-top"><span className="stat-card-title">New Reports</span></div>
                  <div className="stat-card-value">{formatCount(opsQuery.data.newReports)}</div>
                  <div className="stat-card-footer"><span className="stat-pill">Triage</span><span>Awaiting first review</span></div>
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="card-header" style={{ marginBottom: 12 }}>
            <div className="card-title-group">
              <h2>Active Subscriptions Overview</h2>
              <p>{current ? `${formatCount(current.activeSubscriptions)} total subscribed merchants across active plans. Select a plan to view its users.` : ''}</p>
            </div>
          </div>
          {current && current.activeSubscriptionsByPlan.length > 0 ? (
            <div className="sub-overview-grid">
              {current.activeSubscriptionsByPlan.map((plan) => {
                const pct = current.activeSubscriptions > 0 ? Math.round((plan.count / current.activeSubscriptions) * 100) : 0;
                return (
                  <button
                    key={plan.planId}
                    type="button"
                    className="sub-plan-card"
                    style={{ textAlign: 'left', fontFamily: 'inherit' }}
                    onClick={() => router.push(`/users?planId=${encodeURIComponent(plan.planId)}`)}
                    aria-label={`View users on the ${plan.planName ?? 'plan'} plan`}
                  >
                    <div className="sub-plan-header">
                      <span className="sub-badge sub-badge-gold">{plan.planName ?? 'Plan'}</span>
                      <span className="sub-plan-percent">{pct}% of subscribers</span>
                    </div>
                    <div className="sub-plan-count">{formatCount(plan.count)} Users</div>
                    <div className="sub-plan-bar" aria-hidden="true">
                      <div className="sub-plan-progress" style={{ width: `${pct}%`, background: 'var(--kova-emerald)' }} />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="dashboard-card">
              <EmptyState title="No active subscriptions" message="No merchant currently has an active subscription plan." />
            </div>
          )}

          <div className="chart-container">
            <div className="chart-header">
              <div className="card-title-group">
                <h2>Marketplace Performance</h2>
                <p>
                  {METRICS.find((m) => m.key === metric)?.label} (
                  {bucket === 'month' ? 'monthly' : 'daily'} · {formatDate(range.from)} – {formatDate(range.to)})
                </p>
              </div>
              <div className="metric-tabs" role="tablist" aria-label="Chart metric">
                {METRICS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    role="tab"
                    aria-selected={metric === m.key}
                    className={`metric-tab${metric === m.key ? ' active' : ''}`}
                    onClick={() => setMetric(m.key)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            {data.chart.length === 0 ? (
              <EmptyState title="No chart data" message="No analytics rollup data is recorded for this period yet." />
            ) : (
              <>
                <DynamicChart points={data.chart} metric={metric} />
                <p className="sr-only">
                  Latest period {data.chart[data.chart.length - 1].label}: {formatPoint(data.chart[data.chart.length - 1], metric)}.
                </p>
              </>
            )}
          </div>

          <div className="performers-grid">
            <TopMerchantList title="Top Vendors" subtitle="Product sellers by transacted value" merchants={data.vendors} onOpen={openUser} />
            <TopMerchantList title="Top Agents" subtitle="Property agents by transacted value" merchants={data.agents} onOpen={openUser} />
          </div>

          <div className="transactions-activity-grid">
            <div className="dashboard-card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div className="card-title-group">
                  <h2>Recent Transactions</h2>
                  <p>Latest marketplace transactions across the platform</p>
                </div>
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => downloadCsv(`/admin/transactions/export${qs({ from: range.from, to: range.to })}`, 'transactions-export.csv').catch((err: unknown) => toast(err instanceof Error ? err.message : 'Export failed.', 'error'))}
                    aria-label="Export transactions as CSV"
                  >
                    <DownloadIcon size={15} /> Export CSV
                  </button>
                </div>
              </div>
              {data.recentTx.length === 0 ? (
                <EmptyState title="No transactions yet" message="Recent transactions will appear here once buyers start transacting." />
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <caption className="sr-only">Recent transactions</caption>
                    <thead>
                      <tr>
                        <th scope="col">Item</th>
                        <th scope="col">Parties</th>
                        <th scope="col">Amount</th>
                        <th scope="col">Fee</th>
                        <th scope="col">Status</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentTx.map((tx) => (
                        <tr key={tx.id}>
                          <td style={{ minWidth: 170, maxWidth: 280, overflowWrap: 'break-word' }}>{tx.listingName ?? '—'}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {personName(tx.payer)} → {personName(tx.payee)}
                          </td>
                          <td className="price-tag nowrap-cell">{formatKobo(tx.amount)}</td>
                          <td className="fee-tag nowrap-cell">{formatKobo(tx.platformCharge)}</td>
                          <td>
                            <span className={`status-badge status-${tx.status.toLowerCase()}`}>{tx.status}</span>{' '}
                            <EnvironmentBadge environment={tx.paymentGateway?.environment ?? tx.environment} />
                          </td>
                          <td>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openTransaction(tx.id)} aria-label={`Details for transaction ${tx.id}`}>
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="dashboard-card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div className="card-title-group">
                  <h2>Engagement Funnel</h2>
                  <p>Views to paid orders in the selected period</p>
                </div>
              </div>
              {data.funnel && data.funnel.stages.length > 0 ? (
                <div>
                  {data.funnel.stages.map((stage) => (
                    <div className="funnel-row" key={stage.stage}>
                      <div className="funnel-label">
                        <span style={{ textTransform: 'capitalize' }}>{stage.stage}</span>
                        <strong>{formatCount(stage.count)}</strong>
                      </div>
                      <div className="funnel-bar" style={{ width: `${Math.max((stage.count / maxFunnel) * 100, 1.5)}%` }} aria-hidden="true" />
                    </div>
                  ))}
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Overall view-to-paid rate: {Math.round((data.funnel.overallPaidRate ?? 0) * 1000) / 10}%
                  </p>
                </div>
              ) : (
                <EmptyState title="No funnel data" message="Engagement events will appear here once tracking records them." />
              )}
            </div>
          </div>

          <div className="performers-grid" style={{ marginTop: 24 }}>
            <div className="dashboard-card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div className="card-title-group">
                  <h2>Merchant Retention</h2>
                  <p>Share of each cohort active again in later {retentionGrain === 'week' ? 'weeks' : 'months'}</p>
                </div>
                <div className="card-actions" role="group" aria-label="Retention grain">
                  {(['week', 'month'] as const).map((grain) => (
                    <button
                      key={grain}
                      type="button"
                      className={`btn btn-sm ${retentionGrain === grain ? 'btn-primary' : 'btn-outline'}`}
                      aria-pressed={retentionGrain === grain}
                      onClick={() => setRetentionGrain(grain)}
                    >
                      {grain === 'week' ? 'Weekly' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>
              {data.retention && data.retention.cohorts.length > 0 ? (
                <div className="table-wrapper">
                  <table className="data-table retention-table">
                    <caption className="sr-only">Merchant retention by cohort</caption>
                    <thead>
                      <tr>
                        <th scope="col">Cohort</th>
                        <th scope="col">Merchants</th>
                        {data.retention.cohorts[0].retention.map((r) => (
                          <th scope="col" key={r.offset}>{retentionGrain === 'week' ? `W${r.offset}` : `M${r.offset}`}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.retention.cohorts.map((cohort) => (
                        <tr key={cohort.cohort}>
                          <td className="nowrap-cell">{cohort.cohort}</td>
                          <td>{formatCount(cohort.size)}</td>
                          {cohort.retention.map((r) => (
                            <td
                              key={r.offset}
                              className="retention-cell"
                              style={{ background: `rgba(16, 185, 129, ${(Math.min(Math.max(r.rate, 0), 1) * 0.35).toFixed(3)})` }}
                            >
                              {Math.round(r.rate * 100)}%
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No retention data" message="Cohorts appear once merchants have activity spanning multiple periods." />
              )}
            </div>

            <div className="dashboard-card" style={{ marginBottom: 0 }}>
              <div className="card-header">
                <div className="card-title-group">
                  <h2>Search Analytics</h2>
                  <p>Marketplace search submits in the selected period</p>
                </div>
              </div>
              {data.searchAnalytics && data.searchAnalytics.totalSearches > 0 ? (
                <div>
                  <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', marginBottom: 16 }}>
                    <div className="stat-card" style={{ padding: 12 }}>
                      <div className="stat-card-title">Searches</div>
                      <div className="stat-card-value" style={{ fontSize: '1.2rem' }}>{formatCount(data.searchAnalytics.totalSearches)}</div>
                    </div>
                    <div className="stat-card" style={{ padding: 12 }}>
                      <div className="stat-card-title">Unique actors</div>
                      <div className="stat-card-value" style={{ fontSize: '1.2rem' }}>{formatCount(data.searchAnalytics.uniqueActorsApprox)}</div>
                    </div>
                    <div className="stat-card" style={{ padding: 12 }}>
                      <div className="stat-card-title">Avg results</div>
                      <div className="stat-card-value" style={{ fontSize: '1.2rem' }}>{data.searchAnalytics.avgResultCount != null ? Math.round(data.searchAnalytics.avgResultCount * 10) / 10 : '—'}</div>
                    </div>
                  </div>
                  {data.searchAnalytics.bySource.length > 0 ? (
                    <div style={{ marginBottom: 12 }}>
                      <div className="kicker-label">By source</div>
                      {data.searchAnalytics.bySource.map((row) => (
                        <div key={String(row.source)} className="funnel-row">
                          <div className="funnel-label"><span>{row.source ?? 'unknown'}</span><strong>{formatCount(row.count)}</strong></div>
                          <div className="funnel-bar" style={{ width: `${Math.max((row.count / Math.max(...data.searchAnalytics!.bySource.map((s) => s.count), 1)) * 100, 1.5)}%` }} aria-hidden="true" />
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {data.searchAnalytics.byPlatform.length > 0 ? (
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Platforms: {data.searchAnalytics.byPlatform.map((row) => `${row.platform} (${formatCount(row.count)})`).join(' · ')}
                    </p>
                  ) : null}
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Query length:{' '}
                    {Object.entries(data.searchAnalytics.queryLengthBuckets).map(([bucket, count]) => `${bucket}: ${formatCount(count)}`).join(' · ')}
                  </p>
                </div>
              ) : (
                <EmptyState title="No search data" message="Search submits in this period will appear here once shoppers start searching." />
              )}
            </div>
          </div>

          <div className="dashboard-card" style={{ marginTop: 24 }}>
            <div className="card-header">
              <div className="card-title-group">
                <h2>Best Categories</h2>
                <p>Top performing listing categories in the selected period</p>
              </div>
            </div>
            {data.categories.length === 0 ? (
              <EmptyState title="No category data" message="Category performance will appear here once listings record activity." />
            ) : (
              <div>
                {data.categories.map((cat) => (
                  <button
                    key={cat.categoryId}
                    type="button"
                    className="performer-row"
                    onClick={() => router.push(`/users?categoryId=${encodeURIComponent(cat.categoryId)}`)}
                    aria-label={`View users in ${cat.categoryName ?? 'this category'}`}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span className="performer-main">
                      <span className="performer-name">{cat.categoryName ?? 'Uncategorized'}</span>
                      <span className="performer-meta">
                        {formatCount(cat.listingsCount)} listings · {formatCount(cat.views)} views · {formatCount(cat.paidOrders)} paid orders
                      </span>
                    </span>
                    <span className="price-tag">{formatKobo(cat.grossKobo)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
