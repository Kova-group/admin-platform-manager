'use client';

import { useEffect, useState } from 'react';
import { apiFetch, downloadCsv, qs, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, RefreshIcon } from '@/components/Icons';
import { formatDateTime, personName, shortId } from '@/lib/format';
import type { AuditLogItem } from '@/lib/types';

const PAGE_SIZE = 20;

function summarize(value: unknown): string {
  if (value === null || value === undefined) return '';
  try {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return text.length > 140 ? `${text.slice(0, 140)}…` : text;
  } catch {
    return String(value);
  }
}

export default function AuditLogsPage() {
  const { toast } = useUi();
  const [entityType, setEntityType] = useState('');
  const [entityId, setEntityId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setPage(1), 350);
    return () => clearTimeout(timer);
  }, [entityType, entityId, from, to]);

  const query = qs({
    page,
    limit: PAGE_SIZE,
    entityType: entityType.trim() || undefined,
    entityId: entityId.trim() || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  const logsQuery = useAsyncData<Paginated<AuditLogItem>>(`audit|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<AuditLogItem>>(`/admin/audit-logs${query}`, { signal }),
  );
  const logs = logsQuery.data?.data ?? [];
  const total = logsQuery.data?.total ?? 0;
  const hasNext = Boolean(logsQuery.data?.hasNext);

  const exportQuery = qs({
    entityType: entityType.trim() || undefined,
    entityId: entityId.trim() || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  return (
    <section className="view-container active" aria-label="Audit logs">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Audit Logs</h1>
          <p>Every administrative action with actor, reason, and before/after state. Admin role required.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => downloadCsv(`/admin/audit-logs/export${exportQuery}`, 'audit-logs-export.csv').catch((err: unknown) => toast(err instanceof Error ? err.message : 'Export failed.', 'error'))}
            aria-label="Export filtered audit logs as CSV"
          >
            <DownloadIcon size={15} /> Export CSV
          </button>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Audit log filters">
        <div>
          <label className="sr-only" htmlFor="audit-entity-type">Entity type</label>
          <input
            id="audit-entity-type"
            type="text"
            className="search-input"
            style={{ paddingLeft: 12, minWidth: 170 }}
            placeholder="Entity type (e.g. Report)"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            list="audit-entity-types"
            autoComplete="off"
          />
          <datalist id="audit-entity-types">
            {['Report', 'Subscription', 'Post', 'Merchant', 'PlatformSetting', 'User', 'Review', 'Plan', 'Category', 'AdminAuditLog'].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="sr-only" htmlFor="audit-entity-id">Entity ID</label>
          <input
            id="audit-entity-id"
            type="text"
            className="search-input"
            style={{ paddingLeft: 12, minWidth: 200 }}
            placeholder="Entity ID…"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="custom-date-inputs">
          <label>
            <span className="sr-only">From date</span>
            <span aria-hidden="true">From</span>{' '}
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">To date</span>
            <span aria-hidden="true">To</span>{' '}
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>Administrative Actions ({logsQuery.isLoading ? '…' : total})</h2>
            <p>Most recent first. Sensitive exports are themselves recorded here.</p>
          </div>
        </div>
        {logsQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : logsQuery.error ? (
          <ErrorState message={logsQuery.error} onRetry={() => logsQuery.reload()} />
        ) : logs.length === 0 ? (
          <EmptyState
            title="No audit entries"
            message="No administrative actions match these filters."
            actionLabel="Clear filters"
            onAction={() => { setEntityType(''); setEntityId(''); setFrom(''); setTo(''); setPage(1); }}
          />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Audit logs</caption>
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Action</th>
                    <th scope="col">Entity</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="nowrap-cell">{formatDateTime(log.createdAt)}</td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{log.actor ? personName(log.actor) : 'System'}</div>
                        {log.actor?.email ? <div className="entity-meta">{log.actor.email}</div> : null}
                        {log.actor?.role ? <span className={`type-badge type-${log.actor.role.toLowerCase()}`}>{log.actor.role}</span> : null}
                      </td>
                      <td>
                        <span className="mono-id" style={{ color: 'var(--text-main)', fontWeight: 600 }}>{log.action}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{log.entityType}</div>
                        {log.entityId ? <div className="mono-id">{shortId(log.entityId)}</div> : null}
                      </td>
                      <td style={{ maxWidth: 220, overflowWrap: 'anywhere' }}>{log.reason ?? '—'}</td>
                      <td style={{ maxWidth: 260 }}>
                        {summarize(log.before) || summarize(log.after) ? (
                          <span className="entity-meta" title={summarize(log.after)}>
                            {summarize(log.before) ? `${summarize(log.before)} → ` : ''}
                            {summarize(log.after)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} entries</span>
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
