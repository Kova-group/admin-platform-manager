/**
 * KOVA Admin Dashboard - Reports & Ratings View
 * API-backed against kova-backend /admin/reports and /admin/reviews.
 * All API-derived strings are HTML-escaped before rendering. Backend
 * responses distinguish loading / error / empty — an error is never
 * silently rendered as an empty list.
 */

const REPORT_TAG_OPTIONS = [
  ['all', 'All Categories'],
  ['SCAM', 'Fraud / Scam'],
  ['FAKE_LISTING', 'Fake Listing'],
  ['ABUSE', 'Abuse / Harassment'],
  ['SPAM', 'Spam'],
  ['PAYMENT_ISSUES', 'Payment Issues'],
  ['UNAUTHORIZED_CHARGES', 'Unauthorized Charges'],
  ['PROPERTY_NOT_AS_DESCRIBED', 'Property Not as Described'],
  ['OTHER', 'Other'],
];

const REPORT_STATUS_OPTIONS = [
  ['all', 'All Statuses'],
  ['PENDING', 'New'],
  ['IN_REVIEW', 'Under Review'],
  ['RESOLVED', 'Resolved'],
  ['DISMISSED', 'Dismissed'],
  ['CLOSED', 'Closed'],
  ['ESCALATED', 'Escalated'],
  ['REOPENED', 'Reopened'],
];

const REPORT_STATUS_LABELS_VIEW = {
  PENDING: 'New', IN_REVIEW: 'Under Review', RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed', CLOSED: 'Closed', ESCALATED: 'Escalated', REOPENED: 'Reopened',
};

class ReportsView {
  constructor(store) {
    this.store = store;
    this.container = document.getElementById('view-reports');
    this.currentSubTab = 'reports'; // 'reports' | 'ratings'
    this.filters = { search: '', targetType: 'all', tag: 'all', status: 'all', reportedId: '' };
    this.page = 1;
    this.reportsState = { status: 'loading', items: [], total: 0, hasNext: false, error: '' };
    this.counts = { total: null, PENDING: null, IN_REVIEW: null, RESOLVED: null, DISMISSED: null, ESCALATED: null, user: null, post: null };
    this.reviewFilters = { search: '', moderationStatus: 'all', rating: 'all' };
    this.reviewsPage = 1;
    this.reviewsState = { status: 'idle', items: [], total: 0, hasNext: false, error: '' };
    this._dirty = true;
    this._dirtyReviews = true;
    this._searchTimer = null;
    this.alertsState = { status: 'idle', items: [] };
  }

  reload() {
    this._dirty = true;
    this._dirtyReviews = true;
    this.render();
  }

  personName(user) {
    if (!user) return 'Unknown';
    const full = [user.firstname, user.lastname].filter(Boolean).join(' ').trim();
    return full || user.username || 'Deleted user';
  }

