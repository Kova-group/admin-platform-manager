/**
 * KOVA Admin Dashboard - Login View Controller
 * Clean, minimalist white-mode authentication page with 1-click demo access,
 * password visibility toggle, session persistence, and error feedback.
 */

class LoginView {
  constructor(store) {
    this.store = store;
    this.container = document.getElementById('login-container');
    this._challengeToken = null;
    this.init();
  }

  init() {
    if (!this.container) return;
    this.render();
    this.attachEventListeners();
  }

  render() {
    this.container.innerHTML = `
      <div class="login-card">
        <!-- Brand Header -->
        <div class="login-header">
          <img src="assets/images/kova_logo.png" alt="KOVA Admin" class="login-logo" onerror="this.src='assets/images/kova_logo.svg'" />
          <div class="login-title-group">
            <h1>Administrator Portal</h1>
            <p>Enter your credentials to access the KOVA management dashboard</p>
          </div>
          <div class="login-badge">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
            <span>Verified 256-Bit TLS</span>
          </div>
        </div>

        <!-- Login Form -->
        <form id="admin-login-form" class="login-form">
          <div id="login-error-alert" style="display: none; padding: 10px 14px; background: #fef2f2; border: 1px solid #fecaca; border-radius: var(--radius-sm); font-size: 0.8rem; color: #dc2626;"></div>

          <div class="login-input-group">
            <label for="login-email">Administrator Email</label>
            <div class="login-input-field">
              <input type="email" id="login-email" class="login-input" placeholder="admin@example.com" required autocomplete="username" />
            </div>
          </div>

          <div class="login-input-group">
            <label for="login-password">Master Password</label>
            <div class="login-input-field">
              <input type="password" id="login-password" class="login-input" placeholder="Enter your password" required autocomplete="current-password" />
              <button type="button" id="btn-toggle-login-pwd" class="btn-toggle-password" aria-label="Toggle password visibility">
                👁️
              </button>
            </div>
          </div>

          <div class="login-row-between">
            <label class="login-checkbox-label">
              <input type="checkbox" id="login-remember" checked />
              <span>Remember this session</span>
            </label>
            <span class="login-forgot-link" onclick="window.app.showToast('Security note: Contact KOVA Tech Ops to reset master keys.', 'info')">
              Forgot password?
            </span>
          </div>

          <div id="login-2fa-block" style="display: none;">
            <div class="login-input-group">
              <label for="login-2fa-code">Two-Factor Code</label>
              <div class="login-input-field">
                <input type="text" id="login-2fa-code" class="login-input" placeholder="6-digit authenticator code" inputmode="numeric" autocomplete="one-time-code" />
              </div>
            </div>
            <button type="button" id="btn-2fa-verify" class="login-btn-submit">
              <span>Verify Code</span>
            </button>
          </div>

          <button type="submit" id="btn-login-submit" class="login-btn-submit">
            <span>Sign In to Dashboard</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </button>
        </form>

        <div class="login-footer-security">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
          <span>KOVA Internal Administration Environment v2.4</span>
        </div>
      </div>
    `;
  }

  attachEventListeners() {
    const form = this.container.querySelector('#admin-login-form');
    const emailInput = this.container.querySelector('#login-email');
    const pwdInput = this.container.querySelector('#login-password');
    const togglePwdBtn = this.container.querySelector('#btn-toggle-login-pwd');
    const errorAlert = this.container.querySelector('#login-error-alert');

    // Toggle password reveal
    if (togglePwdBtn && pwdInput) {
      togglePwdBtn.addEventListener('click', () => {
        const isPwd = pwdInput.type === 'password';
        pwdInput.type = isPwd ? 'text' : 'password';
        togglePwdBtn.textContent = isPwd ? '🔒' : '👁️';
      });
    }

    const showError = (message) => {
      if (errorAlert) {
        errorAlert.textContent = message;
        errorAlert.style.display = 'block';
      }
    };

    const onLoginSuccess = () => {
      this.hide();
      window.app.showToast('Signed in successfully.', 'success');
      window.app.navigateTo('dashboard');
    };

    // 2FA second step (shown when the backend requires a TOTP code)
    const twoFaBlock = this.container.querySelector('#login-2fa-block');
    const twoFaInput = this.container.querySelector('#login-2fa-code');
    const verifyBtn = this.container.querySelector('#btn-2fa-verify');
    if (verifyBtn) {
      verifyBtn.addEventListener('click', async () => {
        const code = twoFaInput ? twoFaInput.value.trim() : '';
        if (!code) { showError('Please enter your two-factor code.'); return; }
        verifyBtn.disabled = true;
        try {
          await this.store.loginChallenge(this._challengeToken, code);
          onLoginSuccess();
        } catch (err) {
          showError(err.message || 'Two-factor verification failed.');
        } finally {
          verifyBtn.disabled = false;
        }
      });
    }

    // Form submit (real backend authentication)
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = emailInput.value.trim();
        const pwd = pwdInput.value.trim();
        if (!email || !pwd) { showError('Please provide administrator email and password.'); return; }

        const submitBtn = form.querySelector('#btn-login-submit');
        const originalHtml = submitBtn.innerHTML;
        submitBtn.innerHTML = '<span>Authenticating...</span>';
        submitBtn.disabled = true;
        try {
          const res = await this.store.login(email, pwd);
          if (res.requires2fa) {
            this._challengeToken = res.challengeToken;
            if (twoFaBlock) twoFaBlock.style.display = 'block';
            showError('Two-factor authentication required. Enter the code from your authenticator app.');
            if (twoFaInput) twoFaInput.focus();
          } else {
            onLoginSuccess();
          }
        } catch (err) {
          showError(err.message || 'Sign-in failed. Please try again.');
        } finally {
          submitBtn.innerHTML = originalHtml;
          submitBtn.disabled = false;
        }
      });
    }
  }

  show() {
    if (this.container) {
      this.container.classList.add('active');
      document.body.style.overflow = 'hidden';
    }
  }

  hide() {
    if (this.container) {
      this.container.classList.remove('active');
      document.body.style.overflow = '';
    }
  }
}
