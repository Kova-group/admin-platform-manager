'use client';

import { Fragment, Suspense, useEffect, useMemo, useState } from 'react';
import { useDialogLifecycle } from '@/lib/useDialog';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch, decodeJwtPayload, downloadCsv, getToken, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { Avatar } from '@/components/Avatar';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, RefreshIcon, SearchIcon } from '@/components/Icons';
import { formatCount, formatDate, formatKobo, personName } from '@/lib/format';
import type { AdminUserListItem, Category, Plan, TopMerchant } from '@/lib/types';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

type RowAction = 'suspend' | 'block' | 'unsuspend';

function CreateUserModal({ open, onClose, isSuperActor }: { open: boolean; onClose: () => void; isSuperActor: boolean }) {
  const { toast, bumpDataVersion } = useUi();
  const dialogRef = useDialogLifecycle(open, onClose);
  const [email, setEmail] = useState('');
  const [firstname, setFirstname] = useState('');
  const [lastname, setLastname] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [role, setRole] = useState('CUSTOMER');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (!email.trim() || !firstname.trim()) throw new Error('Email and first name are required.');
      if (password.length < 12) throw new Error('Password must be at least 12 characters.');
      await apiFetch('/admin/users', {
        method: 'POST',
        body: {
          email: email.trim().toLowerCase(),
          firstname: firstname.trim(),
          ...(lastname.trim() ? { lastname: lastname.trim() } : {}),
          ...(phoneNumber.trim() ? { phoneNumber: phoneNumber.trim() } : {}),
          role,
          password,
        },
      });
      toast(`User ${email.trim()} created.`, 'success');
      bumpDataVersion();
      onClose();
      setEmail('');
      setFirstname('');
      setLastname('');
      setPhoneNumber('');
      setPassword('');
      setRole('CUSTOMER');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the user.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-overlay active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Create user" tabIndex={-1} style={{ maxWidth: 500 }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 6 }}>Create user</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 16 }}>
          Admin-only. The new user signs in with the password you set — share it securely.
        </p>
        <form className="field-stack" onSubmit={submit} noValidate>
          {error ? <div className="alert-error" role="alert">{error}</div> : null}
          <div>
            <label className="field-label" htmlFor="cu-email">Email</label>
            <input id="cu-email" type="email" className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required data-autofocus />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="field-label" htmlFor="cu-firstname">First name</label>
              <input id="cu-firstname" type="text" className="field-input" value={firstname} onChange={(e) => setFirstname(e.target.value)} required />
            </div>
            <div>
              <label className="field-label" htmlFor="cu-lastname">Last name</label>
              <input id="cu-lastname" type="text" className="field-input" value={lastname} onChange={(e) => setLastname(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="cu-phone">Phone <span className="field-hint">(optional)</span></label>
            <input id="cu-phone" type="tel" className="field-input" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label className="field-label" htmlFor="cu-role">Role</label>
            <select id="cu-role" className="field-input" value={role} onChange={(e) => setRole(e.target.value)}>
              {isSuperActor ? <option value="SUPERADMIN">SUPERADMIN</option> : null}
              <option value="ADMIN">ADMIN</option>
              <option value="MODERATOR">MODERATOR</option>
              <option value="CUSTOMER">CUSTOMER</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="cu-password">Temporary password <span className="field-hint">(min. 12 characters)</span></label>
            <input id="cu-password" type="password" className="field-input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={12} />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create user'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UsersPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { openUser, toast, bumpDataVersion, dataVersion } = useUi();

  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') ?? '');
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [typeFilter, setTypeFilter] = useState(() => searchParams.get('type') ?? 'all'); // all | vendor | agent | customer | admin | superadmin
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? 'all'); // all | active | suspended | blocked
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? 'all');
  const [planId, setPlanId] = useState(searchParams.get('planId') ?? 'all');
  const [minRating, setMinRating] = useState(() => searchParams.get('rating') ?? 'all');
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p > 0 ? Math.floor(p) : 1;
  });

  // Keep filters shareable in the URL (replace, no history spam).
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (typeFilter !== 'all') params.set('type', typeFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (categoryId !== 'all') params.set('categoryId', categoryId);
    if (planId !== 'all') params.set('planId', planId);
    if (minRating !== 'all') params.set('rating', minRating);
    if (page > 1) params.set('page', String(page));
    const qsString = params.toString();
    router.replace(qsString ? `/users?${qsString}` : '/users', { scroll: false });
  }, [search, typeFilter, statusFilter, categoryId, planId, minRating, page, router]);
  const [pageSize, setPageSize] = useState(20);

  const [nonce, setNonce] = useState(0);

  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [vendors, setVendors] = useState<TopMerchant[]>([]);
  const [agents, setAgents] = useState<TopMerchant[]>([]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<'suspend' | 'unsuspend' | null>(null);
  const [bulkReason, setBulkReason] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const actorRole = useMemo(() => {
    const claims = decodeJwtPayload(getToken());
    return typeof claims?.role === 'string' ? claims.role : null;
  }, []);
  const isAdminActor = actorRole === 'ADMIN' || actorRole === 'SUPERADMIN';
  const isSuperActor = actorRole === 'SUPERADMIN';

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

  const pageUserIds = users.map((u) => u.id);
  const effectiveSelected = pageUserIds.filter((id) => selectedIds.has(id));
  const allPageSelected = pageUserIds.length > 0 && pageUserIds.every((id) => selectedIds.has(id));

  function toggleUser(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAllUsers(checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageUserIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function submitBulk() {
    if (!bulkAction || effectiveSelected.length === 0) return;
    setBulkBusy(true);
    setBulkError('');
    try {
      const needsReason = bulkAction === 'suspend';
      if (needsReason && bulkReason.trim().length < 3) {
        setBulkError('A reason of at least 3 characters is required (recorded in the audit log).');
        setBulkBusy(false);
        return;
      }
      await apiFetch(`/admin/users/bulk-${bulkAction}`, {
        method: 'POST',
        body: needsReason
          ? { userIds: effectiveSelected, reason: bulkReason.trim() }
          : { userIds: effectiveSelected },
      });
      toast(
        bulkAction === 'suspend'
          ? `${effectiveSelected.length} user${effectiveSelected.length === 1 ? '' : 's'} suspended.`
          : `${effectiveSelected.length} user${effectiveSelected.length === 1 ? '' : 's'} reactivated.`,
        'success',
      );
      setSelectedIds(new Set());
      setBulkAction(null);
      setBulkReason('');
      bumpDataVersion();
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk action failed.');
    } finally {
      setBulkBusy(false);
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
          {isAdminActor ? (
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              Create user
            </button>
          ) : null}
          {isAdminActor ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => downloadCsv(`/admin/users/export${query}`, 'users-export.csv').catch((err: unknown) => toast(err instanceof Error ? err.message : 'Export failed.', 'error'))}
              aria-label="Export filtered users as CSV"
            >
              <DownloadIcon size={15} /> Export CSV
            </button>
          ) : null}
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
            {effectiveSelected.length > 0 ? (
              <div className="inline-action" role="group" aria-label="Bulk user actions" style={{ marginBottom: 14 }}>
                <strong style={{ alignSelf: 'center', fontSize: '0.84rem' }}>{effectiveSelected.length} selected</strong>
                <button type="button" className="btn btn-warning btn-sm" aria-expanded={bulkAction === 'suspend'} onClick={() => { setBulkAction(bulkAction === 'suspend' ? null : 'suspend'); setBulkError(''); }}>Bulk suspend</button>
                <button type="button" className="btn btn-success btn-sm" aria-expanded={bulkAction === 'unsuspend'} onClick={() => { setBulkAction(bulkAction === 'unsuspend' ? null : 'unsuspend'); setBulkError(''); }}>Bulk unsuspend</button>
                {bulkAction ? (
                  <>
                    {bulkAction === 'suspend' ? (
                      <input type="text" className="field-input" value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} placeholder="Reason (min. 3 characters, audited)" aria-label="Bulk suspend reason" data-autofocus />
                    ) : (
                      <span style={{ alignSelf: 'center', fontSize: '0.82rem' }}>Reactivate selected users?</span>
                    )}
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitBulk()} disabled={bulkBusy}>
                      {bulkBusy ? 'Working…' : bulkAction === 'suspend' ? 'Confirm suspend' : 'Confirm unsuspend'}
                    </button>
                  </>
                ) : null}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setSelectedIds(new Set()); setBulkAction(null); }} disabled={bulkBusy}>Clear</button>
              </div>
            ) : null}
            {bulkError ? <div className="alert-error" role="alert" style={{ marginBottom: 14 }}>{bulkError}</div> : null}
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Platform users</caption>
                <thead>
                  <tr>
                    <th scope="col">
                      <input type="checkbox" checked={allPageSelected} onChange={(e) => toggleAllUsers(e.target.checked)} aria-label="Select all users on this page" style={{ width: 18, height: 18 }} />
                    </th>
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
                          <td>
                            <input
                              type="checkbox"
                              checked={selectedIds.has(user.id)}
                              onChange={(e) => toggleUser(user.id, e.target.checked)}
                              aria-label={`Select ${user.name}`}
                              style={{ width: 18, height: 18 }}
                            />
                          </td>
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
                            <td colSpan={11} style={{ background: 'var(--bg-surface)' }}>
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

      <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} isSuperActor={isSuperActor} />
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
