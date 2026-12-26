'use client';

const pillBase: React.CSSProperties = {
  display: 'inline-block',
  padding: '2px 8px',
  borderRadius: 'var(--radius-full)',
  fontSize: '0.72rem',
  fontWeight: 700,
  whiteSpace: 'nowrap',
};

/** Sandbox (TEST) / Live / Legacy (pre-stamping) marker for a transaction. */
export function EnvironmentBadge({ environment }: { environment?: string | null }) {
  if (environment === 'LIVE') {
    return (
      <span style={{ ...pillBase, border: '1px solid var(--badge-danger-border)', background: 'var(--status-failed-bg)', color: 'var(--danger-emphasis)' }}>
        LIVE
      </span>
    );
  }
  if (environment === 'TEST') {
    return (
      <span style={{ ...pillBase, border: '1px solid var(--badge-warning-border)', background: 'var(--status-pending-bg)', color: 'var(--warning-emphasis)' }}>
        SANDBOX
      </span>
    );
  }
  return <span className="entity-meta">Legacy</span>;
}
