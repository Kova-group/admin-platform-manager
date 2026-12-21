'use client';

import { useEffect, useState } from 'react';
import { apiFetch, type ApiEnvelope } from '@/lib/api';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { XIcon } from '@/components/Icons';

interface FeeModalProps {
  open: boolean;
  onClose: () => void;
}

export function FeeModal({ open, onClose }: FeeModalProps) {
  const { toast, bumpDataVersion } = useUi();
  const dialogRef = useDialogLifecycle(open, onClose);

  const [rate, setRate] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const loading = rate === '' && !error;

  // The entered rate is the base (tier 1). The backend returns the full
  // derived tier schedule ({minNaira,maxNaira,ratePercent}[]); when editing,
  // preview scales those server tiers proportionally from the loaded base.
  const [serverTiers, setServerTiers] = useState<Array<{ minNaira: number; maxNaira: number | null; ratePercent: number }> | null>(null);
  const [loadedBase, setLoadedBase] = useState<number | null>(null);
  const baseRate = Number(rate);
  const tierPreview = serverTiers && Number.isFinite(baseRate) && rate !== '' && loadedBase
    ? serverTiers.map((tier) => Math.round(((tier.ratePercent * baseRate) / loadedBase) * 100) / 100)
    : null;
  const tierLabel = (tier: { minNaira: number; maxNaira: number | null }): string => {
    const fmt = (n: number) => `₦${n.toLocaleString('en-US')}`;
    const min = tier.minNaira === 0 ? '₦1' : fmt(tier.minNaira);
    return tier.maxNaira === null ? `${fmt(tier.minNaira)}+` : `${min} – ${fmt(tier.maxNaira)}`;
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    apiFetch<ApiEnvelope<{ ratePercent: number; tiers?: Array<{ minNaira: number; maxNaira: number | null; ratePercent: number }>; currency?: string }>>('/admin/settings/platform-fee')
      .then((payload) => {
        if (cancelled) return;
        setRate(String(payload.data.ratePercent));
        setLoadedBase(payload.data.ratePercent);
        setServerTiers(payload.data.tiers ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the current fee rate.');
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const ratePercent = Number(rate);
      if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 50) {
        throw new Error('Enter a rate between 0% and 50%.');
      }
      if (reason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      await apiFetch('/admin/settings/platform-fee', {
        method: 'PATCH',
        body: { ratePercent, reason: reason.trim() },
      });
      toast(`Platform fee updated to ${ratePercent}%.`, 'success');
      bumpDataVersion();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the fee rate.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-overlay active" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="fee-modal-title" tabIndex={-1} style={{ maxWidth: 440 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 id="fee-modal-title" style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>Platform Transaction Fee</h3>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close fee settings">
            <XIcon size={16} />
          </button>
        </div>

        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.45 }}>
          This is the <strong>base rate for transactions of ₦1–₦100,000</strong>. Higher-value tiers follow the fixed sequence scaled from it (at the standard <strong>4.9%</strong> base: 3% / 2% / 1.5% / 1% / 0.5%). The fee is added to listing prices before display and charged at checkout — the two always match. Changing the fee requires the ADMIN role and is recorded in the audit log.
        </p>

        <form onSubmit={submit} className="field-stack" noValidate>
          {error ? <div className="alert-error" role="alert">{error}</div> : null}
          <div>
            <label className="field-label" htmlFor="fee-rate-input">Base Transaction Fee Rate — ₦1–₦100k (%)</label>
            <div style={{ position: 'relative' }}>
              <input
                id="fee-rate-input"
                type="number"
                step="0.1"
                min="0"
                max="50"
                className="field-input"
                style={{ paddingRight: 34 }}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                required
                data-autofocus
                disabled={loading}
              />
              <span aria-hidden="true" style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 700 }}>%</span>
            </div>
            {tierPreview && serverTiers ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.6 }}>
                {serverTiers.map((tier, i) => (
                  <span key={i} style={{ display: 'block' }}>{tierLabel(tier)}: <strong style={{ color: 'var(--text-main)' }}>{tierPreview[i]}%</strong></span>
                ))}
              </p>
            ) : null}
          </div>
          <div>
            <label className="field-label" htmlFor="fee-reason-input">Reason for change <span className="field-hint">(required, audited)</span></label>
            <input
              id="fee-reason-input"
              type="text"
              className="field-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Promotional rate for Q1 campaign"
              required
              minLength={3}
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy || loading}>
              {busy ? 'Updating…' : 'Update Fee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
