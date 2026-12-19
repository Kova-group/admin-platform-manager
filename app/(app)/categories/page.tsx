'use client';

import { useState } from 'react';
import { apiFetch, type ApiEnvelope } from '@/lib/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useUi } from '@/components/providers';
import { ErrorState, EmptyState, SkeletonRows } from '@/components/States';
import { RefreshIcon } from '@/components/Icons';
import type { CategoryFull } from '@/lib/types';

export default function CategoriesPage() {
  const { toast, bumpDataVersion } = useUi();
  const [nonce, setNonce] = useState(0);

  const listQuery = useAsyncData<CategoryFull[]>(`categories|${nonce}`, async (signal) => {
    const payload = await apiFetch<ApiEnvelope<CategoryFull[]>>('/admin/categories', { signal });
    return Array.isArray(payload.data) ? payload.data : [];
  });
  const categories = listQuery.data ?? [];

  // Create form
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('PRODUCT');
  const [newIsRole, setNewIsRole] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');

  // Inline edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('PRODUCT');
  const [editIsRole, setEditIsRole] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError('');
    try {
      if (!newName.trim()) throw new Error('Category name is required.');
      await apiFetch('/admin/categories', {
        method: 'POST',
        body: [{ name: newName.trim(), type: newType, isRole: newIsRole }],
      });
      toast(`Category "${newName.trim()}" created.`, 'success');
      setNewName('');
      setNewIsRole(false);
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create the category.');
    } finally {
      setCreateBusy(false);
    }
  }

  function startEdit(cat: CategoryFull) {
    setEditingId(cat.id);
    setEditName(String(cat.name ?? ''));
    setEditType(String(cat.type ?? 'PRODUCT'));
    setEditIsRole(Boolean(cat.isRole));
    setEditError('');
  }

  async function saveEdit(id: string) {
    setEditBusy(true);
    setEditError('');
    try {
      if (!editName.trim()) throw new Error('Category name is required.');
      await apiFetch(`/admin/categories/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: { name: editName.trim(), type: editType, isRole: editIsRole },
      });
      toast('Category updated.', 'success');
      setEditingId(null);
      bumpDataVersion();
      setNonce((v) => v + 1);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update the category.');
    } finally {
      setEditBusy(false);
    }
  }

  return (
    <section className="view-container active" aria-label="Categories">
      <div className="page-header">
        <div className="page-title-group">
          <h1>Categories</h1>
          <p>Marketplace listing categories for products and properties. Admin role required.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-outline" onClick={() => setNonce((v) => v + 1)}>
            <RefreshIcon size={15} /> Refresh
          </button>
        </div>
      </div>

      <form className="dashboard-card field-stack" onSubmit={createCategory} noValidate>
        <div className="card-title-group">
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>New category</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Created categories appear in listing flows and user filters immediately.</p>
        </div>
        {createError ? <div className="alert-error" role="alert">{createError}</div> : null}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 220px' }}>
            <label className="field-label" htmlFor="cat-new-name">Name</label>
            <input id="cat-new-name" type="text" className="field-input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Furniture & Decor" required />
          </div>
          <div>
            <label className="field-label" htmlFor="cat-new-type">Type</label>
            <select id="cat-new-type" className="field-input" value={newType} onChange={(e) => setNewType(e.target.value)}>
              <option value="PRODUCT">Product</option>
              <option value="PROPERTY">Property</option>
            </select>
          </div>
          <label className="login-checkbox-label" htmlFor="cat-new-role" style={{ paddingBottom: 10 }}>
            <input id="cat-new-role" type="checkbox" checked={newIsRole} onChange={(e) => setNewIsRole(e.target.checked)} style={{ width: 18, height: 18 }} />
            <span>Role category</span>
          </label>
          <button type="submit" className="btn btn-primary" disabled={createBusy}>{createBusy ? 'Creating…' : 'Create category'}</button>
        </div>
      </form>

      <div className="dashboard-card">
        <div className="card-header">
          <div className="card-title-group">
            <h2>All categories ({listQuery.isLoading ? '…' : categories.length})</h2>
            <p>Role categories pre-fill merchant onboarding. Renames apply immediately.</p>
          </div>
        </div>
        {listQuery.isLoading ? (
          <SkeletonRows count={5} />
        ) : listQuery.error ? (
          <ErrorState message={listQuery.error} onRetry={() => listQuery.reload()} />
        ) : categories.length === 0 ? (
          <EmptyState title="No categories yet" message="Create the first category with the form above." />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <caption className="sr-only">Categories</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky-col">Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Role category</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => {
                  const editing = editingId === cat.id;
                  return (
                    <tr key={cat.id}>
                      <td className="sticky-col">
                        {editing ? (
                          <input type="text" className="field-input" value={editName} onChange={(e) => setEditName(e.target.value)} aria-label={`Name for ${String(cat.name)}`} data-autofocus />
                        ) : (
                          <span style={{ fontWeight: 700 }}>{String(cat.name ?? '—')}</span>
                        )}
                      </td>
                      <td>
                        {editing ? (
                          <select className="field-input" value={editType} onChange={(e) => setEditType(e.target.value)} aria-label="Category type">
                            <option value="PRODUCT">Product</option>
                            <option value="PROPERTY">Property</option>
                          </select>
                        ) : (
                          <span className="type-badge">{String(cat.type ?? '—')}</span>
                        )}
                      </td>
                      <td>
                        {editing ? (
                          <label className="login-checkbox-label" htmlFor={`cat-role-${cat.id}`}>
                            <input id={`cat-role-${cat.id}`} type="checkbox" checked={editIsRole} onChange={(e) => setEditIsRole(e.target.checked)} style={{ width: 18, height: 18 }} />
                            <span>Role</span>
                          </label>
                        ) : cat.isRole ? (
                          <span className="status-badge status-active">Role</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {editing ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveEdit(cat.id)} disabled={editBusy}>{editBusy ? 'Saving…' : 'Save'}</button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)} disabled={editBusy}>Cancel</button>
                          </div>
                        ) : (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(cat)} aria-label={`Edit ${String(cat.name)}`}>Edit</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {editError ? <div className="alert-error" role="alert" style={{ marginTop: 12 }}>{editError}</div> : null}
          </div>
        )}
      </div>
    </section>
  );
}
