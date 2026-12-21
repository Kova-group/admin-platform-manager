'use client';

import { useEffect, useState } from 'react';
import { apiFetch, qs, type ApiEnvelope, type Paginated } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon, SearchIcon } from '@/components/Icons';
import { formatDate, personName } from '@/lib/format';
import type { CategoryFull, PostListItem } from '@/lib/types';

const PAGE_SIZE = 20;

const STATUS_OPTIONS = ['DRAFT', 'PROCESSING', 'PUBLISHED', 'SCHEDULED', 'ARCHIVED', 'DELETED', 'FAILED'];
const MODERATION_OPTIONS = ['CLEAN', 'FLAGGED', 'REPORTED', 'UNDER_REVIEW', 'REMOVED'];
const VISIBILITY_OPTIONS = ['PUBLIC', 'PRIVATE', 'SHADOW_BANNED'];

export default function PostsPage() {
  const { openPost, openUser } = useUi();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [moderationFilter, setModerationFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useAsyncData<CategoryFull[]>('post-categories', async (signal) => {
    const payload = await apiFetch<ApiEnvelope<CategoryFull[]>>('/admin/categories', { signal });
    return Array.isArray(payload.data) ? payload.data : [];
  });

  const query = qs({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    moderationStatus: moderationFilter === 'all' ? undefined : moderationFilter,
    visibility: visibilityFilter === 'all' ? undefined : visibilityFilter,
    categoryId: categoryId === 'all' ? undefined : categoryId,
  });

  const postsQuery = useAsyncData<Paginated<PostListItem>>(`posts|${query}|${nonce}`, async (signal) =>
    apiFetch<Paginated<PostListItem>>(`/admin/posts${query}`, { signal }),
  );
  const posts = postsQuery.data?.data ?? [];
  const total = postsQuery.data?.total ?? 0;
  const hasNext = Boolean(postsQuery.data?.hasNext);

  const filtersActive = searchInput || statusFilter !== 'all' || moderationFilter !== 'all' || visibilityFilter !== 'all' || categoryId !== 'all';
  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setStatusFilter('all');
    setModerationFilter('all');
    setVisibilityFilter('all');
    setCategoryId('all');
    setPage(1);
  }

  return (
    <section className="view-container active" aria-label="Listings">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Listings</h1>
          <p>Every product and property post — moderate, hide, shadow-ban, restore.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
          {filtersActive ? (
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>Reset Filters</button>
          ) : null}
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Listing filters">
        <div className="search-input-wrapper">
          <span className="search-icon-inline" aria-hidden="true"><SearchIcon size={16} /></span>
          <label className="sr-only" htmlFor="posts-search-input">Search listings</label>
          <input id="posts-search-input" type="text" className="search-input" placeholder="Search title or listing ID…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="sr-only" htmlFor="posts-filter-status">Post status</label>
          <select id="posts-filter-status" className="select-custom" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="posts-filter-moderation">Moderation status</label>
          <select id="posts-filter-moderation" className="select-custom" value={moderationFilter} onChange={(e) => { setModerationFilter(e.target.value); setPage(1); }}>
            <option value="all">All Moderation</option>
            {MODERATION_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="posts-filter-visibility">Visibility</label>
          <select id="posts-filter-visibility" className="select-custom" value={visibilityFilter} onChange={(e) => { setVisibilityFilter(e.target.value); setPage(1); }}>
            <option value="all">All Visibility</option>
            {VISIBILITY_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="posts-filter-category">Category</label>
          <select id="posts-filter-category" className="select-custom" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
            <option value="all">All Categories</option>
            {(categoriesQuery.data ?? []).map((cat) => (
              <option key={cat.id} value={cat.id}>{String(cat.name)}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>All listings ({postsQuery.isLoading ? '…' : total})</h2>
            <p>Open a listing to moderate it or inspect its seller and report counts.</p>
          </div>
        </div>
        {postsQuery.isLoading ? (
          <SkeletonRows count={6} />
        ) : postsQuery.error ? (
          <ErrorState message={postsQuery.error} onRetry={() => postsQuery.reload()} />
        ) : posts.length === 0 ? (
          <EmptyState title="No listings found" message="No listings match these filters." actionLabel={filtersActive ? 'Clear Filters' : undefined} onAction={filtersActive ? resetFilters : undefined} />
        ) : (
          <>
            <div className="table-wrapper">
              <table className="data-table">
                <caption className="sr-only">Listings</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col">Listing</th>
                    <th scope="col">Seller</th>
                    <th scope="col">Category</th>
                    <th scope="col">Status</th>
                    <th scope="col">Moderation</th>
                    <th scope="col">Visibility</th>
                    <th scope="col">Created</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {posts.map((post) => {
                    const seller = post.user?.user ?? null;
                    const sellerId = post.user?.id ?? seller?.id ?? null;
                    return (
                      <tr key={post.id}>
                        <td className="sticky-col" style={{ minWidth: 200 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem', overflowWrap: 'break-word' }}>{post.title ?? 'Untitled listing'}</div>
                          <div className="mono-id">{post.id}</div>
                          {post.listingType ? <span className="type-badge">{post.listingType}</span> : null}
                        </td>
                        <td>
                          {sellerId ? (
                            <button type="button" className="entity-cell" style={{ background: 'none', border: 'none', fontFamily: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', minHeight: 40 }} onClick={() => openUser(sellerId)} aria-label={`View seller ${personName(seller)}`}>
                              <span className="entity-details">
                                <span className="entity-name">{personName(seller)}</span>
                              </span>
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>{post.category?.name ?? '—'}</td>
                        <td><span className="status-badge status-active">{post.status}</span></td>
                        <td><span className={`status-badge ${post.moderationStatus === 'REMOVED' ? 'status-failed' : post.moderationStatus === 'CLEAN' ? 'status-completed' : 'status-review'}`}>{post.moderationStatus}</span></td>
                        <td>{post.visibility}</td>
                        <td className="nowrap-cell">{formatDate(post.createdAt)}</td>
                        <td>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => openPost(post.id)} aria-label={`View listing ${post.title ?? post.id}`}>View</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span aria-live="polite">Page {page} · {total} listings</span>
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
