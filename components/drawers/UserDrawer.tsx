'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiFetch, decodeJwtPayload, getToken, qs, type Paginated, type ApiEnvelope } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { Avatar } from '@/components/Avatar';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { XIcon } from '@/components/Icons';
import { formatDate, formatDateTime, formatKobo, formatCount, personName } from '@/lib/format';
import type {
  AdminUserDetail,
  Plan,
  SubscriptionHistoryEntry,
  UserListing,
  UserReport,
  UserReview,
  UserTransaction,
} from '@/lib/types';

type TabKey = 'listings' | 'transactions' | 'ratings' | 'reports' | 'history';
type ModAction = 'suspend' | 'block' | 'unsuspend' | 'restore';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'listings', label: 'Listings' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'ratings', label: 'Ratings' },
  { key: 'reports', label: 'Reports' },
  { key: 'history', label: 'Sub History' },
];

interface UserDrawerProps {
  userId: string | null;
  onClose: () => void;
}

export function UserDrawer({ userId, onClose }: UserDrawerProps) {
  const { toast, bumpDataVersion, openTransaction, openReport } = useUi();
  const open = userId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);

  const [tab, setTab] = useState<TabKey>('listings');

  const detailQuery = useAsyncData<AdminUserDetail>(userId ? `user:${userId}` : 'off', async (signal) => {
    if (!userId) return null as unknown as AdminUserDetail;
    const payload = await apiFetch<ApiEnvelope<AdminUserDetail>>(`/admin/users/${encodeURIComponent(userId)}`, { signal });
    return payload.data;
  });
  const detail = detailQuery.data;
  const detailLoading = detailQuery.isLoading && userId !== null;
  const detailError = detailQuery.error ?? '';

  const tabQuery = useAsyncData<unknown[]>(userId ? `user:${userId}:tab:${tab}` : 'off', async (signal) => {
    if (!userId) return [];
    const path =
      tab === 'history'
        ? `/admin/users/${encodeURIComponent(userId)}/subscription-history${qs({ page: 1, limit: 20 })}`
        : `/admin/users/${encodeURIComponent(userId)}/${tab === 'ratings' ? 'reviews' : tab}${qs({ page: 1, limit: 20 })}`;
    const payload = await apiFetch<Paginated<unknown>>(path, { signal });
    return payload.data ?? [];
  });
  const tabItems = tabQuery.data ?? [];

  const [modAction, setModAction] = useState<ModAction | null>(null);
  const [modReason, setModReason] = useState('');
  const [modBusy, setModBusy] = useState(false);
  const [modError, setModError] = useState('');

  const [subFormOpen, setSubFormOpen] = useState(false);
  const [subAction, setSubAction] = useState<'extend' | 'revoke' | null>(null);
  const [extendDate, setExtendDate] = useState('');
  const [subActionReason, setSubActionReason] = useState('');
  const [subActionBusy, setSubActionBusy] = useState(false);
  const [subActionError, setSubActionError] = useState('');

  const [profileOpen, setProfileOpen] = useState(false);
  const [pfFirstname, setPfFirstname] = useState('');
  const [pfLastname, setPfLastname] = useState('');
  const [pfPhone, setPfPhone] = useState('');
  const [pfUsername, setPfUsername] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [roleOpen, setRoleOpen] = useState(false);
  const [newRole, setNewRole] = useState('CUSTOMER');
  const [twofaOpen, setTwofaOpen] = useState(false);
  const [twofaReason, setTwofaReason] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');

  const actorRole = useMemo(() => {
    const claims = decodeJwtPayload(getToken());
    return typeof claims?.role === 'string' ? claims.role : null;
  }, []);
  const isSuperActor = actorRole === 'SUPERADMIN';
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [planId, setPlanId] = useState('');
  const [subReason, setSubReason] = useState('');
  const [subBusy, setSubBusy] = useState(false);
  const [subError, setSubError] = useState('');

  const fetchDetail = () => detailQuery.reload();

  useEffect(() => {
    if (!subFormOpen || plans !== null) return;
    let cancelled = false;
    apiFetch<ApiEnvelope<Plan[]>>('/admin/plans')
      .then((payload) => {
        if (cancelled) return;
        setPlans(payload.data ?? []);
        setPlanId((prev) => prev || payload.data?.[0]?.id || '');
      })
      .catch((err: unknown) => {
        if (!cancelled) setSubError(err instanceof Error ? err.message : 'Could not load subscription plans.');
      });
    return () => {
      cancelled = true;
    };
  }, [subFormOpen, plans]);

  async function submitModeration() {
    if (!userId || !modAction) return;
    setModBusy(true);
    setModError('');
    try {
      const needsReason = modAction === 'suspend' || modAction === 'block';
      if (needsReason && modReason.trim().length < 3) {
        setModError('A reason of at least 3 characters is required (recorded in the audit log).');
        setModBusy(false);
        return;
      }
      await apiFetch(`/admin/users/${encodeURIComponent(userId)}/${modAction}`, {
        method: 'POST',
        body: needsReason ? { reason: modReason.trim() } : {},
      });
      const labels: Record<ModAction, string> = {
        suspend: 'User suspended.',
        block: 'User blocked.',
        unsuspend: 'User reactivated.',
        restore: 'User restored.',
      };
      toast(labels[modAction], modAction === 'block' ? 'info' : 'success');
      setModAction(null);
      setModReason('');
      fetchDetail();
      bumpDataVersion();
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Action failed. Please retry.');
    } finally {
      setModBusy(false);
    }
  }

  async function submitSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSubBusy(true);
    setSubError('');
    try {
      if (!planId) throw new Error('Select a subscription plan.');
      if (subReason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      await apiFetch('/admin/subscriptions/assign', {
        method: 'POST',
        body: { merchantId: userId, planId, reason: subReason.trim() },
      });
      toast('Subscription updated.', 'success');
      setSubFormOpen(false);
      setSubReason('');
      void fetchDetail();
      bumpDataVersion();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Could not update the subscription.');
    } finally {
      setSubBusy(false);
    }
  }

  async function submitSubAction() {
    if (!detail?.subscription || !subAction) return;
    setSubActionBusy(true);
    setSubActionError('');
    try {
      if (subActionReason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      if (subAction === 'extend') {
        if (!extendDate || new Date(extendDate) <= new Date()) throw new Error('Select a future end date.');
        await apiFetch(`/admin/subscriptions/${encodeURIComponent(detail.subscription.id)}/extend`, {
          method: 'POST',
          body: { endDate: new Date(extendDate).toISOString(), reason: subActionReason.trim() },
        });
        toast('Subscription extended.', 'success');
      } else {
        await apiFetch(`/admin/subscriptions/${encodeURIComponent(detail.subscription.id)}/revoke`, {
          method: 'POST',
          body: { reason: subActionReason.trim() },
        });
        toast('Subscription revoked.', 'info');
      }
      setSubAction(null);
      setSubActionReason('');
      setExtendDate('');
      fetchDetail();
      bumpDataVersion();
    } catch (err) {
      setSubActionError(err instanceof Error ? err.message : 'Subscription action failed.');
    } finally {
      setSubActionBusy(false);
    }
  }

  async function submitProfile() {
    if (!userId) return;
    setProfileBusy(true);
    setProfileError('');
    try {
      const body: Record<string, unknown> = {};
      if (pfFirstname.trim()) body.firstname = pfFirstname.trim();
      if (pfLastname.trim()) body.lastname = pfLastname.trim();
      if (pfPhone.trim()) body.phoneNumber = pfPhone.trim();
      if (pfUsername.trim()) body.username = pfUsername.trim();
      if (Object.keys(body).length === 0) throw new Error('Enter at least one field to update.');
      await apiFetch(`/admin/users/${encodeURIComponent(userId)}`, { method: 'PATCH', body });
      toast('Profile updated.', 'success');
      setProfileOpen(false);
      fetchDetail();
      bumpDataVersion();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update the profile.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function submitRoleChange() {
    if (!userId) return;
    setAccountBusy(true);
    setAccountError('');
    try {
      await apiFetch(`/admin/users/${encodeURIComponent(userId)}/role`, { method: 'POST', body: { role: newRole } });
      toast(`Role changed to ${newRole}.`, 'success');
      setRoleOpen(false);
      fetchDetail();
      bumpDataVersion();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Role change failed.');
    } finally {
      setAccountBusy(false);
    }
  }

  async function submitTwofaReset() {
    if (!userId) return;
    setAccountBusy(true);
    setAccountError('');
    try {
      if (twofaReason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      await apiFetch(`/admin/users/${encodeURIComponent(userId)}/2fa/reset`, {
        method: 'POST',
        body: { reason: twofaReason.trim() },
      });
      toast('Two-factor authentication reset.', 'success');
      setTwofaOpen(false);
      setTwofaReason('');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : '2FA reset failed.');
    } finally {
      setAccountBusy(false);
    }
  }

  if (!open) return null;

  const successTx = detail?.stats.transactions?.[0];
  const modNeedsReason = modAction === 'suspend' || modAction === 'block';

  return (
    <div className="drawer-container active" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer-content" ref={dialogRef} role="dialog" aria-modal="true" aria-label="User profile" tabIndex={-1}>
        <div className="drawer-header user-drawer-header">
          <div className="user-drawer-header-main">
            <Avatar url={detail?.profilePicture} name={detail?.name ?? 'User'} className="entity-avatar user-drawer-avatar-img" />
            <div className="user-drawer-header-info">
              <div className="user-drawer-title-row">
                <h2 id="user-drawer-name" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {detailLoading ? 'Loading…' : detail?.name ?? 'User'}
                </h2>
                {detail ? (
                  <div className="user-drawer-badges">
                    <span className="type-badge">{detail.role}</span>
                    <span className={`status-badge status-${detail.accountStatus}`}>{detail.accountStatus}</span>
                  </div>
                ) : null}
              </div>
              {detail ? (
                <div className="user-drawer-contact-row">
                  <span>{detail.email}</span>
                  {detail.phoneNumber ? (
                    <>
                      <span className="contact-sep" aria-hidden="true">•</span>
                      <span>{detail.phoneNumber}</span>
                    </>
                  ) : null}
                  <span className="contact-sep" aria-hidden="true">•</span>
                  <span>Joined {formatDate(detail.createdAt)}</span>
                </div>
              ) : null}
            </div>
          </div>
          <button type="button" className="btn btn-icon btn-outline btn-close-drawer" onClick={onClose} aria-label="Close user profile">
            <XIcon size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {detailLoading ? (
            <SkeletonRows count={6} />
          ) : detailError ? (
            <ErrorState message={detailError} onRetry={() => fetchDetail()} />
          ) : detail ? (
            <>
              <div className="info-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div className="kicker-label">Assigned Subscription Plan</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {detail.subscription ? (
                      <>
                        <span className="sub-badge sub-badge-gold">{detail.subscription.planName}</span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {detail.subscription.endDate ? `Renews/ends ${formatDate(detail.subscription.endDate)}` : 'No end date'}
                        </span>
                      </>
                    ) : (
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No active subscription</span>
                    )}
                  </div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSubFormOpen((v) => !v); setSubError(''); }} aria-expanded={subFormOpen}>
                  Change Subscription
                </button>
              </div>

              {subFormOpen ? (
                <form className="info-card field-stack" onSubmit={submitSubscription} noValidate>
                  {subError ? <div className="alert-error" role="alert">{subError}</div> : null}
                  <div>
                    <label className="field-label" htmlFor="sub-plan-select">Select new subscription plan</label>
                    {plans === null && !subError ? (
                      <div className="skeleton" style={{ height: 40 }} aria-hidden="true" />
                    ) : (
                      <select id="sub-plan-select" className="field-input" value={planId} onChange={(e) => setPlanId(e.target.value)} required>
                        {(plans ?? []).length === 0 ? <option value="">No active plans available</option> : null}
                        {(plans ?? []).map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="field-label" htmlFor="sub-change-reason">Reason for change <span className="field-hint">(required, recorded in the audit log)</span></label>
                    <input
                      id="sub-change-reason"
                      type="text"
                      className="field-input"
                      value={subReason}
                      onChange={(e) => setSubReason(e.target.value)}
                      placeholder="e.g. Upgraded following yearly vendor agreement"
                      required
                      minLength={3}
                    />
                  </div>
                  <div className="form-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSubFormOpen(false)}>Cancel</button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={subBusy || !planId}>
                      {subBusy ? 'Saving…' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : null}

              {detail.subscription ? (
                <div className="info-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div className="kicker-label">Subscription Lifecycle</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {detail.subscription.planName} · {detail.subscription.status}
                        {detail.subscription.endDate ? ` · ends ${formatDate(detail.subscription.endDate)}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-outline btn-sm" aria-expanded={subAction === 'extend'} onClick={() => { setSubAction(subAction === 'extend' ? null : 'extend'); setSubActionError(''); }}>Extend</button>
                      <button type="button" className="btn btn-danger btn-sm" aria-expanded={subAction === 'revoke'} onClick={() => { setSubAction(subAction === 'revoke' ? null : 'revoke'); setSubActionError(''); }}>Revoke</button>
                    </div>
                  </div>
                  {subAction ? (
                    <div className="inline-action" role="group" aria-label={`${subAction} subscription`}>
                      {subAction === 'extend' ? (
                        <input type="date" className="field-input" style={{ flex: '0 1 180px' }} value={extendDate} onChange={(e) => setExtendDate(e.target.value)} aria-label="New end date" data-autofocus />
                      ) : null}
                      <input
                        type="text"
                        className="field-input"
                        value={subActionReason}
                        onChange={(e) => setSubActionReason(e.target.value)}
                        placeholder="Reason (min. 3 characters, audited)"
                        aria-label="Subscription action reason"
                        data-autofocus={subAction === 'revoke'}
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitSubAction()} disabled={subActionBusy}>
                        {subActionBusy ? 'Working…' : subAction === 'extend' ? 'Confirm extend' : 'Confirm revoke'}
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSubAction(null)} disabled={subActionBusy}>Cancel</button>
                    </div>
                  ) : null}
                  {subActionError ? <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{subActionError}</div> : null}
                </div>
              ) : null}

              <div className="info-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div className="kicker-label">Account Moderation</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Status: <strong style={{ color: 'var(--text-main)' }}>{detail.accountStatus}</strong>
                      {detail.suspensionReason ? <> · {detail.suspensionReason}</> : null}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {detail.accountStatus === 'active' ? (
                      <>
                        <button type="button" className="btn btn-warning btn-sm" onClick={() => { setModAction('suspend'); setModError(''); }}>Suspend</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => { setModAction('block'); setModError(''); }}>Block</button>
                      </>
                    ) : detail.accountStatus === 'suspended' ? (
                      <>
                        <button type="button" className="btn btn-success btn-sm" onClick={() => { setModAction('unsuspend'); setModError(''); }}>Unsuspend</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => { setModAction('block'); setModError(''); }}>Block</button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-success btn-sm" onClick={() => { setModAction('restore'); setModError(''); }}>Restore</button>
                    )}
                  </div>
                </div>
                {modAction ? (
                  <div className="inline-action" role="group" aria-label={`Confirm ${modAction}`}>
                    {modNeedsReason ? (
                      <input
                        type="text"
                        className="field-input"
                        value={modReason}
                        onChange={(e) => setModReason(e.target.value)}
                        placeholder={`Reason for ${modAction} (min. 3 characters, audited)`}
                        aria-label={`Reason for ${modAction}`}
                        data-autofocus
                      />
                    ) : (
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                        Confirm {modAction === 'unsuspend' ? 'reactivating' : 'restoring'} this account?
                      </span>
                    )}
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitModeration()} disabled={modBusy}>
                      {modBusy ? 'Working…' : `Confirm ${modAction}`}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModAction(null)} disabled={modBusy}>Cancel</button>
                  </div>
                ) : null}
                {modError ? <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{modError}</div> : null}
              </div>

              <div className="info-card">
                <div className="kicker-label">Account Settings</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    aria-expanded={profileOpen}
                    onClick={() => {
                      setProfileOpen((v) => !v);
                      setPfFirstname(detail.firstname ?? '');
                      setPfLastname(detail.lastname ?? '');
                      setPfPhone(detail.phoneNumber ?? '');
                      setPfUsername(detail.username ?? '');
                      setProfileError('');
                    }}
                  >
                    Edit profile
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" aria-expanded={roleOpen} onClick={() => { setRoleOpen((v) => !v); setAccountError(''); }}>
                    Change role
                  </button>
                  <button type="button" className="btn btn-warning btn-sm" aria-expanded={twofaOpen} onClick={() => { setTwofaOpen((v) => !v); setAccountError(''); }}>
                    Reset 2FA
                  </button>
                </div>
                {profileOpen ? (
                  <div className="field-stack" role="group" aria-label="Edit profile">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <label className="field-label" htmlFor="pf-firstname">First name</label>
                        <input id="pf-firstname" type="text" className="field-input" value={pfFirstname} onChange={(e) => setPfFirstname(e.target.value)} />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="pf-lastname">Last name</label>
                        <input id="pf-lastname" type="text" className="field-input" value={pfLastname} onChange={(e) => setPfLastname(e.target.value)} />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="pf-phone">Phone</label>
                        <input id="pf-phone" type="text" className="field-input" value={pfPhone} onChange={(e) => setPfPhone(e.target.value)} />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="pf-username">Username <span className="field-hint">(admins only)</span></label>
                        <input id="pf-username" type="text" className="field-input" value={pfUsername} onChange={(e) => setPfUsername(e.target.value)} />
                      </div>
                    </div>
                    {profileError ? <div className="alert-error" role="alert">{profileError}</div> : null}
                    <div className="form-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProfileOpen(false)}>Cancel</button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitProfile()} disabled={profileBusy}>{profileBusy ? 'Saving…' : 'Save profile'}</button>
                    </div>
                  </div>
                ) : null}
                {roleOpen ? (
                  <div className="inline-action" role="group" aria-label="Change role">
                    <label className="sr-only" htmlFor="role-change-select">New role</label>
                    <select id="role-change-select" className="select-custom" style={{ flex: '0 1 200px' }} value={newRole} onChange={(e) => setNewRole(e.target.value)} data-autofocus>
                      {isSuperActor ? <option value="SUPERADMIN">SUPERADMIN</option> : null}
                      <option value="ADMIN">ADMIN</option>
                      <option value="MODERATOR">MODERATOR</option>
                      <option value="CUSTOMER">CUSTOMER</option>
                    </select>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitRoleChange()} disabled={accountBusy}>
                      {accountBusy ? 'Working…' : 'Confirm role change'}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRoleOpen(false)} disabled={accountBusy}>Cancel</button>
                  </div>
                ) : null}
                {twofaOpen ? (
                  <div className="inline-action" role="group" aria-label="Reset two-factor authentication">
                    <input
                      type="text"
                      className="field-input"
                      value={twofaReason}
                      onChange={(e) => setTwofaReason(e.target.value)}
                      placeholder="Reason (min. 3 characters, audited)"
                      aria-label="2FA reset reason"
                      data-autofocus
                    />
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => void submitTwofaReset()} disabled={accountBusy}>
                      {accountBusy ? 'Working…' : 'Confirm 2FA reset'}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTwofaOpen(false)} disabled={accountBusy}>Cancel</button>
                  </div>
                ) : null}
                {accountError ? <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{accountError}</div> : null}
              </div>

              <div className="user-drawer-stats-grid">
                <div className="user-drawer-stat-box">
                  <div className="kicker-label">Listings</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>{formatCount(detail.stats.activeListings)} active</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{formatCount(detail.stats.totalListings)} total</div>
                </div>
                <div className="user-drawer-stat-box">
                  <div className="kicker-label">Completed Tx</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--kova-emerald-dark)' }}>{formatCount(successTx?.count ?? 0)}</div>
                </div>
                <div className="user-drawer-stat-box">
                  <div className="kicker-label">Total Transacted</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--metric-volume)' }}>{formatKobo(successTx?.totalAmount)}</div>
                </div>
                <div className="user-drawer-stat-box">
                  <div className="kicker-label">Rating</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--status-pending)' }}>
                    {detail.merchant?.ratingAvg != null ? `${Number(detail.merchant.ratingAvg).toFixed(1)} ★` : '—'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{formatCount(detail.merchant?.ratingCount ?? 0)} reviews</div>
                </div>
                <div className="user-drawer-stat-box">
                  <div className="kicker-label">Reports Against</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>{formatCount(detail.merchant?.reportsCount ?? 0)}</div>
                </div>
              </div>

              <div className="drawer-tabs" role="tablist" aria-label="User profile sections">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    id={`user-tab-${t.key}`}
                    aria-selected={tab === t.key}
                    aria-controls="user-tab-panel"
                    className={`drawer-tab${tab === t.key ? ' active' : ''}`}
                    onClick={() => setTab(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div id="user-tab-panel" role="tabpanel" aria-labelledby={`user-tab-${tab}`}>
                {tabQuery.isLoading ? (
                  <SkeletonRows count={4} />
                ) : tabQuery.error ? (
                  <ErrorState message={tabQuery.error} onRetry={() => tabQuery.reload()} />
                ) : tab === 'listings' ? (
                  (tabItems as UserListing[]).length === 0 ? (
                    <EmptyState title="No listings yet" message="This user has not published any listings." />
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {(tabItems as UserListing[]).map((item) => {
                        const name = item.product?.productName ?? item.property?.listingName ?? 'Listing';
                        return (
                          <div className="user-listing-card" key={item.id}>
                            <div className="user-listing-main">
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)', overflowWrap: 'anywhere' }}>{name}</div>
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                  {item.category?.name ?? 'Uncategorized'}
                                  {item.createdAt ? ` · ${formatDate(item.createdAt)}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="user-listing-price">
                              <span className={`status-badge status-${String(item.moderationStatus ?? item.status ?? '').toLowerCase()}`}>
                                {item.moderationStatus ?? item.status ?? '—'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : tab === 'transactions' ? (
                  (tabItems as UserTransaction[]).length === 0 ? (
                    <EmptyState title="No transactions yet" message="No transactions involve this user." />
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {(tabItems as UserTransaction[]).map((tx) => (
                        <div className="user-listing-card" key={tx.id}>
                          <div className="user-listing-main">
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)' }}>{formatKobo(tx.amount)}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                {tx.post?.product?.productName ?? tx.post?.property?.listingName ?? 'Transaction'} · {formatDateTime(tx.createdAt)}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className={`status-badge status-${String(tx.status ?? '').toLowerCase()}`}>{tx.status ?? '—'}</span>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openTransaction(tx.id)}>Details</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : tab === 'ratings' ? (
                  (tabItems as UserReview[]).length === 0 ? (
                    <EmptyState title="No ratings yet" message="This user has not received any ratings." />
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {(tabItems as UserReview[]).map((r) => (
                        <div className="history-entry" key={r.id}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.86rem' }}>{personName(r.reviewer)}</strong>
                            <span className="rating-stars" role="img" aria-label={`Rated ${r.rating} out of 5`}>★ {Number(r.rating).toFixed(1)}</span>
                          </div>
                          {r.comment ? <p style={{ fontSize: '0.84rem', marginTop: 6, color: 'var(--text-main)' }}>{r.comment}</p> : null}
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 6 }}>
                            {r.moderationStatus ?? ''} · {formatDate(r.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : tab === 'reports' ? (
                  (tabItems as UserReport[]).length === 0 ? (
                    <EmptyState title="No reports" message="No reports have been filed against this user." />
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {(tabItems as UserReport[]).map((r) => (
                        <div className="user-listing-card" key={r.id}>
                          <div className="user-listing-main">
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-main)', overflowWrap: 'anywhere' }}>{r.reason}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                {(r.tag ?? []).join(', ')} · {formatDate(r.createdAt)}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className={`status-badge status-${String(r.status).toLowerCase()}`}>{r.status}</span>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openReport(r.id)}>Open Report</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (tabItems as SubscriptionHistoryEntry[]).length === 0 ? (
                  <EmptyState title="No subscription history" message="No subscription changes are recorded for this user." />
                ) : (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {(tabItems as SubscriptionHistoryEntry[]).map((h) => (
                      <div className="history-entry" key={h.id}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                          {h.previousSubscription ?? 'No plan'} → {h.newSubscription ?? 'No plan'}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          {h.adminName ?? 'System'} · {formatDateTime(h.dateChanged)}
                          {h.reason ? <> · Reason: {h.reason}</> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
