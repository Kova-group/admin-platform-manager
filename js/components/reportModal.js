/**
 * KOVA Admin Dashboard - Report Details Drawer
 * API-backed: report detail, status transitions with recorded reasons,
 * internal investigation notes, and the full action history.
 * The backend is the authority for transitions and permissions; the
 * client-side transition list below only shapes the picker.
 */

const REPORT_STATUS_LABELS = {
  PENDING: 'New',
  IN_REVIEW: 'Under Review',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
};

// Mirrors ALLOWED_TRANSITIONS in kova-backend src/Admin/Reports.
const REPORT_TRANSITIONS = {
  PENDING: ['IN_REVIEW', 'ESCALATED', 'RESOLVED', 'DISMISSED'],
  IN_REVIEW: ['ESCALATED', 'RESOLVED', 'DISMISSED', 'CLOSED'],
  ESCALATED: ['IN_REVIEW', 'RESOLVED', 'DISMISSED', 'CLOSED'],
  RESOLVED: ['REOPENED'],
  DISMISSED: ['REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['IN_REVIEW', 'ESCALATED', 'RESOLVED', 'DISMISSED'],
};

class ReportModal {
  constructor(store) {
    this.store = store;
    this.drawerEl = document.getElementById('drawer-report-details');
    this.currentReportId = null;
    this._report = null;
    this.init();
  }

  init() {
    if (!this.drawerEl) return;

    this.drawerEl.addEventListener('click', (e) => {
      if (e.target === this.drawerEl || e.target.closest('.btn-close-drawer')) {
        this.close();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.drawerEl.classList.contains('active')) {
        this.close();
      }
    });

    const applyBtn = this.drawerEl.querySelector('#report-status-apply');
    if (applyBtn) applyBtn.addEventListener('click', () => this.applyStatus());

    const statusSelect = this.drawerEl.querySelector('#report-status-updater');
    if (statusSelect) {
      statusSelect.addEventListener('change', () => this.syncReasonHint());
    }

    const noteForm = this.drawerEl.querySelector('#report-note-form');
    if (noteForm) {
      noteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.addNote();
      });
    }
  }

  syncReasonHint() {
    const select = this.drawerEl.querySelector('#report-status-updater');
    const hint = this.drawerEl.querySelector('#report-reason-hint');
    if (!select || !hint) return;
    const needsReason = select.value === 'RESOLVED' || select.value === 'DISMISSED';
    hint.textContent = needsReason
      ? '(required for this transition; recorded in the audit log)'
      : '(required to resolve or dismiss; recorded in the audit log)';
  }

  showDrawerError(message) {
    const el = this.drawerEl.querySelector('#report-action-error');
    if (!el) return;
    el.textContent = message;
    el.style.display = message ? 'block' : 'none';
  }

  async loadAssignees(report) {
    const select = this.drawerEl.querySelector('#report-assignee-updater');
    if (!select) return;
    const currentId = report.assigneeId || '';
    try {
      const [admins, moderators] = await Promise.all([
        this.store.apiFetch('/admin/users?role=ADMIN&limit=50'),
        this.store.apiFetch('/admin/users?role=MODERATOR&limit=50'),
      ]);
      const merged = new Map();
      for (const list of [admins.data || [], moderators.data || []]) {
        for (const u of list) merged.set(u.id, u);
      }
      const label = (u) => `${this.personName(u)}${u.username ? ' (@' + u.username + ')' : ''} · ${u.role || ''}`;
      select.innerHTML = `<option value="">${currentId ? 'Keep current assignee' : 'Unassigned'}</option>` +
        [...merged.values()].map((u) => `<option value="${escHtml(u.id)}">${escHtml(label(u))}</option>`).join('');
      select.value = '';
    } catch (err) {
      select.innerHTML = `<option value="">Assignees unavailable</option>`;
      select.value = '';
    }
  }

  async applyStatus() {
    if (!this.currentReportId || !this._report) return;
    const select = this.drawerEl.querySelector('#report-status-updater');
    const assigneeSelect = this.drawerEl.querySelector('#report-assignee-updater');
    const reasonInput = this.drawerEl.querySelector('#report-reason-input');
    const status = select ? select.value : '';
    const assigneeId = assigneeSelect ? assigneeSelect.value : '';
    const reason = reasonInput ? reasonInput.value.trim() : '';
    const statusChanged = Boolean(status && status !== this._report.status);
    const assigneeChanged = Boolean(assigneeId && assigneeId !== (this._report.assigneeId || ''));
    if (!statusChanged && !assigneeChanged) {
      this.showDrawerError('Choose a new status and/or assignee to apply a change.');
      return;
    }
    if (statusChanged && (status === 'RESOLVED' || status === 'DISMISSED') && reason.length < 3) {
      this.showDrawerError('A reason of at least 3 characters is required to resolve or dismiss this report.');
      return;
    }
    const applyBtn = this.drawerEl.querySelector('#report-status-apply');
    if (applyBtn) applyBtn.disabled = true;
    this.showDrawerError('');
    try {
      await this.store.apiFetch(`/admin/reports/${encodeURIComponent(this.currentReportId)}`, {
        method: 'PATCH',
        body: {
          ...(statusChanged ? { status } : {}),
          ...(assigneeChanged ? { assigneeId } : {}),
          ...(reason ? { reason } : {}),
        },
      });
      window.app.showToast(statusChanged ? `Report moved to ${REPORT_STATUS_LABELS[status] || status}.` : 'Assignee updated.', 'success');
      if (reasonInput) reasonInput.value = '';
      if (window.app && typeof window.app.updateSidebarBadges === 'function') window.app.updateSidebarBadges();
      if (window.app && window.app.views && window.app.views.reports && typeof window.app.views.reports.reload === 'function') {
        window.app.views.reports.reload();
      }
      await this.open(this.currentReportId);
    } catch (err) {
      this.showDrawerError(err.message || 'Status change failed. Please retry.');
      window.app.showToast(err.message || 'Status change failed.', 'error');
    } finally {
      if (applyBtn) applyBtn.disabled = false;
    }
  }

  async addNote() {
    if (!this.currentReportId) return;
    const input = this.drawerEl.querySelector('#report-note-input');
    const errorEl = this.drawerEl.querySelector('#report-notes-error');
    const note = input ? input.value.trim() : '';
    if (!note) return;
    if (errorEl) errorEl.style.display = 'none';
    try {
      await this.store.apiFetch(`/admin/reports/${encodeURIComponent(this.currentReportId)}/notes`, {
        method: 'POST',
        body: { note },
      });
      if (input) input.value = '';
      window.app.showToast('Note added to the case history.', 'success');
      await this.open(this.currentReportId);
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = err.message || 'Could not add the note.';
        errorEl.style.display = 'block';
      }
    }
  }

  personName(user) {
    if (!user) return 'Unknown';
    const full = [user.firstname, user.lastname].filter(Boolean).join(' ').trim();
    return full || user.username || 'Deleted user';
  }

  avatarHtml(user, size, borderColor) {
    const name = this.personName(user);
    const pic = user && typeof user.profilePicture === 'string' ? user.profilePicture : '';
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'K';
    const style = `width:${size}px;height:${size}px;border-radius:var(--radius-full);object-fit:cover;border:2px solid ${borderColor};flex-shrink:0;`;
    if (/^https:\/\//i.test(pic)) {
      return `<img src="${escHtml(pic)}" alt="${escHtml(name)}" style="${style}" />`;
    }
    return `<span aria-hidden="true" style="${style}display:inline-flex;align-items:center;justify-content:center;background:#e2e8f0;color:#0f172a;font-weight:700;font-size:0.72rem;">${escHtml(initials)}</span>`;
  }

  partyCard(el, user, heading, headingColor) {
    if (!el) return;
    if (!user) {
      el.innerHTML = `<span style="color: var(--text-subtle); font-size: 0.8rem;">Not recorded</span>`;
      return;
    }
    el.innerHTML = `
      <div style="font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: ${headingColor}; margin-bottom: 10px;">${escHtml(heading)}</div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${this.avatarHtml(user, 44, headingColor === '#dc2626' ? '#ef4444' : 'var(--border-light)')}
        <div style="min-width: 0;">
          <div style="font-weight: 700; color: var(--text-main); font-size: 0.95rem;">${escHtml(this.personName(user))}</div>
          <div style="font-size: 0.75rem; color: var(--text-muted); word-break: break-word;">${user.username ? '@' + escHtml(user.username) : ''}</div>
        </div>
      </div>`;
  }

  fmtDate(value) {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  historyEntryHtml(entry) {
    const actor = entry.actor ? this.personName(entry.actor) : 'System';
    const after = entry.after && typeof entry.after === 'object' ? entry.after : {};
    const before = entry.before && typeof entry.before === 'object' ? entry.before : {};
    let detail = '';
    if (entry.action === 'report.status') {
      detail = `${escHtml(REPORT_STATUS_LABELS[before.status] || before.status || '')} → ${escHtml(REPORT_STATUS_LABELS[after.status] || after.status || '')}`;
      if (after.assigneeId) detail += ` · assigned to ${escHtml(after.assigneeId)}`;
    } else if (entry.action === 'report.assign') {
      detail = `Assignee: ${escHtml(before.assigneeId || 'none')} → ${escHtml(after.assigneeId || 'none')}`;
    } else if (entry.action === 'report.note') {
      detail = escHtml(after.note || '');
    }
    const reason = entry.reason ? `<div style="font-size: 0.78rem; color: var(--text-main); margin-top: 2px;">Reason: ${escHtml(entry.reason)}</div>` : '';
    return `
      <div style="background: #ffffff; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 10px 12px;">
        <div style="font-size: 0.76rem; font-weight: 700; color: var(--text-main);">${escHtml(actor)} <span style="font-weight: 500; color: var(--text-muted);">(${escHtml(entry.actor ? entry.actor.role || '' : '')}) · ${escHtml(entry.action)}</span></div>
        ${detail ? `<div style="font-size: 0.8rem; color: var(--text-main); margin-top: 2px;">${detail}</div>` : ''}
        ${reason}
        <div style="font-size: 0.72rem; color: var(--text-subtle); margin-top: 2px;">${escHtml(this.fmtDate(entry.createdAt))}</div>
      </div>`;
  }

  render(report, history) {
    this._report = report;
    const statusLabel = REPORT_STATUS_LABELS[report.status] || report.status;
    const tags = Array.isArray(report.tag) ? report.tag : [];

    const setText = (sel, text) => { const el = this.drawerEl.querySelector(sel); if (el) el.textContent = text; };
    setText('#report-drawer-id', `Report ${report.id}`);
    setText('#report-drawer-category', tags.join(', '));
    setText('#report-drawer-date', `Filed on ${this.fmtDate(report.createdAt)}`);
    setText('#report-drawer-type-title', tags.join(', ') || 'Report');
    setText('#report-drawer-content', report.reason || '');

    const catPill = this.drawerEl.querySelector('#report-drawer-cat-pill');
    if (catPill) catPill.textContent = `${report.targetType === 'post' ? 'Post' : 'User'} • ${tags.join(', ')}`;

    const targetBadge = this.drawerEl.querySelector('#report-drawer-targetbadge');
    if (targetBadge) {
      targetBadge.textContent = report.targetType === 'post' ? 'Post Report' : 'User Report';
    }

    const statusBadge = this.drawerEl.querySelector('#report-drawer-statusbadge');
    if (statusBadge) {
      statusBadge.className = `status-badge status-${String(report.status).toLowerCase()}`;
      statusBadge.textContent = statusLabel;
    }

    const select = this.drawerEl.querySelector('#report-status-updater');
    if (select) {
      const allowed = REPORT_TRANSITIONS[report.status] || [];
      select.innerHTML = `<option value="">Keep ${escHtml(statusLabel)}</option>` +
        allowed.map((s) => `<option value="${escHtml(s)}">${escHtml(REPORT_STATUS_LABELS[s] || s)}</option>`).join('');
      select.value = '';
    }
    const assigneeLine = this.drawerEl.querySelector('#report-assignee-current');
    if (assigneeLine) {
      assigneeLine.textContent = report.assignee
        ? `Assignee: ${this.personName(report.assignee)}${report.assignee.username ? ' (@' + report.assignee.username + ')' : ''}`
        : 'Assignee: none';
    }
    this.loadAssignees(report);
    this.syncReasonHint();
    this.showDrawerError('');

    this.partyCard(this.drawerEl.querySelector('#report-card-reporter'), report.reporter, 'Party 1: Reporter (Complainant)', 'var(--text-subtle)');
    this.partyCard(this.drawerEl.querySelector('#report-card-reported'), report.reported, report.targetType === 'post' ? 'Party 2: Reported Account (Post Owner)' : 'Party 2: Reported Account', '#dc2626');

    // Reported post context + storefront deep link + take-down/restore
    const listingBox = this.drawerEl.querySelector('#report-box-listing');
    if (listingBox) {
      const post = report.post;
      if (post) {
        const postName = (post.product && post.product.productName) || (post.property && post.property.listingName) || post.description || 'Listing';
        const username = report.reported && report.reported.username;
        const storefrontUrl = username && post.slug ? `https://${username}.kovadml.com/product/${post.slug}` : '';
        const isRemoved = post.isDeleted || post.moderationStatus === 'REMOVED';
        listingBox.style.display = 'block';
        listingBox.innerHTML = `
          <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: var(--radius-lg); padding: 14px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; flex-wrap: wrap; gap: 6px;">
              <div style="font-size: 0.74rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #92400e;">Reported Listing</div>
              <span class="status-badge">${escHtml(isRemoved ? 'Removed' : post.moderationStatus || '')}</span>
            </div>
            <div style="font-weight: 700; color: var(--text-main); font-size: 0.88rem;">${escHtml(postName)}</div>
            <div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 2px;">${escHtml(post.id)} · ${escHtml(post.status || '')} · ${escHtml(post.visibility || '')}</div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px;">
              ${storefrontUrl ? `<a class="btn btn-outline btn-sm" href="${escHtml(storefrontUrl)}" target="_blank" rel="noopener noreferrer">View Storefront</a>` : ''}
              ${isRemoved
                ? `<button type="button" class="btn btn-success btn-sm" onclick="window.app.setListingStatus('${escHtml(post.id)}', 'Active')">Restore Listing</button>`
                : `<button type="button" class="btn btn-danger btn-sm" onclick="window.app.setListingStatus('${escHtml(post.id)}', 'Inactive')">Take Down Listing</button>`}
            </div>
          </div>`;
      } else {
        listingBox.style.display = 'none';
        listingBox.innerHTML = '';
      }
    }

    const txBox = this.drawerEl.querySelector('#report-box-transaction');
    if (txBox) { txBox.style.display = 'none'; txBox.innerHTML = ''; }

    const notes = history.filter((e) => e.action === 'report.note');
    const notesList = this.drawerEl.querySelector('#report-notes-list');
    if (notesList) {
      notesList.innerHTML = notes.length
        ? notes.map((e) => this.historyEntryHtml(e)).join('')
        : `<p style="font-size: 0.8rem; color: var(--text-muted); margin: 0;">No investigation notes yet.</p>`;
    }

    const historyList = this.drawerEl.querySelector('#report-history-list');
    if (historyList) {
      historyList.innerHTML = history.length
        ? history.map((e) => this.historyEntryHtml(e)).join('')
        : `<p style="font-size: 0.8rem; color: var(--text-muted); margin: 0;">No recorded actions yet.</p>`;
    }
  }

  async open(reportId) {
    this.currentReportId = reportId;
    let report;
    let history = [];
    try {
      const [detailPayload, historyPayload] = await Promise.all([
        this.store.apiFetch(`/admin/reports/${encodeURIComponent(reportId)}`),
        this.store.apiFetch(`/admin/reports/${encodeURIComponent(reportId)}/history`),
      ]);
      report = detailPayload.data;
      history = Array.isArray(historyPayload.data) ? historyPayload.data : [];
    } catch (err) {
      window.app.showToast(err.message || 'Could not load the report.', 'error');
      this.currentReportId = null;
      return;
    }
    if (!report) return;
    this.render(report, history);
    this.drawerEl.classList.add('active');
  }

  close() {
    if (this.drawerEl) {
      this.drawerEl.classList.remove('active');
    }
    this.currentReportId = null;
    this._report = null;
  }
}

window.ReportModal = ReportModal;
