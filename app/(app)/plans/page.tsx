'use client';

import { Fragment, useState } from 'react';
import { apiFetch, type ApiEnvelope } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { RefreshIcon } from '@/components/Icons';
import { formatCount } from '@/lib/format';
import type { Plan } from '@/lib/types';

function formatPrice(price: string | undefined): string {
  if (!price) return '—';
  const n = Number(price);
  if (!Number.isFinite(n)) return `₦${price}`;
  return `₦${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export default function PlansPage() {
  const { toast, bumpDataVersion } = useUi();
  const [nonce, setNonce] = useState(0);
  const [includeInactive, setIncludeInactive] = useState(true);

  const plansQuery = useAsyncData<Plan[]>(`plans|${nonce}|${includeInactive}`, async (signal) => {
    const payload = await apiFetch<ApiEnvelope<Plan[]>>(`/admin/plans?includeInactive=${includeInactive}`, { signal });
    return Array.isArray(payload.data) ? payload.data : [];
  });
  const plans = plansQuery.data ?? [];

  // Create form
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('NGN');
  const [billingInterval, setBillingInterval] = useState('MONTHLY');
  const [planCode, setPlanCode] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');

  // Inline edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCurrency, setEditCurrency] = useState('NGN');
  const [editInterval, setEditInterval] = useState('MONTHLY');
  const [editPlanCode, setEditPlanCode] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  // Deactivate / reactivate
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  async function createPlan(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError('');
    try {
      if (!name.trim()) throw new Error('Plan name is required.');
      if (!/^\d+(\.\d+)?$/.test(price.trim())) throw new Error('Price must be a number (e.g. 50000 or 4999.99).');
      if (!planCode.trim()) throw new Error('Plan code is required.');
      await apiFetch('/admin/plans', {
        method: 'POST',
        body: {
          name: name.trim(),
          type: 'VERIFICATION',
          price: price.trim(),
          currency: currency.trim() || 'NGN',
          billingInterval,
          planCode: planCode.trim(),
        },
      });
      toast(`Plan "${name.trim()}" created.`, 'success');
      setName('');
      setPrice('');
      setPlanCode('');
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create the plan.');
    } finally {
      setCreateBusy(false);
    }
  }

  async function deactivate(plan: Plan) {
    setActionBusy(true);
    setActionError('');
    try {
      if (deactivateReason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      await apiFetch(`/admin/plans/${encodeURIComponent(plan.id)}/deactivate`, {
        method: 'POST',
        body: { reason: deactivateReason.trim() },
      });
      toast(`Plan "${plan.name}" deactivated.`, 'info');
      setDeactivatingId(null);
      setDeactivateReason('');
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not deactivate the plan.');
    } finally {
      setActionBusy(false);
    }
  }

  function startEdit(plan: Plan) {
    setEditingId(plan.id);
    setEditName(plan.name ?? '');
    setEditPrice(plan.price ?? '');
    setEditCurrency(plan.currency ?? 'NGN');
    setEditInterval(plan.billingInterval ?? 'MONTHLY');
    setEditPlanCode(plan.planCode != null ? String(plan.planCode) : '');
    setEditError('');
  }

  async function saveEdit(plan: Plan) {
    setEditBusy(true);
    setEditError('');
    try {
      if (!editName.trim()) throw new Error('Plan name is required.');
      if (!/^\d+(\.\d+)?$/.test(editPrice.trim())) throw new Error('Price must be a number (e.g. 50000 or 4999.99).');
      await apiFetch(`/admin/plans/${encodeURIComponent(plan.id)}`, {
        method: 'PATCH',
        body: {
          name: editName.trim(),
          price: editPrice.trim(),
          currency: editCurrency.trim() || 'NGN',
          billingInterval: editInterval,
          planCode: editPlanCode.trim(),
        },
      });
      toast(`Plan "${editName.trim()}" updated.`, 'success');
      setEditingId(null);
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update the plan.');
    } finally {
      setEditBusy(false);
    }
  }

  async function reactivate(plan: Plan) {
    setActionBusy(true);
    setActionError('');
    try {
      await apiFetch(`/admin/plans/${encodeURIComponent(plan.id)}`, {
        method: 'PATCH',
        body: { isActive: true },
      });
      toast(`Plan "${plan.name}" reactivated.`, 'success');
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not reactivate the plan.');
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <section className="view-container active" aria-label="Subscription plans">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Subscription Plans</h1>
          <p>Verification subscription plans merchants can subscribe to. Admin role required for changes.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
        </div>
      </div>

      <form className="dashboard-card field-stack" onSubmit={createPlan} noValidate>
        <div className="card-title-group">
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>New plan</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Price is entered in major currency units (e.g. naira).</p>
        </div>
        {createError ? <div className="alert-error" role="alert">{createError}</div> : null}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 180px' }}>
            <label className="field-label" htmlFor="plan-new-name">Name</label>
            <input id="plan-new-name" type="text" className="field-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gold" required />
          </div>
          <div style={{ flex: '1 1 120px' }}>
            <label className="field-label" htmlFor="plan-new-price">Price</label>
            <input id="plan-new-price" type="text" inputMode="decimal" className="field-input" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="50000" required />
          </div>
          <div>
            <label className="field-label" htmlFor="plan-new-currency">Currency</label>
            <input id="plan-new-currency" type="text" className="field-input" style={{ width: 90 }} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={8} />
          </div>
          <div>
            <label className="field-label" htmlFor="plan-new-interval">Billing interval</label>
            <select id="plan-new-interval" className="field-input" value={billingInterval} onChange={(e) => setBillingInterval(e.target.value)}>
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
            </select>
          </div>
          <div style={{ flex: '1 1 140px' }}>
            <label className="field-label" htmlFor="plan-new-code">Plan code</label>
            <input id="plan-new-code" type="text" className="field-input" value={planCode} onChange={(e) => setPlanCode(e.target.value)} placeholder="e.g. gold_yearly" required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={createBusy}>{createBusy ? 'Creating…' : 'Create plan'}</button>
        </div>
      </form>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>All plans ({plansQuery.isLoading ? '…' : plans.length})</h2>
            <p>Deactivated plans stay visible here but cannot be newly assigned.</p>
          </div>
          <label className="login-checkbox-label" htmlFor="plans-include-inactive">
            <input id="plans-include-inactive" type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} style={{ width: 18, height: 18 }} />
            <span>Show inactive</span>
          </label>
        </div>
        {plansQuery.isLoading ? (
          <SkeletonRows count={5} />
        ) : plansQuery.error ? (
          <ErrorState message={plansQuery.error} onRetry={() => plansQuery.reload()} />
        ) : plans.length === 0 ? (
          <EmptyState title="No plans yet" message="Create the first subscription plan with the form above." />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <caption className="sr-only">Subscription plans</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky-col">Plan</th>
                  <th scope="col">Price</th>
                  <th scope="col">Billing</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => {
                  const active = plan.isActive !== false;
                  const expanded = deactivatingId === plan.id;
                  return (
                    <Fragment key={plan.id}>
                      <tr>
                        <td className="sticky-col">
                          <div style={{ fontWeight: 700 }}>{plan.name}</div>
                          <div className="mono-id">{plan.planCode != null ? String(plan.planCode) : plan.id}</div>
                        </td>
                        <td className="price-tag">{formatPrice(plan.price)} <span className="entity-meta">{plan.currency ?? 'NGN'}</span></td>
                        <td>{plan.billingInterval ? String(plan.billingInterval).toLowerCase() : '—'}</td>
                        <td><span className={`status-badge ${active ? 'status-active' : 'status-dismissed'}`}>{active ? 'Active' : 'Inactive'}</span></td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-outline btn-sm" aria-expanded={editingId === plan.id} onClick={() => (editingId === plan.id ? setEditingId(null) : startEdit(plan))} aria-label={`Edit ${plan.name}`}>
                              Edit
                            </button>
                            {active ? (
                              <button type="button" className="btn btn-danger btn-sm" aria-expanded={expanded} onClick={() => { setDeactivatingId(expanded ? null : plan.id); setDeactivateReason(''); setActionError(''); }}>
                                Deactivate
                              </button>
                            ) : (
                              <button type="button" className="btn btn-success btn-sm" onClick={() => void reactivate(plan)} disabled={actionBusy} aria-label={`Reactivate ${plan.name}`}>
                                Reactivate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {editingId === plan.id ? (
                        <tr>
                          <td colSpan={5} style={{ background: 'var(--bg-surface)' }}>
                            <div className="field-stack" role="group" aria-label={`Edit ${plan.name}`}>
                              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                                <div style={{ flex: '2 1 160px' }}>
                                  <label className="field-label" htmlFor={`plan-edit-name-${plan.id}`}>Name</label>
                                  <input id={`plan-edit-name-${plan.id}`} type="text" className="field-input" value={editName} onChange={(e) => setEditName(e.target.value)} data-autofocus />
                                </div>
                                <div style={{ flex: '1 1 120px' }}>
                                  <label className="field-label" htmlFor={`plan-edit-price-${plan.id}`}>Price</label>
                                  <input id={`plan-edit-price-${plan.id}`} type="text" inputMode="decimal" className="field-input" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} />
                                </div>
                                <div>
                                  <label className="field-label" htmlFor={`plan-edit-currency-${plan.id}`}>Currency</label>
                                  <input id={`plan-edit-currency-${plan.id}`} type="text" className="field-input" style={{ width: 90 }} value={editCurrency} onChange={(e) => setEditCurrency(e.target.value.toUpperCase())} maxLength={8} />
                                </div>
                                <div>
                                  <label className="field-label" htmlFor={`plan-edit-interval-${plan.id}`}>Billing interval</label>
                                  <select id={`plan-edit-interval-${plan.id}`} className="field-input" value={editInterval} onChange={(e) => setEditInterval(e.target.value)}>
                                    <option value="MONTHLY">Monthly</option>
                                    <option value="YEARLY">Yearly</option>
                                  </select>
                                </div>
                                <div style={{ flex: '1 1 130px' }}>
                                  <label className="field-label" htmlFor={`plan-edit-code-${plan.id}`}>Plan code</label>
                                  <input id={`plan-edit-code-${plan.id}`} type="text" className="field-input" value={editPlanCode} onChange={(e) => setEditPlanCode(e.target.value)} />
                                </div>
                              </div>
                              {editError ? <div className="alert-error" role="alert">{editError}</div> : null}
                              <div className="form-actions">
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)} disabled={editBusy}>Cancel</button>
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveEdit(plan)} disabled={editBusy}>{editBusy ? 'Saving…' : 'Save changes'}</button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                      {expanded ? (
                        <tr>
                          <td colSpan={5} style={{ background: 'var(--bg-surface)' }}>
                            <div className="inline-action" role="group" aria-label={`Deactivate ${plan.name}`}>
                              <input
                                type="text"
                                className="field-input"
                                value={deactivateReason}
                                onChange={(e) => setDeactivateReason(e.target.value)}
                                placeholder="Reason (min. 3 characters, audited)"
                                aria-label="Deactivation reason"
                                data-autofocus
                              />
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => void deactivate(plan)} disabled={actionBusy}>
                                {actionBusy ? 'Working…' : 'Confirm deactivate'}
                              </button>
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDeactivatingId(null)} disabled={actionBusy}>Cancel</button>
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
        )}
        <p className="sr-only">{formatCount(plans.length)} plans listed</p>
      </div>
    </section>
  );
}
