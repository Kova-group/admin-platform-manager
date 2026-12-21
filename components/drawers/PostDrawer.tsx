'use client';

import { useState } from 'react';
import { apiFetch, type ApiEnvelope } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { useDialogLifecycle } from '@/lib/useDialog';
import { Avatar } from '@/components/Avatar';
import { ErrorState, SkeletonRows } from '@/components/States';
import { ExternalIcon, XIcon } from '@/components/Icons';
import { formatCount, formatDateTime, personName } from '@/lib/format';
import type { PostDetail } from '@/lib/types';

const MODERATION_OPTIONS = ['CLEAN', 'FLAGGED', 'REPORTED', 'UNDER_REVIEW', 'REMOVED'] as const;
const VISIBILITY_OPTIONS = ['PUBLIC', 'PRIVATE', 'SHADOW_BANNED'] as const;

interface PostDrawerProps {
  postId: string | null;
  onClose: () => void;
}

export function PostDrawer({ postId, onClose }: PostDrawerProps) {
  const { toast, bumpDataVersion, openUser } = useUi();
  const open = postId !== null;
  const dialogRef = useDialogLifecycle(open, onClose);

  const detailQuery = useAsyncData<PostDetail>(postId ? `post:${postId}` : 'off', async (signal) => {
    if (!postId) return null as unknown as PostDetail;
    const payload = await apiFetch<ApiEnvelope<PostDetail>>(`/admin/posts/${encodeURIComponent(postId)}`, { signal });
    return payload.data;
  });
  const post = detailQuery.data;

  const [modStatus, setModStatus] = useState('');
  const [visibility, setVisibility] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState('');

  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeReason, setRemoveReason] = useState('');
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');

  const effectiveModStatus = modStatus || post?.moderationStatus || '';
  const effectiveVisibility = visibility || post?.visibility || '';

  async function applyModeration() {
    if (!post) return;
    setApplyBusy(true);
    setApplyError('');
    try {
      const body: Record<string, string> = {};
      if (effectiveModStatus && effectiveModStatus !== post.moderationStatus) body.moderationStatus = effectiveModStatus;
      if (effectiveVisibility && effectiveVisibility !== post.visibility) body.visibility = effectiveVisibility;
      if (Object.keys(body).length === 0) {
        setApplyError('Change the moderation status or visibility first.');
        setApplyBusy(false);
        return;
      }
      await apiFetch(`/admin/posts/${encodeURIComponent(post.id)}`, { method: 'PATCH', body });
      toast('Listing moderation updated.', 'success');
      setModStatus('');
      setVisibility('');
      bumpDataVersion();
      detailQuery.reload();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Update failed. Please retry.');
    } finally {
      setApplyBusy(false);
    }
  }

  async function submitRemoveRestore() {
    if (!post) return;
    setRemoveBusy(true);
    setRemoveError('');
    try {
      if (removeReason.trim().length < 3) throw new Error('A reason of at least 3 characters is required (recorded in the audit log).');
      const isRemoved = Boolean(post.isDeleted || post.moderationStatus === 'REMOVED');
      await apiFetch(`/admin/posts/${encodeURIComponent(post.id)}/${isRemoved ? 'restore' : 'remove'}`, {
        method: 'POST',
        body: { reason: removeReason.trim() },
      });
      toast(isRemoved ? 'Listing restored.' : 'Listing taken down.', isRemoved ? 'success' : 'info');
      setRemoveOpen(false);
      setRemoveReason('');
      bumpDataVersion();
      detailQuery.reload();
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setRemoveBusy(false);
    }
  }

  if (!open) return null;

  const isRemoved = Boolean(post && (post.isDeleted || post.moderationStatus === 'REMOVED'));
  const seller = post?.user?.user ?? null;
  const sellerId = post?.user?.id ?? seller?.id ?? null;
  const username = seller?.username ?? '';
  const storefrontUrl =
    post?.slug && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(username)
      ? `https://${encodeURIComponent(username)}.kovadml.com/product/${encodeURIComponent(post.slug)}`
      : '';
  const product = (post?.product ?? {}) as Record<string, unknown>;
  const property = (post?.property ?? {}) as Record<string, unknown>;

  return (
    <div className="drawer-container active overlay-stack-top" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer-content" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Listing details" tabIndex={-1}>
        <div className="drawer-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, overflowWrap: 'anywhere' }}>{post?.title ?? 'Listing'}</h2>
              {post ? (
                <>
                  <span className="type-badge">{post.listingType ?? 'Listing'}</span>
                  <span className="status-badge status-active">{post.status}</span>
                  <span className={`status-badge ${isRemoved ? 'status-failed' : 'status-review'}`}>{post.moderationStatus}</span>
                </>
              ) : null}
            </div>
            {post ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {post.visibility} · {formatDateTime(post.createdAt)}
              </div>
            ) : null}
          </div>
          <button type="button" className="btn btn-icon btn-outline btn-close-drawer" onClick={onClose} aria-label="Close listing details">
            <XIcon size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {detailQuery.isLoading ? (
            <SkeletonRows count={6} />
          ) : detailQuery.error ? (
            <ErrorState message={detailQuery.error} onRetry={() => detailQuery.reload()} />
          ) : post ? (
            <>
              <div className="info-card">
                <div className="party-heading">Seller</div>
                {seller || sellerId ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <Avatar url={seller?.profilePicture} name={personName(seller)} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{personName(seller)}</div>
                      {username ? <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>@{username}</div> : null}
                    </div>
                    {sellerId ? (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openUser(sellerId)}>View Profile</button>
                    ) : null}
                  </div>
                ) : (
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Not recorded</span>
                )}
              </div>

              <div className="info-card" style={{ display: 'grid', gap: 8, fontSize: '0.84rem' }}>
                <div className="mono-id">{post.id}</div>
                <div>Category: {post.category?.name ?? '—'}</div>
                <div>Location: {post.location?.formattedName ?? '—'}</div>
                {post.listingType === 'PRODUCT' ? (
                  <>
                    {product.productPrice != null ? <div>Price: ₦{String(product.productPrice)}</div> : null}
                    {product.quantityAvailable != null ? <div>Quantity available: {String(product.quantityAvailable)}</div> : null}
                    {product.productCondition != null ? <div>Condition: {String(product.productCondition)}</div> : null}
                  </>
                ) : (
                  <>
                    {property.rent != null ? <div>Rent: ₦{String(property.rent)}</div> : null}
                    {property.listingType != null ? <div>Type: {String(property.listingType)}</div> : null}
                  </>
                )}
                {post._count ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                    {formatCount(post._count.reports)} reports · {formatCount(post._count.reviews)} reviews · {formatCount(post._count.saves)} saves · {formatCount(post._count.views)} views
                  </div>
                ) : null}
                {post.description ? (
                  <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'var(--text-muted)' }}>{post.description}</p>
                ) : null}
                {storefrontUrl ? (
                  <div>
                    <a className="btn btn-outline btn-sm" href={storefrontUrl} target="_blank" rel="noopener noreferrer">
                      View Storefront <ExternalIcon size={14} />
                    </a>
                  </div>
                ) : null}
              </div>

              <div className="info-card">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div className="kicker-label">Moderation</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Moderation status and visibility (audited)</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <label className="sr-only" htmlFor="post-mod-status">Moderation status</label>
                    <select id="post-mod-status" className="select-custom" value={effectiveModStatus} onChange={(e) => setModStatus(e.target.value)} style={{ minWidth: 160 }}>
                      {MODERATION_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <label className="sr-only" htmlFor="post-visibility">Visibility</label>
                    <select id="post-visibility" className="select-custom" value={effectiveVisibility} onChange={(e) => setVisibility(e.target.value)} style={{ minWidth: 150 }}>
                      {VISIBILITY_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void applyModeration()} disabled={applyBusy}>
                      {applyBusy ? 'Applying…' : 'Apply'}
                    </button>
                  </div>
                </div>
                {applyError ? <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{applyError}</div> : null}
                <div style={{ marginTop: 12 }}>
                  {isRemoved ? (
                    <button type="button" className="btn btn-success btn-sm" aria-expanded={removeOpen} onClick={() => setRemoveOpen((v) => !v)}>Restore Listing</button>
                  ) : (
                    <button type="button" className="btn btn-danger btn-sm" aria-expanded={removeOpen} onClick={() => setRemoveOpen((v) => !v)}>Take Down Listing</button>
                  )}
                  {removeOpen ? (
                    <div className="inline-action" role="group" aria-label={isRemoved ? 'Restore listing' : 'Take down listing'}>
                      <input
                        type="text"
                        className="field-input"
                        value={removeReason}
                        onChange={(e) => setRemoveReason(e.target.value)}
                        placeholder="Reason (min. 3 characters, audited)"
                        aria-label="Reason"
                        data-autofocus
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void submitRemoveRestore()} disabled={removeBusy}>
                        {removeBusy ? 'Working…' : isRemoved ? 'Confirm restore' : 'Confirm take down'}
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRemoveOpen(false)} disabled={removeBusy}>Cancel</button>
                    </div>
                  ) : null}
                  {removeError ? <div className="alert-error" role="alert" style={{ marginTop: 10 }}>{removeError}</div> : null}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