  avatarHtml(user, size) {
    const name = this.personName(user);
    const pic = user && typeof user.profilePicture === 'string' ? user.profilePicture : '';
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'K';
    const style = `width:${size}px;height:${size}px;border-radius:var(--radius-full);object-fit:cover;flex-shrink:0;`;
    if (/^https:\/\//i.test(pic)) return `<img src="${escHtml(pic)}" alt="${escHtml(name)}" style="${style}" />`;
    return `<span aria-hidden="true" style="${style}display:inline-flex;align-items:center;justify-content:center;background:#e2e8f0;color:#0f172a;font-weight:700;font-size:0.7rem;">${escHtml(initials)}</span>`;
  }

  fmtDate(value) {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  async loadReports() {
    this._dirty = false;
    this.reportsState = { status: 'loading', items: [], total: 0, hasNext: false, error: '' };
    const params = new URLSearchParams({ page: String(this.page), limit: '20' });
    if (this.filters.search) params.set('search', this.filters.search);
    if (this.filters.status !== 'all') params.set('status', this.filters.status);
    if (this.filters.tag !== 'all') params.set('tag', this.filters.tag);
    if (this.filters.targetType === 'user') params.set('targetType', 'user');
    if (this.filters.targetType === 'product' || this.filters.targetType === 'property') params.set('targetType', 'post');
    if (this.filters.reportedId) params.set('reportedId', this.filters.reportedId);
    try {
      const payload = await this.store.apiFetch(`/admin/reports?${params.toString()}`);
      let items = Array.isArray(payload.data) ? payload.data : [];
      // The API filters post vs user; product vs property is post context,
      // so that split is applied to the current page client-side.
      if (this.filters.targetType === 'product') items = items.filter((r) => r.post && r.post.product && !r.post.property);
      if (this.filters.targetType === 'property') items = items.filter((r) => r.post && r.post.property && !r.post.product);
      this.reportsState = { status: 'ready', items, total: payload.total ?? items.length, hasNext: payload.hasNext === true, error: '' };
      this.loadCounts();
      this.loadAlerts();
    } catch (err) {
      this.reportsState = { status: 'error', items: [], total: 0, hasNext: false, error: err.message || 'Failed to load reports.' };
    }
    this.render();
  }

  async loadCounts() {
    const keys = [
      ['total', '/admin/reports?limit=1'],
      ['PENDING', '/admin/reports?limit=1&status=PENDING'],
      ['IN_REVIEW', '/admin/reports?limit=1&status=IN_REVIEW'],
      ['RESOLVED', '/admin/reports?limit=1&status=RESOLVED'],
      ['DISMISSED', '/admin/reports?limit=1&status=DISMISSED'],
      ['ESCALATED', '/admin/reports?limit=1&status=ESCALATED'],
      ['user', '/admin/reports?limit=1&targetType=user'],
      ['post', '/admin/reports?limit=1&targetType=post'],
    ];
    const results = await Promise.allSettled(keys.map(([, path]) => this.store.apiFetch(path)));
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') this.counts[keys[i][0]] = r.value.total ?? 0;
    });
    if (this.currentSubTab === 'reports') this.render();
  }

  // Threshold alerts (#7): reported users at/above the open-report threshold.
  // Derived server-side at read time; clicking an alert filters the inbox.
  // Results live in render state so concurrent re-renders (counts, filters)
  // cannot wipe the chips.
  async loadAlerts() {
    this.alertsState = { status: 'loading', items: [] };
    try {
      const payload = await this.store.apiFetch('/admin/reports/alerts?threshold=5');
      this.alertsState = { status: 'ready', items: (payload.data && payload.data.alerts) || [] };
    } catch (e) {
      this.alertsState = { status: 'error', items: [] };
    }
    if (this.currentSubTab === 'reports') this.render();
  }

  alertsHtml() {
    const alerts = this.alertsState.items || [];
    if (!alerts.length) return '';
    return `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <span style="font-size:0.8rem;font-weight:700;color:#9a3412;">⚠ Repeat reports (≥5 open):</span>
        ${alerts.map((a) => `
          <button type="button" class="btn btn-outline btn-sm" data-alert-reported="${escHtml(a.reportedId)}" title="Filter reports against this user">
            ${escHtml(a.user ? a.user.name || a.user.username || a.reportedId : a.reportedId)} — ${escHtml(String(a.openReports))} open
          </button>`).join('')}
      </div>`;
  }

  async loadReviews() {
    this._dirtyReviews = false;
    this.reviewsState = { status: 'loading', items: [], total: 0, hasNext: false, error: '' };
    const params = new URLSearchParams({ page: String(this.reviewsPage), limit: '20' });
    if (this.reviewFilters.search) params.set('search', this.reviewFilters.search);
    if (this.reviewFilters.moderationStatus !== 'all') params.set('moderationStatus', this.reviewFilters.moderationStatus);
    if (this.reviewFilters.rating !== 'all') params.set('rating', this.reviewFilters.rating);
    try {
      const payload = await this.store.apiFetch(`/admin/reviews?${params.toString()}`);
      const items = Array.isArray(payload.data) ? payload.data : [];
      this.reviewsState = { status: 'ready', items, total: payload.total ?? items.length, hasNext: payload.hasNext === true, error: '' };
    } catch (err) {
      this.reviewsState = { status: 'error', items: [], total: 0, hasNext: false, error: err.message || 'Failed to load reviews.' };
    }
    this.render();
  }

