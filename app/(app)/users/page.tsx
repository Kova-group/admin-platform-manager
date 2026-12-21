'use client';

import { Fragment, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch, downloadCsv, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { Avatar } from '@/components/Avatar';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, RefreshIcon, SearchIcon } from '@/components/Icons';
import { formatCount, formatDate, formatKobo, personName } from '@/lib/format';
import type { AdminUserListItem, Category, Plan, TopMerchant } from '@/lib/types';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

type RowAction = 'suspend' | 'block' | 'unsuspend';

function UsersPageInner() {
  const searchParams = useSearchParams();
  const { openUser, toast, bumpDataVersion, dataVersion } = useUi();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // all | vendor | agent | customer
  const [statusFilter, setStatusFilter] = useState('all'); // all | active | suspended | blocked
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? 'all');
  const [planId, setPlanId] = useState(searchParams.get('planId') ?? 'all');
  const [minRating, setMinRating] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [nonce, setNonce] = useState(0);

  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [vendors, setVendors] = useState<TopMerchant[]>([]);
  const [agents, setAgents] = useState<TopMerchant[]>([]);

  const [rowAction, setRowAction] = useState<{ userId: string; action: RowAction } | null>(null);
  const [rowReason, setRowReason] = useState('');
  const [rowBusy, setRowBusy] = useState(false);
  const [rowError, setRowError] = useState('');

  // Debounced search — the input itself never remounts, so focus/caret survive.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Filter option lists + top performers (range-free; backend defaults apply).
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<ApiEnvelope<Category[]>>('/admin/categories', { signal: controller.signal })
      .then((p) => setCategories(p.data ?? []))
      .catch(() => setCategories([]));
    apiFetch<ApiEnvelope<Plan[]>>('/admin/plans', { signal: controller.signal })
      .then((p) => setPlans(p.data ?? []))
      .catch(() => setPlans([]));
    apiFetch<ApiEnvelope<TopMerchant[]>>(`/admin/analytics/top-merchants${qs({ kind: 'vendors', limit: 5 })}`, { signal: controller.signal })
      .then((p) => setVendors(p.data ?? []))
      .catch(() => setVendors([]));
    apiFetch<ApiEnvelope<TopMerchant[]>>(`/admin/analytics/top-merchants${qs({ kind: 'agents', limit: 5 })}`, { signal: controller.signal })
      .then((p) => setAgents(p.data ?? []))
      .catch(() => setAgents([]));
    return () => controller.abort();
  }, []);

  const query = useMemo(() => {
    const params: Record<string, string | number | undefined> = {
      page,
      limit: pageSize,
      search: search || undefined,
      accountStatus: statusFilter === 'all' ? undefined : statusFilter,
      categoryId: categoryId === 'all' ? undefined : categoryId,
      planId: planId === 'all' ? undefined : planId,
      minRating: minRating === 'all' ? undefined : minRating,
    };
    if (typeFilter === 'vendor' || typeFilter === 'agent') params.kind = typeFilter;
    if (typeFilter === 'customer') params.role = 'CUSTOMER';
    if (typeFilter === 'admin') params.role = 'ADMIN';
    if (typeFilter === 'superadmin') params.role = 'SUPERADMIN';
    return qs(params);
  }, [page, pageSize, search, statusFilter, categoryId, planId, minRating, typeFilter]);

  const usersQuery = useAsyncData<Paginated<AdminUserListItem>>(`${query}|${nonce}|${dataVersion}`, async (signal) => {
    return apiFetch<Paginated<AdminUserListItem>>(`/admin/users${query}`, { signal });
  });
  const users = usersQuery.data?.data ?? [];
  const total = usersQuery.data?.total ?? 0;
  const hasNext = Boolean(usersQuery.data?.hasNext);
  const status = usersQuery.isLoading ? 'loading' : usersQuery.error ? 'error' : 'ready';
  const error = usersQuery.error ?? '';

  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setCategoryId('all');
    setPlanId('all');
    setMinRating('all');
    setPage(1);
    setRowAction(null);
  }

  async function submitRowAction(user: AdminUserListItem) {
    if (!rowAction) return;
    setRowBusy(true);
    setRowError('');
    try {
      const needsReason = rowAction.action !== 'unsuspend';
      if (needsReason && rowReason.trim().length < 3) {
        setRowError('A reason of at least 3 characters is required (recorded in the audit log).');
        setRowBusy(false);
        return;
      }
      await apiFetch(`/admin/users/${encodeURIComponent(user.id)}/${rowAction.action}`, {
        method: 'POST',
        body: needsReason ? { reason: rowReason.trim() } : {},
      });
      toast(
        rowAction.action === 'suspend'
          ? `${user.name} suspended.`
          : rowAction.action === 'block'
            ? `${user.name} blocked.`
            : `${user.name} reactivated.`,
        rowAction.action === 'block' ? 'info' : 'success',
      );
      setRowAction(null);
      setRowReason('');
      bumpDataVersion();
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Action failed. Please retry.');
    } finally {
      setRowBusy(false);
    }
  }

  const showingFrom = users.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const showingTo = (page - 1) * pageSize + users.length;
  const filtersActive = searchInput || typeFilter !== 'all' || statusFilter !== 'all' || categoryId !== 'all' || planId !== 'all' || minRating !== 'all';

  function performerCard(title: string, subtitle: string, merchants: TopMerchant[]) {
    return (
      <div className="dashboard-card" style={{ marginBottom: 0, padding: 18 }}>
        <div className="card-header" style={{ marginBottom: 8 }}>
          <div className="card-title-group">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
        </div>
        {merchants.length === 0 ? (
          <EmptyState title="No data yet" message="Top performers will appear once merchants record activity." />
        ) : (
          merchants.map((m) => {
            const name = personName(m.merchant?.user);
            return (
              <button key={m.merchantId} type="button" className="performer-row" onClick={() => openUser(m.merchantId)} aria-label={`View ${name} profile`}>
                <Avatar url={m.merchant?.user?.profilePicture} name={name} />
                <span className="performer-main">
                  <span className="performer-name">{name}</span>
                  <span className="performer-meta">{m.merchant?.category?.name ?? 'Uncategorized'}</span>
                </span>
                <span className="price-tag">{formatKobo(m.grossKobo)}</span>
              </button>
            );
          })
        )}
      </div>
    );
  }

  return (
    <section className="view-container active" aria-label="Users">
      <div className="page-header">
        <div className="page-title-group">
          <h1>User Management</h1>
          <p>
            Monitor vendors, agents, and customers — {status === 'ready' ? `${formatCount(total)} matching users` : 'loading users…'}
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => downloadCsv(`/admin/users/export${query}`, 'users-export.csv').catch((err: unknown) => toast(err instanceof Error ? err.message : 'Export failed.', 'error'))}
            aria-label="Export filtered users as CSV"
          >
            <DownloadIcon size={15} /> Export CSV
          </button>
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          {filtersActive ? (
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>
              Reset Filters
            </button>
          ) : null}
        </div>
      </div>

      <div className="performers-grid">
        {performerCard('Top Vendors', 'Product sellers by transacted value', vendors)}
        {performerCard('Top Agents', 'Property agents by transacted value', agents)}
      </div>

      <div className="filter-bar" role="group" aria-label="User filters">
        <div className="search-input-wrapper">
          <span className="search-icon-inline" aria-hidden="true">
            <SearchIcon size={16} />
          </span>
          <label className="sr-only" htmlFor="user-search-input">Search users</label>
          <input
            type="text"
            id="user-search-input"
            className="search-input"
            placeholder="Search by name, email, phone, or ID…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            autoComplete="off"
          />
        </div>

        <div>
          <label className="sr-only" htmlFor="user-filter-type">User type</label>
          <select id="user-filter-type" className="select-custom" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
            <option value="all">All Types</option>
            <option value="vendor">Vendors</option>
            <option value="agent">Agents</option>
            <option value="customer">Customers</option>
            <option value="admin">Admins</option>
            <option value="superadmin">Superadmins</option>
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="user-filter-sub">Subscription plan</label>
          <select id="user-filter-sub" className="select-custom" value={planId} onChange={(e) => { setPlanId(e.target.value); setPage(1); }}>
            <option value="all">All Plans</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="user-filter-cat">Category</label>
          <select id="user-filter-cat" className="select-custom" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="user-filter-status">Account status</label>
          <select id="user-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="user-filter-rating">Minimum rating</label>
          <select id="user-filter-rating" className="select-custom" value={minRating} onChange={(e) => { setMinRating(e.target.value); setPage(1); }}>
            <option value="all">Any Rating</option>
            <option value="3">3★ &amp; up</option>
            <option value="4">4★ &amp; up</option>
            <option value="4.5">4.5★ &amp; up</option>
          </select>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>Platform Users ({status === 'ready' ? formatCount(total) : '…'})</h2>
            <p>Select a user to inspect listings, transactions, ratings and subscription history.</p>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Per page
            <select
              className="select-custom"
              style={{ minWidth: 80 }}
              value={pageSize}
              aria-label="Users per page"
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>

        {status === 'loading' ? (
          <SkeletonRows count={6} />
        ) : status === 'error' ? (
          <ErrorState message={error} onRetry={() => setNonce((v) => v + 1)} />
        ) : users.length === 0 ? (
          <EmptyState
            title="No Users Found"
            message="No users match your current filters."
            actionLabel={filtersActive ? 'Clear Filters' : undefined}
            onAction={filtersActive ? resetFilters : undefined}
          />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Platform users</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">User</th>
                    <th scope="col">Role</th>
                    <th scope="col">Category</th>
                    <th scope="col">Subscription</th>
                    <th scope="col">Rating</th>
                    <th scope="col">Listings</th>
                    <th scope="col">Transactions</th>
                    <th scope="col">Status</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => {
                    const expanded = rowAction?.userId === user.id;
                    return (
                      <Fragment key={user.id}>
                        <tr>
                          <td className="sticky-col">
                            <button
                              type="button"
                              className="entity-cell"
                              style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }}
                              onClick={() => openUser(user.id)}
                              aria-label={`View profile of ${user.name}`}
                            >
                              <Avatar url={user.profilePicture} name={user.name} />
                              <span className="entity-details">
                                <span className="entity-name">{user.name}</span>
                                <span className="entity-meta">{user.email}</span>
                                {user.phoneNumber ? <span className="entity-meta">{user.phoneNumber}</span> : null}
                              </span>
                            </button>
                          </td>
                          <td>
                            <span className={`type-badge type-${user.role.toLowerCase()}`}>{user.role}</span>
                          </td>
                          <td>{user.category?.name ?? '—'}</td>
                          <td>
                            {user.subscription ? (
                              <button
                                type="button"
                                className="sub-badge sub-badge-gold"
                                style={{ fontFamily: 'inherit', cursor: 'pointer', border: '1px solid var(--sub-gold-border)' }}
                                onClick={() => openUser(user.id)}
                                aria-label={`Change subscription for ${user.name}, currently ${user.subscription.planName}`}
                              >
                                {user.subscription.planName}
                              </button>
                            ) : (
                              <span className="sub-badge sub-badge-none">None</span>
                            )}
                          </td>
                          <td>
                            {user.rating != null ? (
                              <span className="rating-stars" role="img" aria-label={`Rated ${user.rating} out of 5 from ${user.ratingCount} reviews`}>
                                ★ {Number(user.rating).toFixed(1)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>{formatCount(user.activeListingsCount)} active</td>
                          <td>
                            <span className="price-tag">{formatKobo(user.totalTxValue)}</span>
                            <div className="entity-meta">{formatCount(user.transactionsCount)} tx</div>
                          </td>
                          <td>
                            <span className={`status-badge status-${user.accountStatus}`}>{user.accountStatus}</span>
                          </td>
                          <td className="nowrap-cell">{formatDate(user.createdAt)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => openUser(user.id)} aria-label={`View profile of ${user.name}`}>
                                Profile
                              </button>
                              {user.accountStatus === 'active' ? (
                                <>
                                  <button type="button" className="btn btn-warning btn-sm" aria-expanded={expanded && rowAction?.action === 'suspend'} onClick={() => { setRowAction(expanded && rowAction?.action === 'suspend' ? null : { userId: user.id, action: 'suspend' }); setRowError(''); }}>
                                    Suspend
                                  </button>
                                  <button type="button" className="btn btn-danger btn-sm" aria-expanded={expanded && rowAction?.action === 'block'} onClick={() => { setRowAction(expanded && rowAction?.action === 'block' ? null : { userId: user.id, action: 'block' }); setRowError(''); }}>
                                    Block
                                  </button>
                                </>
                              ) : user.accountStatus === 'suspended' ? (
                                <>
                                  <button type="button" className="btn btn-success btn-sm" aria-expanded={expanded && rowAction?.action === 'unsuspend'} onClick={() => { setRowAction(expanded && rowAction?.action === 'unsuspend' ? null : { userId: user.id, action: 'unsuspend' }); setRowError(''); }}>
                                    Unsuspend
                                  </button>
                                  <button type="button" className="btn btn-danger btn-sm" aria-expanded={expanded && rowAction?.action === 'block'} onClick={() => { setRowAction(expanded && rowAction?.action === 'block' ? null : { userId: user.id, action: 'block' }); setRowError(''); }}>
                                    Block
                                  </button>
                                </>
                              ) : (
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Blocked — restore from profile</span>
                              )}
                            </div>
                          </td>
                        </tr>
                        {expanded && rowAction ? (
                          <tr key={`${user.id}-action`}>
                            <td colSpan={10} style={{ background: 'var(--bg-surface)' }}>
                              <div className="inline-action" role="group" aria-label={`${rowAction.action} ${user.name}`}>
                                {rowAction.action === 'unsuspend' ? (
                                  <span style={{ alignSelf: 'center', fontSize: '0.82rem' }}>Reactivate {user.name}?</span>
                                ) : (
                                  <input
                                    type="text"
                                    className="field-input"
                                    value={rowReason}
                                    onChange={(e) => setRowReason(e.target.value)}
                                    placeholder={`Reason for ${rowAction.action} (min. 3 characters, audited)`}
                                    aria-label={`Reason to ${rowAction.action} ${user.name}`}
                                    data-autofocus
                                  />
                                )}
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitRowAction(user)} disabled={rowBusy}>
                                  {rowBusy ? 'Working…' : `Confirm ${rowAction.action}`}
                                </button>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRowAction(null)} disabled={rowBusy}>Cancel</button>
                              </div>
                              {rowError ? <div className="alert-error" role="alert" style={{ marginTop: 8 }}>{rowError}</div> : null}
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
              <span aria-live="polite">
                Showing {formatCount(showingFrom)}–{formatCount(showingTo)} of {formatCount(total)} users
              </span>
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

export default function UsersPage() {
  return (
    <Suspense
      fallback={
        <section className="view-container active" aria-label="Users">
          <SkeletonRows count={6} />
        </section>
      }
    >
      <UsersPageInner />
    </Suspense>
  );
}
