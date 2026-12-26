'use client';

import { useEffect, useState } from 'react';
import { apiFetch, downloadCsv, qs, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, RefreshIcon, SearchIcon } from '@/components/Icons';
import { formatDate, formatKobo, personName } from '@/lib/format';
import { EnvironmentBadge } from '@/components/EnvironmentBadge';
import type { TransactionSummary } from '@/lib/types';

const PAGE_SIZE = 20;
const TYPE_OPTIONS = ['SUBSCRIPTION', 'POST_PAYMENT', 'WITHDRAWAL', 'REFUND', 'REFERRAL_CREDIT'];
const STATUS_OPTIONS = ['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'REVERSED', 'REFUNDED'];

export default function TransactionsPage() {
  const { openTransaction, toast, paystackModeStatus } = useUi();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  // Defaults to the currently active Paystack mode (until the admin picks
  // a scope explicitly), so the list updates when the mode toggles.
  const [envOverride, setEnvOverride] = useState<string | null>(null);
  const envFilter = envOverride ?? (paystackModeStatus ? (paystackModeStatus.mode === 'live' ? 'LIVE' : 'TEST') : 'all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // (page resets happen in the date handlers below)

  const query = qs({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    type: typeFilter === 'all' ? undefined : typeFilter,
    status: statusFilter === 'all' ? undefined : statusFilter,
    environment: envFilter === 'all' ? undefined : envFilter,
    from: from || undefined,
    to: to || undefined,
  });
  const exportQuery = qs({
    search: search || undefined,
    type: typeFilter === 'all' ? undefined : typeFilter,
    status: statusFilter === 'all' ? undefined : statusFilter,
    environment: envFilter === 'all' ? undefined : envFilter,
    from: from || undefined,
    to: to || undefined,
  });

  const txQuery = useAsyncData<Paginated<TransactionSummary>>(`transactions|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<TransactionSummary>>(`/admin/transactions${query}`, { signal }),
  );
  const txs = txQuery.data?.data ?? [];
  const total = txQuery.data?.total ?? 0;
  const hasNext = Boolean(txQuery.data?.hasNext);

  const filtersActive = searchInput || typeFilter !== 'all' || statusFilter !== 'all' || envFilter !== 'all' || from || to;
  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setEnvOverride(null);
    setFrom('');
    setTo('');
    setPage(1);
  }

  return (
    <section className="view-container active" aria-label="Transactions">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Transactions</h1>
          <p>All marketplace payments — inspect settlement breakdowns and refund.</p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => downloadCsv(`/admin/transactions/export${exportQuery}`, 'transactions-export.csv').catch((err: unknown) => toast(err instanceof Error ? err.message : 'Export failed.', 'error'))}
            aria-label="Export filtered transactions as CSV"
          >
            <DownloadIcon size={15} /> Export CSV
          </button>
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          {filtersActive ? (
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>Reset Filters</button>
          ) : null}
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Transaction filters">
        <div className="search-input-wrapper">
          <span className="search-icon-inline" aria-hidden="true"><SearchIcon size={16} /></span>
          <label className="sr-only" htmlFor="tx-search-input">Search transactions</label>
          <input id="tx-search-input" type="text" className="search-input" placeholder="Search transaction ID or gateway reference…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="sr-only" htmlFor="tx-filter-type">Transaction type</label>
          <select id="tx-filter-type" className="select-custom" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
            <option value="all">All Types</option>
            {TYPE_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="tx-filter-status">Transaction status</label>
          <select id="tx-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="tx-filter-environment">Paystack environment</label>
          <select id="tx-filter-environment" className="select-custom" value={envFilter} onChange={(e) => { setEnvOverride(e.target.value); setPage(1); }}>
            <option value="all">All Environments</option>
            <option value="TEST">Sandbox (Test)</option>
            <option value="LIVE">Live</option>
          </select>
        </div>
        <div className="custom-date-inputs">
          <label>
            <span className="sr-only">From date</span>
            <span aria-hidden="true">From</span>{' '}
            <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          </label>
          <label>
            <span className="sr-only">To date</span>
            <span aria-hidden="true">To</span>{' '}
            <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
          </label>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>All transactions ({txQuery.isLoading ? '…' : total})</h2>
            <p>Open a transaction for the gross/fee/net breakdown, parties, and refund.</p>
          </div>
        </div>
        {txQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : txQuery.error ? (
          <ErrorState message={txQuery.error} onRetry={() => txQuery.reload()} />
        ) : txs.length === 0 ? (
          <EmptyState title="No transactions found" message="No transactions match these filters." actionLabel={filtersActive ? 'Clear Filters' : undefined} onAction={filtersActive ? resetFilters : undefined} />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Transactions</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Transaction</th>
                    <th scope="col">Item</th>
                    <th scope="col">Parties</th>
                    <th scope="col">Type</th>
                    <th scope="col">Environment</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Fee</th>
                    <th scope="col">Status</th>
                    <th scope="col">Date</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {txs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="sticky-col">
                        <div className="mono-id" style={{ color: 'var(--text-main)', fontWeight: 600 }}>{tx.id}</div>
                        {tx.paymentGateway?.providerRef ? <div className="entity-meta">{tx.paymentGateway.providerRef}</div> : null}
                      </td>
                      <td style={{ minWidth: 160, overflowWrap: 'break-word' }}>{tx.listingName ?? '—'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{personName(tx.payer)} → {personName(tx.payee)}</td>
                      <td>{tx.type}</td>
                      <td><EnvironmentBadge environment={tx.paymentGateway?.environment ?? tx.environment} /></td>
                      <td className="price-tag nowrap-cell">{formatKobo(tx.amount)}</td>
                      <td className="fee-tag nowrap-cell">{formatKobo(tx.platformCharge)}</td>
                      <td><span className={`status-badge status-${tx.status.toLowerCase()}`}>{tx.status}</span></td>
                      <td className="nowrap-cell">{formatDate(tx.createdAt)}</td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openTransaction(tx.id)} aria-label={`Details for transaction ${tx.id}`}>Details</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} transactions</span>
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
