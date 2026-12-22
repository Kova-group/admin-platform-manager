'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth, useUi } from '@/components/providers';
import { ThemeToggle } from '@/components/ThemeToggle';
import { EyeIcon, EyeOffIcon, ShieldIcon } from '@/components/Icons';

function LoginForm() {
  const { ready, token, loginRequest, loginChallenge } = useAuth();
  const { toast } = useUi();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (ready && token) router.replace('/dashboard');
  }, [ready, token, router]);

  useEffect(() => {
    if (challengeToken) codeRef.current?.focus();
  }, [challengeToken]);

  const nextPath = searchParams.get('next') || '/dashboard';

  async function onSubmitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim() || !password) {
      setError('Please provide your administrator email and password.');
      return;
    }
    setBusy(true);
    try {
      // NOTE: password is sent exactly as typed (the legacy UI trimmed it,
      // silently corrupting passwords with leading/trailing spaces).
      const result = await loginRequest(email.trim(), password, remember);
      if (result.requires2fa) {
        setChallengeToken(result.challengeToken);
        setNotice('Two-factor authentication required. Enter the code from your authenticator app.');
      } else {
        toast('Signed in successfully.', 'success');
        router.replace(nextPath.startsWith('/') ? nextPath : '/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!challengeToken) return;
    if (!code.trim()) {
      setError('Please enter your two-factor code.');
      return;
    }
    setBusy(true);
    try {
      await loginChallenge(challengeToken, code.trim(), remember);
      toast('Signed in successfully.', 'success');
      router.replace(nextPath.startsWith('/') ? nextPath : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Two-factor verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <ThemeToggle className="login-theme-toggle" />
      <div className="login-card">
        <div className="login-header">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/kova_logo.png"
            alt="KOVA Admin"
            className="login-logo"
            onError={(e) => {
              e.currentTarget.src = '/images/kova_logo.svg';
            }}
          />
          <div className="login-title-group">
            <h1>Administrator Portal</h1>
            <p>Enter your credentials to access the KOVA management dashboard</p>
          </div>
          <div className="login-badge">
            <ShieldIcon size={12} />
            <span>Verified 256-Bit TLS</span>
          </div>
        </div>

        <form className="login-form" onSubmit={challengeToken ? onVerifyCode : onSubmitCredentials} noValidate>
          {error ? (
            <div className="alert-error" role="alert">{error}</div>
          ) : notice ? (
            <div className="alert-info" role="status">{notice}</div>
          ) : null}

          {!challengeToken ? (
            <>
              <div className="login-input-group">
                <label htmlFor="login-email">Administrator Email</label>
                <div className="login-input-field">
                  <input
                    id="login-email"
                    type="email"
                    className="login-input"
                    placeholder="admin@example.com"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    data-autofocus
                  />
                </div>
              </div>

              <div className="login-input-group">
                <label htmlFor="login-password">Master Password</label>
                <div className="login-input-field">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    className="login-input"
                    style={{ paddingRight: 48 }}
                    placeholder="Enter your password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-toggle-password"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                  </button>
                </div>
              </div>

              <div className="login-row-between">
                <label className="login-checkbox-label" htmlFor="login-remember">
                  <input
                    type="checkbox"
                    id="login-remember"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    style={{ width: 18, height: 18 }}
                  />
                  <span>Remember this session</span>
                </label>
                <button
                  type="button"
                  className="login-forgot-link"
                  style={{ background: 'none', border: 'none', fontFamily: 'inherit', fontSize: 'inherit' }}
                  onClick={() => setNotice('Security note: contact KOVA Tech Ops to reset master keys. There is no self-service password reset for admin accounts.')}
                >
                  Forgot password?
                </button>
              </div>

              <button type="submit" className="login-btn-submit" disabled={busy}>
                <span>{busy ? 'Authenticating…' : 'Sign In to Dashboard'}</span>
                <span aria-hidden="true">→</span>
              </button>
            </>
          ) : (
            <>
              <div className="login-input-group">
                <label htmlFor="login-2fa-code">Two-Factor Code</label>
                <div className="login-input-field">
                  <input
                    ref={codeRef}
                    id="login-2fa-code"
                    type="text"
                    className="login-input"
                    placeholder="6-digit authenticator code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="login-btn-submit" disabled={busy}>
                <span>{busy ? 'Verifying…' : 'Verify Code'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setChallengeToken(null);
                  setCode('');
                  setNotice('');
                  setError('');
                }}
              >
                Back to sign-in
              </button>
            </>
          )}
        </form>

        <div className="login-footer-security">
          <ShieldIcon size={12} />
          <span>KOVA Internal Administration Environment</span>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="login-page" role="status" aria-label="Loading">
          <div className="skeleton" style={{ width: 380, height: 420, maxWidth: '90vw' }} />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
