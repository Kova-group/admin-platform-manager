'use client';

import { useEffect, useState } from 'react';
import { apiFetch, qs, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon, XIcon } from '@/components/Icons';
import { formatDateTime, personName } from '@/lib/format';
import type { ConversationItem, ConversationMessage } from '@/lib/types';

const PAGE_SIZE = 20;

function MessagesModal({ conversationId, merchantName, onClose }: { conversationId: string | null; merchantName: string; onClose: () => void }) {
  const open = conversationId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);
  const [page, setPage] = useState(1);

  // Reset page when a different conversation opens (component remounts via key from parent is overkill;
  // the query key below includes the id, and we reset on open change in the parent).
  const messagesQuery = useAsyncData<Paginated<ConversationMessage>>(
    conversationId ? `conv-messages:${conversationId}:${page}` : 'off',
    async (signal) => {
      if (!conversationId) return { success: true, data: [], page: 1, limit: PAGE_SIZE, total: 0, hasNext: false } as Paginated<ConversationMessage>;
      return apiFetch<Paginated<ConversationMessage>>(
        `/admin/conversations/${encodeURIComponent(conversationId)}/messages${qs({ page, limit: PAGE_SIZE })}`,
        { signal },
      );
    },
  );

  if (!open) return null;
  const messages = messagesQuery.data?.data ?? [];
  const total = messagesQuery.data?.total ?? 0;
  const hasNext = Boolean(messagesQuery.data?.hasNext);

  return (
    <div className="modal-overlay active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Conversation messages" tabIndex={-1} style={{ maxWidth: 640 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8, gap: 10 }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Conversation with {merchantName}</h3>
            <div className="mono-id" style={{ marginTop: 2 }}>{conversationId}</div>
          </div>
          <button type="button" className="btn btn-icon btn-outline" onClick={onClose} aria-label="Close messages">
            <XIcon size={16} />
          </button>
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 12 }}>
          Viewing messages is recorded in the audit log (conversation.view).
        </p>
        {messagesQuery.isLoading ? (
          <SkeletonRows count={5} />
        ) : messagesQuery.error ? (
          <ErrorState message={messagesQuery.error} onRetry={() => messagesQuery.reload()} />
        ) : messages.length === 0 ? (
          <EmptyState title="No messages" message="This conversation has no messages yet." />
        ) : (
          <>
            <div style={{ display: 'grid', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
              {messages.map((msg) => (
                <div className="history-entry" key={msg.id}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    {personName(msg.sender)}
                    <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}> · {formatDateTime(msg.createdAt)}{msg.status ? ` · ${msg.status}` : ''}</span>
                  </div>
                  <div style={{ fontSize: '0.86rem', marginTop: 4, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {String(msg.content ?? msg.text ?? '—')}
                  </div>
                  {msg.type && msg.type !== 'TEXT' ? <div className="entity-meta">{String(msg.type)}</div> : null}
                </div>
              ))}
            </div>
            <div className="pagination-bar">
              <span>Page {page} · {total} messages (newest first)</span>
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
    </div>
  );
}

export default function ConversationsPage() {
  const { openUser, openPost } = useUi();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [selected, setSelected] = useState<{ id: string; merchantName: string } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = qs({ page, limit: PAGE_SIZE, search: search.length >= 2 ? search : undefined });

  const listQuery = useAsyncData<Paginated<ConversationItem>>(`conversations|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<ConversationItem>>(`/admin/conversations${query}`, { signal }),
  );
  const conversations = listQuery.data?.data ?? [];
  const total = listQuery.data?.total ?? 0;
  const hasNext = Boolean(listQuery.data?.hasNext);

  return (
    <section className="view-container active" aria-label="Conversations">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Conversations</h1>
          <p>Buyer–merchant message threads for support and abuse review. Admin role required; views are audited.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
        </div>
      </div>

      <div className="alert-info" role="note" style={{ marginBottom: 16 }}>
        Private communications — open only when investigating a report or support case. Every message view is written to the audit log.
      </div>

      <div className="filter-bar" role="group" aria-label="Conversation filters">
        <div className="search-input-wrapper">
          <label className="sr-only" htmlFor="conv-search-input">Search message content</label>
          <input id="conv-search-input" type="text" className="search-input" style={{ paddingLeft: 12 }} placeholder="Search message content (min. 2 chars)…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} autoComplete="off" />
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>Threads ({listQuery.isLoading ? '…' : total})</h2>
            <p>Most recently active first.</p>
          </div>
        </div>
        {listQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : listQuery.error ? (
          <ErrorState message={listQuery.error} onRetry={() => listQuery.reload()} />
        ) : conversations.length === 0 ? (
          <EmptyState title="No conversations" message="No threads match these filters." />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Conversations</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Listing</th>
                    <th scope="col">Buyer</th>
                    <th scope="col">Merchant</th>
                    <th scope="col">Last activity</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {conversations.map((conv) => (
                    <tr key={conv.id}>
                      <td className="sticky-col" style={{ minWidth: 180 }}>
                        {conv.postId ? (
                          <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openPost(conv.postId as string)} aria-label={`Open listing ${conv.listingName ?? conv.postId}`}>
                            <span className="entity-details">
                              <span className="entity-name">{conv.listingName ?? 'Listing'}</span>
                              <span className="mono-id">{conv.id}</span>
                            </span>
                          </button>
                        ) : (
                          <>
                            <div style={{ fontWeight: 700 }}>{conv.listingName ?? 'Direct conversation'}</div>
                            <div className="mono-id">{conv.id}</div>
                          </>
                        )}
                      </td>
                      <td>
                        <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openUser(conv.userId)} aria-label={`View buyer ${personName(conv.user)}`}>
                          <span className="entity-details"><span className="entity-name">{personName(conv.user)}</span></span>
                        </button>
                      </td>
                      <td>
                        <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openUser(conv.merchantId)} aria-label={`View merchant ${personName(conv.merchant?.user)}`}>
                          <span className="entity-details"><span className="entity-name">{personName(conv.merchant?.user)}</span></span>
                        </button>
                      </td>
                      <td className="nowrap-cell">{formatDateTime(conv.lastMessageAt ?? conv.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setSelected({ id: conv.id, merchantName: personName(conv.merchant?.user) })}
                          aria-label={`View messages with ${personName(conv.merchant?.user)}`}
                        >
                          View messages
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} threads</span>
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

      {selected ? (
        <MessagesModal key={selected.id} conversationId={selected.id} merchantName={selected.merchantName} onClose={() => setSelected(null)} />
      ) : null}
    </section>
  );
}