  async moderateReview(reviewId, target) {
    const reason = window.prompt(
      target === 'HIDDEN'
        ? 'Reason for hiding this review (required, recorded in the audit log):'
        : 'Reason for restoring this review (optional):'
    );
    if (reason === null) return;
    const trimmed = reason.trim();
    if (target === 'HIDDEN' && trimmed.length < 3) {
      window.app.showToast('A reason of at least 3 characters is required to hide a review.', 'error');
      return;
    }
    try {
      await this.store.apiFetch(`/admin/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'PATCH',
        body: { moderationStatus: target, ...(trimmed ? { reason: trimmed } : {}) },
      });
      window.app.showToast(target === 'HIDDEN' ? 'Review hidden from public pages.' : 'Review restored.', 'success');
      this._dirtyReviews = true;
      this.loadReviews();
    } catch (err) {
      window.app.showToast(err.message || 'Moderation action failed.', 'error');
    }
  }

  statCard(title, value, sub, accent) {
    return `
      <div class="stat-card" ${accent ? `style="border-color: ${accent};"` : ''}>
        <div class="stat-card-top"><span class="stat-card-title">${escHtml(title)}</span></div>
        <div class="stat-card-value">${value === null ? '—' : escHtml(String(value))}</div>
        <div class="stat-card-footer"><span>${escHtml(sub)}</span></div>
      </div>`;
  }

  render() {
    if (!this.container) return;
    const c = this.counts;
    this.container.innerHTML = `
      <div class="page-header">
        <div class="page-title-group">
          <h1>Trust &amp; Safety Reports</h1>
          <p>Review submitted reports, investigate cases, and moderate reviews. Every action is authorised by the backend and recorded in the audit log.</p>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-secondary btn-sm" id="btn-reset-report-filters" type="button">↺ Reset Filters</button>
        </div>
      </div>

      <div class="reports-stat-grid">
        ${this.statCard('Total Reports', c.total, `${c.user ?? '—'} User • ${c.post ?? '—'} Post`)}
        ${this.statCard('New / Unreviewed', c.PENDING, 'Needs investigation')}
        ${this.statCard('Under Review', c.IN_REVIEW, 'Admin case active')}
        ${this.statCard('Resolved', c.RESOLVED, 'Action taken / closed')}
        ${this.statCard('Dismissed', c.DISMISSED, 'False claim / invalid')}
      </div>

      <div class="reports-subtabs" style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 10px;">
        <button class="btn ${this.currentSubTab === 'reports' ? 'btn-primary' : 'btn-outline'}" id="subtab-btn-reports" type="button">Incident Reports (${c.total ?? '…'})</button>
        <button class="btn ${this.currentSubTab === 'ratings' ? 'btn-primary' : 'btn-outline'}" id="subtab-btn-ratings" type="button">Ratings &amp; Review Moderation (${this.reviewsState.total || ''})</button>
      </div>

      <div id="subtab-pane-reports" style="display: ${this.currentSubTab === 'reports' ? 'block' : 'none'};">
        ${this.currentSubTab === 'reports' ? this.renderReportsPane() : ''}
      </div>
      <div id="subtab-pane-ratings" style="display: ${this.currentSubTab === 'ratings' ? 'block' : 'none'};">
        ${this.currentSubTab === 'ratings' ? this.renderRatingsPane() : ''}
      </div>
    `;
    this.attachEventListeners();

    if (this.currentSubTab === 'reports' && this._dirty) this.loadReports();
    if (this.currentSubTab === 'ratings' && this._dirtyReviews) this.loadReviews();
    if (this.currentSubTab === 'reports' && this.alertsState.status === 'idle') this.loadAlerts();
  }

  pill(label, value, count) {
    const active = this.filters.targetType === value;
    return `<button type="button" class="btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}" data-target-pill="${escHtml(value)}">${escHtml(label)} (${count === null ? '…' : escHtml(String(count))})</button>`;
  }

  renderReportsPane() {
    const state = this.reportsState;
    const f = this.filters;
    let rows;
    if (state.status === 'loading') {
      rows = `<tr><td colspan="6"><div class="empty-state"><h3>Loading reports…</h3></div></td></tr>`;
    } else if (state.status === 'error') {
      rows = `<tr><td colspan="6"><div class="empty-state"><h3>Could not load reports</h3><p>${escHtml(state.error)}</p><button class="btn btn-secondary btn-sm" id="btn-retry-reports" type="button">Retry</button></div></td></tr>`;
    } else if (!state.items.length) {
      rows = `<tr><td colspan="6"><div class="empty-state"><div class="empty-state-icon">🛡️</div><h3>No Reports Found</h3><p>No reports match your current filters.</p><button class="btn btn-secondary btn-sm" id="btn-clear-report-filters" type="button">Clear Filters</button></div></td></tr>`;
    } else {
      rows = state.items.map((r) => this.reportRow(r)).join('');
    }
    const totalPages = Math.max(1, Math.ceil((state.total || 0) / 20));
    return `
      <div id="reports-alerts">${this.alertsHtml()}</div>
      ${f.reportedId ? `<div style="margin-bottom:12px;"><span style="font-size:0.8rem;color:var(--text-muted);">Filtered to reported user </span><button type="button" class="btn btn-outline btn-sm" id="btn-clear-reported">✕ ${escHtml(f.reportedId)}</button></div>` : ''}
      <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px;">
        ${this.pill('All Targets', 'all', this.counts.total)}
        ${this.pill('User Reports', 'user', this.counts.user)}
        ${this.pill('Product Reports', 'product', this.counts.post)}
        ${this.pill('Property Listing Reports', 'property', this.counts.post)}
      </div>
      <div class="filter-bar">
        <div class="search-input-wrapper">
          <span class="search-icon-inline">🔍</span>
          <input type="text" id="report-search-input" class="search-input" placeholder="Search reason or report ID…" value="${escHtml(f.search)}" aria-label="Search reports" />
        </div>
        <label class="sr-only" for="report-filter-tag" style="position:absolute;left:-9999px;">Report category</label>
        <select id="report-filter-tag" class="select-custom">
          ${REPORT_TAG_OPTIONS.map(([v, l]) => `<option value="${escHtml(v)}" ${f.tag === v ? 'selected' : ''}>${escHtml(l)}</option>`).join('')}
        </select>
        <label class="sr-only" for="report-filter-status" style="position:absolute;left:-9999px;">Report status</label>
        <select id="report-filter-status" class="select-custom">
          ${REPORT_STATUS_OPTIONS.map(([v, l]) => `<option value="${escHtml(v)}" ${f.status === v ? 'selected' : ''}>${escHtml(l)}</option>`).join('')}
        </select>
      </div>
      <div class="dashboard-card">
        <div class="card-header">
          <div class="card-title-group">
            <h2>Submitted Reports (${state.status === 'ready' ? state.total : '…'})</h2>
            <p>Open a case to inspect the report, read investigation notes, and transition its status.</p>
          </div>
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th class="sticky-col">Reporter → Reported</th><th>Report ID &amp; Date</th><th>Target</th><th>Type &amp; Description</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;flex-wrap:wrap;gap:8px;">
          <span style="font-size:0.8rem;color:var(--text-muted);">Page ${this.page} of ${totalPages} · ${state.status === 'ready' ? state.total : 0} reports</span>
          <span style="display:flex;gap:8px;">
            <button class="btn btn-outline btn-sm" id="btn-reports-prev" type="button" ${this.page <= 1 || state.status !== 'ready' ? 'disabled' : ''}>Previous</button>
            <button class="btn btn-outline btn-sm" id="btn-reports-next" type="button" ${!state.hasNext ? 'disabled' : ''}>Next</button>
          </span>
        </div>
      </div>`;
  }

  reportRow(r) {
    const tags = Array.isArray(r.tag) ? r.tag : [];
    const postName = r.post ? ((r.post.product && r.post.product.productName) || (r.post.property && r.post.property.listingName) || 'Listing') : this.personName(r.reported);
    return `
      <tr>
        <td class="sticky-col">
          <div style="display:flex;align-items:center;gap:8px;">${this.avatarHtml(r.reporter, 26)}<span style="font-size:0.8rem;">${escHtml(this.personName(r.reporter))}</span></div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">${this.avatarHtml(r.reported, 26)}<span style="font-size:0.8rem;color:#b91c1c;">${escHtml(this.personName(r.reported))}</span></div>
        </td>
        <td><div style="font-weight:700;color:#b91c1c;font-size:0.8rem;word-break:break-all;">${escHtml(r.id)}</div><div style="font-size:0.73rem;color:#475569;">${escHtml(this.fmtDate(r.createdAt))}</div></td>
        <td><span class="status-badge">${r.targetType === 'post' ? 'Post' : 'User'}</span><div style="font-size:0.78rem;margin-top:4px;">${escHtml(postName)}</div></td>
        <td><div style="max-width:340px;"><div style="font-weight:700;font-size:0.8rem;">${escHtml(tags.join(', '))}</div><div style="font-size:0.79rem;color:#1e293b;line-height:1.45;">${escHtml(r.reason || '')}</div></div></td>
        <td><span class="status-badge status-${escHtml(String(r.status).toLowerCase())}">${escHtml(REPORT_STATUS_LABELS_VIEW[r.status] || r.status)}</span></td>
        <td><button class="btn btn-primary btn-sm" type="button" data-open-report="${escHtml(r.id)}">Review Case</button></td>
      </tr>`;
  }

  renderRatingsPane() {
    const state = this.reviewsState;
    const f = this.reviewFilters;
    let rows;
    if (state.status === 'loading') {
      rows = `<tr><td colspan="7"><div class="empty-state"><h3>Loading reviews…</h3></div></td></tr>`;
    } else if (state.status === 'error') {
      rows = `<tr><td colspan="7"><div class="empty-state"><h3>Could not load reviews</h3><p>${escHtml(state.error)}</p><button class="btn btn-secondary btn-sm" id="btn-retry-reviews" type="button">Retry</button></div></td></tr>`;
    } else if (!state.items.length) {
      rows = `<tr><td colspan="7"><div class="empty-state"><h3>No Reviews Found</h3><p>No reviews match your current filters.</p></div></td></tr>`;
    } else {
      rows = state.items.map((r) => this.reviewRow(r)).join('');
    }
    const totalPages = Math.max(1, Math.ceil((state.total || 0) / 20));
    return `
      <div class="filter-bar">
        <div class="search-input-wrapper">
          <span class="search-icon-inline">🔍</span>
          <input type="text" id="review-search-input" class="search-input" placeholder="Search comment or reviewer…" value="${escHtml(f.search)}" aria-label="Search reviews" />
        </div>
        <label class="sr-only" for="review-filter-moderation" style="position:absolute;left:-9999px;">Moderation status</label>
        <select id="review-filter-moderation" class="select-custom">
          <option value="all" ${f.moderationStatus === 'all' ? 'selected' : ''}>All Moderation Statuses</option>
          <option value="VISIBLE" ${f.moderationStatus === 'VISIBLE' ? 'selected' : ''}>Visible</option>
          <option value="HIDDEN" ${f.moderationStatus === 'HIDDEN' ? 'selected' : ''}>Hidden</option>
        </select>
        <label class="sr-only" for="review-filter-rating" style="position:absolute;left:-9999px;">Rating</label>
        <select id="review-filter-rating" class="select-custom">
          <option value="all" ${f.rating === 'all' ? 'selected' : ''}>All Ratings</option>
          ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${String(f.rating) === String(n) ? 'selected' : ''}>${n} stars</option>`).join('')}
        </select>
      </div>
      <div class="dashboard-card">
        <div class="card-header">
          <div class="card-title-group">
            <h2>Platform Reviews (${state.status === 'ready' ? state.total : '…'})</h2>
            <p>Hiding a review removes it from public pages and rating totals; the record and its audit history are preserved. Restoring reverses it.</p>
          </div>
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th class="sticky-col">Reviewer</th><th>Score</th><th>Rated</th><th>Comment</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;flex-wrap:wrap;gap:8px;">
          <span style="font-size:0.8rem;color:var(--text-muted);">Page ${this.reviewsPage} of ${totalPages} · ${state.status === 'ready' ? state.total : 0} reviews</span>
          <span style="display:flex;gap:8px;">
            <button class="btn btn-outline btn-sm" id="btn-reviews-prev" type="button" ${this.reviewsPage <= 1 || state.status !== 'ready' ? 'disabled' : ''}>Previous</button>
            <button class="btn btn-outline btn-sm" id="btn-reviews-next" type="button" ${!state.hasNext ? 'disabled' : ''}>Next</button>
          </span>
        </div>
      </div>`;
  }

  reviewRow(r) {
    const stars = [1, 2, 3, 4, 5].map((i) => (i <= Math.round(r.rating || 0) ? '★' : '☆')).join('');
    const postName = r.post ? ((r.post.product && r.post.product.productName) || (r.post.property && r.post.property.listingName) || 'Listing') : null;
    const merchantName = r.merchant && r.merchant.user ? this.personName(r.merchant.user) : 'Merchant';
    const hidden = r.moderationStatus === 'HIDDEN';
    return `
      <tr>
        <td class="sticky-col"><div style="display:flex;align-items:center;gap:8px;">${this.avatarHtml(r.reviewer, 30)}<span style="font-weight:600;font-size:0.82rem;">${escHtml(this.personName(r.reviewer))}</span></div></td>
        <td><span class="rating-stars">${stars} <strong style="color: var(--text-main);">${escHtml(String(r.rating ?? ''))}</strong></span></td>
        <td>${escHtml(postName || merchantName)}<div style="font-size:0.72rem;color:var(--text-muted);">${r.targetType === 'post' ? 'Post review' : 'Merchant review'}</div></td>
        <td><div style="font-size:0.8rem;color:var(--text-main);max-width:340px;">${escHtml(r.comment || '—')}</div></td>
        <td><span style="font-size:0.75rem;color:var(--text-subtle);">${escHtml(this.fmtDate(r.createdAt))}</span></td>
        <td><span class="status-badge status-${hidden ? 'hidden' : 'visible'}">${hidden ? 'Hidden' : 'Visible'}</span></td>
        <td>${hidden
          ? `<button class="btn btn-success btn-sm" type="button" data-review-action="VISIBLE" data-review-id="${escHtml(r.id)}">Restore</button>`
          : `<button class="btn btn-outline btn-sm" type="button" data-review-action="HIDDEN" data-review-id="${escHtml(r.id)}">Hide</button>`}</td>
      </tr>`;
  }

  attachEventListeners() {
    const q = (sel) => this.container.querySelector(sel);
    const qa = (sel) => this.container.querySelectorAll(sel);

    const btnReports = q('#subtab-btn-reports');
    const btnRatings = q('#subtab-btn-ratings');
    if (btnReports) btnReports.addEventListener('click', () => { this.currentSubTab = 'reports'; this.render(); });
    if (btnRatings) btnRatings.addEventListener('click', () => { this.currentSubTab = 'ratings'; this.render(); });

    const resetBtn = q('#btn-reset-report-filters');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      this.filters = { search: '', targetType: 'all', tag: 'all', status: 'all', reportedId: '' };
      this.page = 1;
      this._dirty = true;
      this.render();
    });

    const clearReported = q('#btn-clear-reported');
    if (clearReported) clearReported.addEventListener('click', () => {
      this.filters.reportedId = '';
      this.page = 1;
      this._dirty = true;
      this.render();
    });

    qa('[data-target-pill]').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.filters.targetType = pill.getAttribute('data-target-pill');
        this.page = 1;
        this._dirty = true;
        this.render();
      });
    });

    const searchInput = q('#report-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(this._searchTimer);
        this._searchTimer = setTimeout(() => {
          this.filters.search = e.target.value.trim();
          this.page = 1;
          this._dirty = true;
          this.render();
        }, 350);
      });
    }

    const tagSelect = q('#report-filter-tag');
    if (tagSelect) tagSelect.addEventListener('change', (e) => { this.filters.tag = e.target.value; this.page = 1; this._dirty = true; this.render(); });
    const statusSelect = q('#report-filter-status');
    if (statusSelect) statusSelect.addEventListener('change', (e) => { this.filters.status = e.target.value; this.page = 1; this._dirty = true; this.render(); });

    const prev = q('#btn-reports-prev');
    if (prev) prev.addEventListener('click', () => { if (this.page > 1) { this.page -= 1; this._dirty = true; this.render(); } });
    const next = q('#btn-reports-next');
    if (next) next.addEventListener('click', () => { this.page += 1; this._dirty = true; this.render(); });

    const retryReports = q('#btn-retry-reports');
    if (retryReports) retryReports.addEventListener('click', () => { this._dirty = true; this.render(); });
    const clearFilters = q('#btn-clear-report-filters');
    if (clearFilters) clearFilters.addEventListener('click', () => {
      this.filters = { search: '', targetType: 'all', tag: 'all', status: 'all', reportedId: '' };
      this.page = 1;
      this._dirty = true;
      this.render();
    });

    qa('[data-alert-reported]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filters.reportedId = btn.getAttribute('data-alert-reported');
        this.page = 1;
        this._dirty = true;
        this.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    qa('[data-open-report]').forEach((btn) => {
      btn.addEventListener('click', () => { if (window.reportModal) window.reportModal.open(btn.getAttribute('data-open-report')); });
    });

    const reviewSearch = q('#review-search-input');
    if (reviewSearch) {
      reviewSearch.addEventListener('input', (e) => {
        clearTimeout(this._searchTimer);
        this._searchTimer = setTimeout(() => {
          this.reviewFilters.search = e.target.value.trim();
          this.reviewsPage = 1;
          this._dirtyReviews = true;
          this.render();
        }, 350);
      });
    }
    const modSelect = q('#review-filter-moderation');
    if (modSelect) modSelect.addEventListener('change', (e) => { this.reviewFilters.moderationStatus = e.target.value; this.reviewsPage = 1; this._dirtyReviews = true; this.render(); });
    const ratingSelect = q('#review-filter-rating');
    if (ratingSelect) ratingSelect.addEventListener('change', (e) => { this.reviewFilters.rating = e.target.value; this.reviewsPage = 1; this._dirtyReviews = true; this.render(); });

    const prevReviews = q('#btn-reviews-prev');
    if (prevReviews) prevReviews.addEventListener('click', () => { if (this.reviewsPage > 1) { this.reviewsPage -= 1; this._dirtyReviews = true; this.render(); } });
    const nextReviews = q('#btn-reviews-next');
    if (nextReviews) nextReviews.addEventListener('click', () => { this.reviewsPage += 1; this._dirtyReviews = true; this.render(); });
    const retryReviews = q('#btn-retry-reviews');
    if (retryReviews) retryReviews.addEventListener('click', () => { this._dirtyReviews = true; this.render(); });

    qa('[data-review-action]').forEach((btn) => {
      btn.addEventListener('click', () => this.moderateReview(btn.getAttribute('data-review-id'), btn.getAttribute('data-review-action')));
    });
  }
}

window.ReportsView = ReportsView;
