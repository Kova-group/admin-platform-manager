'use client';

import { useEffect, useState } from 'react';
import { apiFetch, type ApiEnvelope } from '@/lib/api';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { XIcon } from '@/components/Icons';

interface PaystackModeModalProps {
  open: boolean;
  onClose: () => void;
}

type PaystackMode = 'test' | 'live';

interface PaystackModeStatus {
  mode: PaystackMode;
  testConfigured: boolean;
  liveConfigured: boolean;
}

export function PaystackModeModal({ open, onClose }: PaystackModeModalProps) {
  const { toast, bumpDataVersion } = useUi();
  const dialogRef = useDialogLifecycle(open, onClose);

  const [status, setStatus] = useState<PaystackModeStatus | null>(null);
  const [target, setTarget] = useState<PaystackMode>('test');
  const [confirmedLive, setConfirmedLive] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loading = status === null && !error;
  const switchingToLive = target === 'live' && status?.mode !== 'live';
  const unchanged = status !== null && target === status.mode;
  const targetConfigured = target === 'live' ? status?.liveConfigured : status?.testConfigured;
  const canSubmit =
    !busy && !loading && !unchanged && targetConfigured === true &&
    reason.trim().length >= 3 && (!switchingToLive || confirmedLive);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    apiFetch<ApiEnvelope<PaystackModeStatus>>('/admin/settings/paystack-mode')
      .then((payload) => {
        if (cancelled) return;
        setStatus(payload.data);
        setTarget(payload.data.mode);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the current Paystack mode.');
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
      if (reason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      if (switchingToLive && !confirmedLive) throw new Error('Confirm you understand live mode charges real cards before switching.');
      const payload = await apiFetch<ApiEnvelope<PaystackModeStatus>>('/admin/settings/paystack-mode', {
        method: 'PATCH',
        body: { mode: target, reason: reason.trim() },
      });
      setStatus(payload.data);
      toast(
        target === 'live'
          ? 'Paystack switched to LIVE mode — real charges are now enabled.'
          : 'Paystack switched to Sandbox (Test) mode — no real charges.',
        'success',
      );
      bumpDataVersion();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch the Paystack mode.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  const modeOption = (value: PaystackMode, title: string, hint: string, configured: boolean | undefined) => {
    const disabled = configured === false;
    return (
      <label
        className="field-label"
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'flex-start',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-md)',
          padding: '10px 12px',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.55 : 1,
          marginBottom: 0,
        }}
      >
        <input
          type="radio"
          name="paystack-mode"
          value={value}
          checked={target === value}
          disabled={disabled || loading}
          onChange={() => {
            setTarget(value);
            setConfirmedLive(false);
          }}
          style={{ marginTop: 3 }}
        />
        <span>
          <strong style={{ display: 'block', fontSize: '0.85rem' }}>{title}</strong>
          <span className="field-hint" style={{ display: 'block', lineHeight: 1.45 }}>
            {hint}
            {configured === false
              ? ` Not configured on the server (${value === 'live' ? 'PAYSTACK_SECRET_KEY_LIVE' : 'PAYSTACK_SECRET_KEY_TEST'} is missing).`
              : configured
                ? ' Credentials configured.'
                : ''}
          </span>
        </span>
      </label>
    );
  };

  return (
    <div className="modal-overlay active" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="paystack-mode-title" tabIndex={-1} style={{ maxWidth: 460 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 id="paystack-mode-title" style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>Paystack Mode</h3>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close Paystack mode settings">
            <XIcon size={16} />
          </button>
        </div>

        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.45 }}>
          Switches all new payments between Paystack Sandbox (test keys, no real charges) and Live (real charges).
          Payments already initiated keep the mode they started in. Secret keys stay on the server — this screen
          only shows whether each mode is configured. Changes require the ADMIN role and are recorded in the audit log.
        </p>

        <form onSubmit={submit} className="field-stack" noValidate>
          {error ? <div className="alert-error" role="alert">{error}</div> : null}

          <div>
            <span className="field-label">Payment mode</span>
            <div style={{ display: 'grid', gap: 10 }}>
              {modeOption('test', 'Sandbox — Test', 'Safe testing with Paystack test keys. No real money moves.', status?.testConfigured)}
              {modeOption('live', 'Live — Real Charges', 'Customers are charged real money via live keys.', status?.liveConfigured)}
            </div>
            {status ? (
              <span className="field-hint" style={{ display: 'block', marginTop: 8 }}>
                Currently active: <strong>{status.mode === 'live' ? 'Live — Real Charges' : 'Sandbox — Test'}</strong>
              </span>
            ) : null}
          </div>

          {switchingToLive ? (
            <div className="alert-warn" role="alert">
              <strong>Switching to LIVE mode.</strong> New payments will charge real cards immediately.
              Make sure the live business, subaccounts and webhook endpoint are ready before confirming.
            </div>
          ) : null}

          {switchingToLive ? (
            <label className="field-label" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 0, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={confirmedLive}
                onChange={(e) => setConfirmedLive(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>I understand live mode charges real cards and I want to enable it now.</span>
            </label>
          ) : null}

          <div>
            <label className="field-label" htmlFor="paystack-mode-reason-input">Reason for change <span className="field-hint">(required, audited)</span></label>
            <input
              id="paystack-mode-reason-input"
              type="text"
              className="field-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Sandbox testing with mobile team"
              required
              minLength={3}
              disabled={loading}
            />
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
              {busy ? 'Switching…' : unchanged ? 'No change' : switchingToLive ? 'Enable Live Mode' : target === 'test' && status?.mode === 'live' ? 'Switch to Sandbox' : 'Switch Mode'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
