'use client';

import { useEffect, useState } from 'react';
import { apiFetch, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon, XIcon } from '@/components/Icons';
import { formatDate, formatDateTime, formatKobo, personName } from '@/lib/format';
import type { OrderItem } from '@/lib/types';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = ['PENDING', 'PROCESSED', 'FAILED'];

function OrderDetailModal({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const { openUser } = useUi();
  const open = orderId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);
  const detailQuery = useAsyncData<OrderItem>(orderId ? `order:${orderId}` : 'off', async (signal) => {
    if (!orderId) return null as unknown as OrderItem;
    const payload = await apiFetch<ApiEnvelope<OrderItem>>(`/admin/orders/${encodeURIComponent(orderId)}`, { signal });
    return payload.data;
  });
  if (!open) return null;
  const order = detailQuery.data;
  return (
    <div className="modal-overlay active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Order details" tabIndex={-1} style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 10 }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Order detail</h3>
            {order ? <div className="mono-id" style={{ marginTop: 2 }}>{order.id}</div> : null}
          </div>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close order details">
            <XIcon size={16} />
          </button>
        </div>
        {detailQuery.isLoading ? (
          <SkeletonRows count={4} />
        ) : detailQuery.error ? (
          <ErrorState message={detailQuery.error} onRetry={() => detailQuery.reload()} />
        ) : order ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="info-card" style={{ marginBottom: 0, display: 'grid', gap: 6, fontSize: '0.86rem' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`status-badge status-${order.status.toLowerCase()}`}>{order.status}</span>
                <span className="price-tag">{formatKobo(order.amount)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Qty {order.quantity}</span>
              </div>
              <div>Item: {order.listingName ?? '—'}</div>
              {order.reference ? <div>Reference: <span className="mono-id">{order.reference}</span></div> : null}
              <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                Created {formatDateTime(order.createdAt)} · Updated {formatDateTime(order.updatedAt)}
              </div>
            </div>
            <div className="two-party-grid">
              <div className="history-entry">
                <div className="party-heading">Buyer</div>
                <div style={{ fontWeight: 700 }}>{personName(order.user)}</div>
                {order.user?.email ? <div className="entity-meta">{order.user.email}</div> : null}
                {order.userId ? (
                  <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => openUser(order.userId as string)}>View Profile</button>
                ) : null}
              </div>
              <div className="history-entry">
                <div className="party-heading">Merchant</div>
                <div style={{ fontWeight: 700 }}>{personName(order.merchant?.user)}</div>
                {order.merchant?.user?.email ? <div className="entity-meta">{order.merchant.user.email}</div> : null}
                {order.merchantId ? (
                  <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => openUser(order.merchantId as string)}>View Profile</button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  const { openUser } = useUi();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // (page resets happen in the date handlers below)

  const query = qs({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    from: from || undefined,
    to: to || undefined,
  });

  const ordersQuery = useAsyncData<Paginated<OrderItem>>(`orders|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<OrderItem>>(`/admin/orders${query}`, { signal }),
  );
  const orders = ordersQuery.data?.data ?? [];
  const total = ordersQuery.data?.total ?? 0;
  const hasNext = Boolean(ordersQuery.data?.hasNext);
  const filtersActive = searchInput || statusFilter !== 'all' || from || to;

  return (
    <section className="view-container active" aria-label="Orders">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Orders</h1>
          <p>Marketplace orders across buyers and merchants (read-only).</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          {filtersActive ? (
            <button type="button" className="btn btn-secondary" onClick={() => { setSearchInput(''); setSearch(''); setStatusFilter('all'); setFrom(''); setTo(''); setPage(1); }}>Reset Filters</button>
          ) : null}
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Order filters">
        <div className="search-input-wrapper">
          <label className="sr-only" htmlFor="orders-search-input">Search orders</label>
          <input id="orders-search-input" type="text" className="search-input" style={{ paddingLeft: 12 }} placeholder="Search order ID or reference…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="sr-only" htmlFor="orders-filter-status">Order status</label>
          <select id="orders-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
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
            <h2>All orders ({ordersQuery.isLoading ? '…' : total})</h2>
            <p>Open an order for buyer, merchant, and settlement context.</p>
          </div>
        </div>
        {ordersQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : ordersQuery.error ? (
          <ErrorState message={ordersQuery.error} onRetry={() => ordersQuery.reload()} />
        ) : orders.length === 0 ? (
          <EmptyState title="No orders found" message="No orders match these filters." />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Orders</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Order</th>
                    <th scope="col">Item</th>
                    <th scope="col">Buyer</th>
                    <th scope="col">Merchant</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Status</th>
                    <th scope="col">Date</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td className="sticky-col">
                        <div className="mono-id" style={{ color: 'var(--text-main)', fontWeight: 600 }}>{order.id}</div>
                        {order.reference ? <div className="entity-meta">{order.reference}</div> : null}
                      </td>
                      <td style={{ minWidth: 160, overflowWrap: 'break-word' }}>{order.listingName ?? '—'}</td>
                      <td>
                        {order.userId ? (
                          <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openUser(order.userId as string)} aria-label={`View buyer ${personName(order.user)}`}>
                            <span className="entity-details"><span className="entity-name">{personName(order.user)}</span></span>
                          </button>
                        ) : personName(order.user)}
                      </td>
                      <td>
                        {order.merchantId ? (
                          <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openUser(order.merchantId as string)} aria-label={`View merchant ${personName(order.merchant?.user)}`}>
                            <span className="entity-details"><span className="entity-name">{personName(order.merchant?.user)}</span></span>
                          </button>
                        ) : personName(order.merchant?.user)}
                      </td>
                      <td className="price-tag nowrap-cell">{formatKobo(order.amount)}</td>
                      <td><span className={`status-badge status-${order.status.toLowerCase()}`}>{order.status}</span></td>
                      <td className="nowrap-cell">{formatDate(order.createdAt)}</td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelected(order.id)} aria-label={`View order ${order.id}`}>View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} orders</span>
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

      <OrderDetailModal orderId={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
