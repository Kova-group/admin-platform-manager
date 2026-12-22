'use client';

import { useState } from 'react';
import { apiFetch, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { Avatar } from '@/components/Avatar';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ExternalIcon, XIcon } from '@/components/Icons';
import { formatDateTime, personName } from '@/lib/format';
import {
  REPORT_STATUS_LABELS,
  REPORT_TRANSITIONS,
  type AdminUserListItem,
  type ReportHistoryEntry,
  type ReportItem,
  type ReportParty,
} from '@/lib/types';

interface ReportDrawerProps {
  reportId: string | null;
  onClose: () => void;
}

function historyDetail(entry: ReportHistoryEntry): string {
  const after = entry.after ?? {};
  const before = entry.before ?? {};
  if (entry.action === 'report.status') {
    const from = REPORT_STATUS_LABELS[String(before.status ?? '')] ?? String(before.status ?? '');
    const to = REPORT_STATUS_LABELS[String(after.status ?? '')] ?? String(after.status ?? '');
    return from && to ? `${from} → ${to}` : '';
  }
  if (entry.action === 'report.note') return typeof after.note === 'string' ? after.note : '';
  return '';
}

function PartyCard({
  heading,
  user,
  danger,
  onViewProfile,
}: {
  heading: string;
  user: ReportParty | null;
  danger?: boolean;
  onViewProfile: (id: string) => void;
}) {
  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: 14 }}>
      <div className={`party-heading${danger ? '' : ''}`} style={danger ? { color: 'var(--danger-emphasis)' } : undefined}>{heading}</div>
      {user ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Avatar url={user.profilePicture} name={personName(user)} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.95rem', overflowWrap: 'anywhere' }}>{personName(user)}</div>
            {user.username ? <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>@{user.username}</div> : null}
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onViewProfile(user.id)}>
            View Profile
          </button>
        </div>
      ) : (
        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Not recorded</span>
      )}
    </div>
  );
}

