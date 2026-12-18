'use client';

import { apiFetch, type ApiEnvelope } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { Avatar } from '@/components/Avatar';
import { ErrorState, SkeletonRows } from '@/components/States';
import { XIcon } from '@/components/Icons';
import { formatDateTime, formatKobo, personName, shortId } from '@/lib/format';
import type { TransactionDetail } from '@/lib/types';

interface TransactionModalProps {
  transactionId: string | null;
  onClose: () => void;
}

function partyName(person: TransactionDetail['payer']): string {
  return person ? personName(person) : '—';
}

export function TransactionModal({ transactionId, onClose }: TransactionModalProps) {
  const { openUser } = useUi();
  const open = transactionId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);

  const detailQuery = useAsyncData<TransactionDetail>(transactionId ? `tx:${transactionId}` : 'off', async (signal) => {
    if (!transactionId) return null as unknown as TransactionDetail;
    const payload = await apiFetch<ApiEnvelope<TransactionDetail>>(
      `/admin/transactions/${encodeURIComponent(transactionId)}`,
      { signal },
    );
    return payload.data;
  });
  const detail = detailQuery.data;

  if (!open) return null;

  let net: string | null = null;
  if (detail) {
    try {
      net = (BigInt(detail.amount) - BigInt(detail.platformCharge) - BigInt(detail.transactionCharge ?? '0')).toString();
    } catch {
      net = null;
    }
  }

  return (
    <div className="modal-overlay active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Transaction details" tabIndex={-1} style={{ maxWidth: 620 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 10 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)', overflowWrap: 'anywhere' }}>
                {detail ? `Transaction ${shortId(detail.id)}` : 'Transaction'}
              </h3>
              {detail ? <span className={`status-badge status-${detail.status.toLowerCase()}`}>{detail.status}</span> : null}
            </div>
            {detail ? (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {detail.type} • {formatDateTime(detail.createdAt)}
              </div>
            ) : null}
          </div>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close transaction details">
            <XIcon size={16} />
          </button>
        </div>

        {detailQuery.isLoading ? (
          <SkeletonRows count={4} />
        ) : detailQuery.error ? (
          <ErrorState message={detailQuery.error} onRetry={() => detailQuery.reload()} />
        ) : detail ? (
          <>
            <div className="history-entry" style={{ marginBottom: 16 }}>
              <div className="kicker-label">Item</div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', overflowWrap: 'anywhere' }}>{detail.listingName ?? 'No listing recorded'}</div>
              <div className="mono-id">{detail.id}</div>
            </div>

            <div className="info-card">
              <div className="kicker-label">Financial Settlement Breakdown</div>
              <div style={{ display: 'grid', gap: 6, fontSize: '0.84rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Gross Transaction Value:</span>
                  <span className="price-tag">{formatKobo(detail.amount)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                  <span style={{ color: 'var(--kova-emerald-dark)', fontWeight: 600 }}>Kova Platform Commission:</span>
                  <span className="fee-tag">{formatKobo(detail.platformCharge)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Transaction Charge:</span>
                  <span>{formatKobo(detail.transactionCharge ?? '0')}</span>
                </div>
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 6, marginTop: 4, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                  <span style={{ color: 'var(--text-main)', fontWeight: 700 }}>Net-to-Seller (amount − charges):</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{net !== null ? formatKobo(net) : '—'}</span>
                </div>
                {detail.paymentGateway ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <span>
                      {detail.paymentGateway.provider} · {detail.paymentGateway.status}
                    </span>
                    <span className="mono-id">{detail.paymentGateway.providerRef}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="two-party-grid" style={{ marginBottom: 16 }}>
              {(
                [
                  ['Buyer (payer)', detail.payer] as const,
                  ['Seller (payee)', detail.payee] as const,
                ]
              ).map(([label, person]) => (
                <div key={label} className="history-entry">
                  <div className="party-heading">{label}</div>
                  {person ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <Avatar url={null} name={partyName(person)} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', overflowWrap: 'anywhere' }}>{partyName(person)}</div>
                        {person.email ? <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{person.email}</div> : null}
                      </div>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openUser(person.id)}>
                        View Profile
                      </button>
                    </div>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Not recorded</span>
                  )}
                </div>
              ))}
            </div>

            {detail.events && detail.events.length > 0 ? (
              <div style={{ marginBottom: 8 }}>
                <div className="kicker-label">Status events</div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {detail.events.map((event) => (
                    <div key={event.id} style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <strong style={{ color: 'var(--text-main)' }}>{event.eventType}</strong>
                      {event.fromStatus ? ` · ${event.fromStatus} → ${event.toStatus ?? ''}` : ''}
                      {' · '}
                      {formatDateTime(event.createdAt)}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