export function ReportDrawer({ reportId, onClose }: ReportDrawerProps) {
  const { toast, bumpDataVersion, openUser } = useUi();
  const open = reportId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);

  const query = useAsyncData<{ report: ReportItem; history: ReportHistoryEntry[] }>(
    reportId ? `report:${reportId}` : 'off',
    async (signal) => {
      if (!reportId) return { report: null as unknown as ReportItem, history: [] };
      const [detailPayload, historyPayload] = await Promise.all([
        apiFetch<ApiEnvelope<ReportItem>>(`/admin/reports/${encodeURIComponent(reportId)}`, { signal }),
        apiFetch<ApiEnvelope<ReportHistoryEntry[]>>(`/admin/reports/${encodeURIComponent(reportId)}/history`, { signal }).catch(
          () => ({ success: true, data: [] as ReportHistoryEntry[] }),
        ),
      ]);
      return { report: detailPayload.data, history: historyPayload.data ?? [] };
    },
  );
  const report = query.data?.report ?? null;
  const history = query.data?.history ?? [];

  const [targetStatus, setTargetStatus] = useState('');
  const [reason, setReason] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState('');

  const [noteText, setNoteText] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState('');

  const [listingAction, setListingAction] = useState<'remove' | 'restore' | null>(null);
  const [listingReason, setListingReason] = useState('');
  const [listingBusy, setListingBusy] = useState(false);
  const [listingError, setListingError] = useState('');

  const [assigneeId, setAssigneeId] = useState('');
  const assigneesQuery = useAsyncData<Array<{ id: string; name: string; username: string | null; role: string }>>(
    open ? 'assignees' : 'off',
    async (signal) => {
      if (!open) return [];
      const [superadmins, admins, moderators] = await Promise.all([
        apiFetch<Paginated<AdminUserListItem>>(`/admin/users${qs({ role: 'SUPERADMIN', limit: 50 })}`, { signal }),
        apiFetch<Paginated<AdminUserListItem>>(`/admin/users${qs({ role: 'ADMIN', limit: 50 })}`, { signal }),
        apiFetch<Paginated<AdminUserListItem>>(`/admin/users${qs({ role: 'MODERATOR', limit: 50 })}`, { signal }),
      ]);
      const merged = new Map<string, { id: string; name: string; username: string | null; role: string }>();
      for (const list of [superadmins.data ?? [], admins.data ?? [], moderators.data ?? []]) {
        for (const u of list) merged.set(u.id, { id: u.id, name: u.name, username: u.username, role: u.role });
      }
      return [...merged.values()];
    },
  );

  const fetchAll = () => query.reload();

  async function applyStatus() {
    if (!report) return;
    const allowedNow = REPORT_TRANSITIONS[report.status] ?? [];
    const selected = targetStatus || allowedNow[0] || '';
    if (!selected && !assigneeId) return;
    setApplyBusy(true);
    setApplyError('');
    try {
      const needsReason = selected === 'RESOLVED' || selected === 'DISMISSED';
      if (needsReason && reason.trim().length < 3) {
        setApplyError('A reason of at least 3 characters is required to resolve or dismiss a report (recorded in the audit log).');
        setApplyBusy(false);
        return;
      }
      await apiFetch(`/admin/reports/${encodeURIComponent(report.id)}`, {
        method: 'PATCH',
        body: {
          ...(selected ? { status: selected } : {}),
          ...(assigneeId ? { assigneeId } : {}),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      });
      toast(
        selected && assigneeId
          ? `Report moved to ${REPORT_STATUS_LABELS[selected] ?? selected} and reassigned.`
          : selected
            ? `Report moved to ${REPORT_STATUS_LABELS[selected] ?? selected}.`
            : 'Report reassigned.',
        'success',
      );
      setTargetStatus('');
      setAssigneeId('');
      setReason('');
      bumpDataVersion();
      fetchAll();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Status change failed. Please retry.');
    } finally {
      setApplyBusy(false);
    }
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!report) return;
    setNoteBusy(true);
    setNoteError('');
    try {
      await apiFetch(`/admin/reports/${encodeURIComponent(report.id)}/notes`, {
        method: 'POST',
        body: { note: noteText.trim() },
      });
      setNoteText('');
      fetchAll();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Could not add the note.');
    } finally {
      setNoteBusy(false);
    }
  }

  async function submitListingAction() {
    if (!report?.post || !listingAction) return;
    setListingBusy(true);
    setListingError('');
    try {
      if (listingReason.trim().length < 3) {
        setListingError('A reason of at least 3 characters is required (recorded in the audit log).');
        setListingBusy(false);
        return;
      }
      await apiFetch(`/admin/posts/${encodeURIComponent(report.post.id)}/${listingAction}`, {
        method: 'POST',
        body: { reason: listingReason.trim() },
      });
      toast(listingAction === 'remove' ? 'Listing taken down.' : 'Listing restored.', listingAction === 'remove' ? 'info' : 'success');
      setListingAction(null);
      setListingReason('');
      bumpDataVersion();
      fetchAll();
    } catch (err) {
      setListingError(err instanceof Error ? err.message : 'Listing action failed.');
    } finally {
      setListingBusy(false);
    }
  }

  if (!open) return null;

  const allowed = report ? (REPORT_TRANSITIONS[report.status] ?? []) : [];
  const selectedStatus = targetStatus || allowed[0] || '';
  const needsReason = selectedStatus === 'RESOLVED' || selectedStatus === 'DISMISSED';
  const tags = report && Array.isArray(report.tag) ? report.tag : [];
  const post = report?.post ?? null;
  const postName = post?.product?.productName ?? post?.property?.listingName ?? post?.description ?? null;
  const isRemoved = Boolean(post && (post.isDeleted || post.moderationStatus === 'REMOVED'));
  const username = report?.reported?.username ?? '';
  const storefrontUrl =
    post?.slug && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(username)
      ? `https://${encodeURIComponent(username)}.kovadml.com/product/${encodeURIComponent(post.slug)}`
      : '';
  const notes = history.filter((h) => h.action === 'report.note');

  return (
    <div className="drawer-container active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer-content" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Report details" tabIndex={-1}>
        <div className="drawer-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--status-failed)', overflowWrap: 'anywhere' }}>
                {report ? `Report ${report.id}` : 'Report'}
              </h2>
              {report ? (
                <>
                  <span className="type-badge">{report.targetType === 'post' ? 'Post Report' : 'User Report'}</span>
                  <span className={`status-badge status-${report.status.toLowerCase()}`}>
                    {REPORT_STATUS_LABELS[report.status] ?? report.status}
                  </span>
                </>
              ) : null}
            </div>
            {report ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{tags.join(', ')}</span> • Filed {formatDateTime(report.createdAt)}
              </div>
            ) : null}
          </div>
          <button type="button" className="btn btn-icon btn-outline btn-close-drawer" onClick={onClose} aria-label="Close report details">
            <XIcon size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {query.isLoading ? (
            <SkeletonRows count={6} />
          ) : query.error ? (
            <ErrorState message={query.error} onRetry={() => fetchAll()} />
          ) : report ? (
            <>
              <div className="info-card">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div className="kicker-label">Case Status</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Change moderation review state</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <label className="sr-only" htmlFor="report-status-updater">Case status</label>
                    <select
                      id="report-status-updater"
                      className="select-custom"
                      value={selectedStatus}
                      onChange={(e) => setTargetStatus(e.target.value)}
                      disabled={allowed.length === 0}
                      style={{ minWidth: 170 }}
                    >
                      <option value="" disabled>
                        {REPORT_STATUS_LABELS[report.status] ?? report.status} (current)
                      </option>
                      {allowed.map((s) => (
                        <option key={s} value={s}>
                          {REPORT_STATUS_LABELS[s] ?? s}
                        </option>
                      ))}
                    </select>
                    <label className="sr-only" htmlFor="report-assignee-updater">Assignee</label>
                    <select
                      id="report-assignee-updater"
                      className="select-custom"
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      disabled={assigneesQuery.isLoading}
                      style={{ minWidth: 190 }}
                    >
                      <option value="">{report.assigneeId ? 'Keep current assignee' : 'Unassigned'}</option>
                      {(assigneesQuery.data ?? []).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                          {u.username ? ` (@${u.username})` : ''} · {u.role}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void applyStatus()} disabled={applyBusy || (!selectedStatus && !assigneeId)}>
                      {applyBusy ? 'Applying…' : 'Apply'}
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  {report.assignee
                    ? `Assignee: ${personName(report.assignee)}${report.assignee.username ? ` (@${report.assignee.username})` : ''}`
                    : 'Assignee: none'}
                </div>
                <div style={{ marginTop: 12 }}>
                  <label htmlFor="report-reason-input" className="field-label">
                    Reason{' '}
                    <span className="field-hint">
                      {needsReason ? '(required to resolve or dismiss; recorded in the audit log)' : '(optional; recorded in the audit log when given)'}
                    </span>
                  </label>
                  <textarea
                    id="report-reason-input"
                    className="field-input"
                    rows={2}
                    maxLength={1000}
                    placeholder="Why is this decision being made?"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
                {applyError ? (
                  <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{applyError}</div>
                ) : null}
              </div>

              <div className="info-card" style={{ display: 'grid', gap: 14 }}>
                <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 12 }}>
                  <div className="kicker-label kicker-label-danger">1. Report Type</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--danger-emphasis)' }}>{tags.join(', ') || 'Report'}</span>
                    <span className="status-badge status-failed" style={{ textTransform: 'none' }}>
                      {report.targetType === 'post' ? 'Post' : 'User'} • {tags.join(', ')}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="kicker-label">2. Report Description</div>
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-main)', lineHeight: 1.55, whiteSpace: 'pre-wrap', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: 12, overflowWrap: 'anywhere' }}>
                    {report.reason}
                  </p>
                </div>
              </div>

              {post && postName ? (
                <div className={isRemoved ? 'info-card-danger' : 'info-card-alert'}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                    <div className={`kicker-label ${isRemoved ? 'kicker-label-danger' : 'kicker-label-warn'}`} style={{ marginBottom: 0 }}>Reported Listing</div>
                    <span className="status-badge">{isRemoved ? 'Removed' : post.moderationStatus ?? ''}</span>
                  </div>
                  <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.88rem', overflowWrap: 'anywhere' }}>{postName}</div>
                  <div className="mono-id" style={{ marginTop: 2 }}>
                    {post.id} · {post.status ?? ''} · {post.visibility ?? ''}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                    {storefrontUrl ? (
                      <a className="btn btn-outline btn-sm" href={storefrontUrl} target="_blank" rel="noopener noreferrer">
                        View Storefront <ExternalIcon size={14} />
                      </a>
                    ) : null}
                    {isRemoved ? (
                      <button type="button" className="btn btn-success btn-sm" onClick={() => { setListingAction('restore'); setListingError(''); }} aria-expanded={listingAction === 'restore'}>
                        Restore Listing
                      </button>
                    ) : (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => { setListingAction('remove'); setListingError(''); }} aria-expanded={listingAction === 'remove'}>
                        Take Down Listing
                      </button>
                    )}
                  </div>
                  {listingAction ? (
                    <div className="inline-action" role="group" aria-label={`${listingAction === 'remove' ? 'Take down' : 'Restore'} listing`}>
                      <input
                        type="text"
                        className="field-input"
                        value={listingReason}
                        onChange={(e) => setListingReason(e.target.value)}
                        placeholder={`Reason (min. 3 characters, audited)`}
                        aria-label="Reason for listing action"
                        data-autofocus
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitListingAction()} disabled={listingBusy}>
                        {listingBusy ? 'Working…' : listingAction === 'remove' ? 'Take Down' : 'Restore'}
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setListingAction(null)} disabled={listingBusy}>Cancel</button>
                    </div>
                  ) : null}
                  {listingError ? <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{listingError}</div> : null}
                </div>
              ) : null}

              <div className="kicker-label" style={{ marginBottom: 8 }}>Both Parties Involved</div>
              <div className="two-party-grid" style={{ marginBottom: 20 }}>
                <PartyCard heading="Party 1: Reporter (Complainant)" user={report.reporter} onViewProfile={openUser} />
                <PartyCard
                  heading={report.targetType === 'post' ? 'Party 2: Reported Account (Post Owner)' : 'Party 2: Reported Account'}
                  user={report.reported}
                  danger
                  onViewProfile={openUser}
                />
              </div>

              <div style={{ marginBottom: 20 }}>
                <div className="kicker-label" style={{ marginBottom: 8 }}>Investigation Notes</div>
                {notes.length === 0 ? (
                  <EmptyState title="No notes yet" message="Add the first internal note below. Notes are never shown to the reporter or the reported user." />
                ) : (
                  <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
                    {notes.map((entry) => (
                      <div className="history-entry" key={entry.id}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                          {entry.actor ? personName(entry.actor) : 'System'}
                          {entry.actor?.role ? <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}> ({entry.actor.role})</span> : null}
                        </div>
                        <div style={{ fontSize: '0.84rem', marginTop: 4, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{String(entry.after?.note ?? '')}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>{formatDateTime(entry.createdAt)}</div>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={submitNote}>
                  <label htmlFor="report-note-input" className="field-label">Add a note</label>
                  <textarea
                    id="report-note-input"
                    className="field-input"
                    rows={2}
                    maxLength={1000}
                    required
                    placeholder="Internal only — never shown to the reporter or the reported user"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                  />
                  <button type="submit" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} disabled={noteBusy || !noteText.trim()}>
                    {noteBusy ? 'Adding…' : 'Add Note'}
                  </button>
                  {noteError ? <div className="alert-error" role="alert" style={{ marginTop: 8 }}>{noteError}</div> : null}
                </form>
              </div>

              <div>
                <div className="kicker-label" style={{ marginBottom: 8 }}>Action History</div>
                {history.length === 0 ? (
                  <EmptyState title="No recorded actions" message="Status changes and notes will appear here once they are recorded." />
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {history.map((entry) => {
                      const detailText = historyDetail(entry);
                      return (
                        <div className="history-entry" key={entry.id}>
                          <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                            {entry.actor ? personName(entry.actor) : 'System'}{' '}
                            <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>
                              {entry.actor?.role ? `(${entry.actor.role}) · ` : ''}{entry.action}
                            </span>
                          </div>
                          {detailText ? <div style={{ fontSize: '0.8rem', marginTop: 2, overflowWrap: 'anywhere' }}>{detailText}</div> : null}
                          {entry.reason ? (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-main)', marginTop: 2 }}>Reason: {entry.reason}</div>
                          ) : null}
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{formatDateTime(entry.createdAt)}</div>
                        </div>
                      );
                    })}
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
