'use client';

import { signIn, confirmSignIn, resetPassword, confirmResetPassword } from 'aws-amplify/auth';
import '../../lib/auth';
import { useState, useEffect } from 'react';

const fieldClass =
  'h-11 w-full rounded-control border border-line bg-page px-3 text-[15px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';
const primaryButton =
  'inline-flex h-11 w-full items-center justify-center rounded-control bg-accent text-[15px] font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60';
const linkButton =
  'text-center text-[13px] text-ink-3 transition-colors duration-150 ease-[var(--ease-out)] hover:text-ink';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [code, setCode] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    import('aws-amplify/auth').then(({ signOut }) => {
      signOut().catch(() => {});
    });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await signIn({ username: email, password });

      if (result.nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
        setNeedsNewPassword(true);
        setLoading(false);
        return;
      }

      if (!result.isSignedIn) {
        setError(`Sign-in not complete: ${result.nextStep.signInStep}`);
        setLoading(false);
        return;
      }

      window.location.href = '/admin/dashboard';
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'PasswordResetRequiredException') {
        try {
          await sendCode();
        } catch (resetErr: unknown) {
          setError(errorMessage(resetErr, 'Could not send the code'));
        }
        setLoading(false);
        return;
      }
      setError(errorMessage(err, 'Sign-in failed'));
      setLoading(false);
    }
  };

  const sendCode = async () => {
    await resetPassword({ username: email });
    setMode('reset');
    setError('');
    setInfo('We emailed you a 6-digit code');
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await sendCode();
    } catch (err: unknown) {
      setError(errorMessage(err, 'Could not send the code'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await confirmResetPassword({ username: email, confirmationCode: code, newPassword });
      setMode('login');
      setPassword('');
      setCode('');
      setNewPassword('');
      setInfo('Password updated. Sign in with the new password');
    } catch (err: unknown) {
      setError(errorMessage(err, 'Could not reset the password'));
    } finally {
      setLoading(false);
    }
  };

  const handleNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await confirmSignIn({ challengeResponse: newPassword });
      window.location.href = '/admin/dashboard';
    } catch (err: unknown) {
      setError(errorMessage(err, 'Could not set the new password'));
      setLoading(false);
    }
  };

  const backToSignIn = () => { setMode('login'); setError(''); setInfo(''); };

  const messages = (
    <>
      {info && <p className="text-[13px] text-ink-2">{info}</p>}
      {error && <p role="alert" className="text-[13px] text-negative">{error}</p>}
    </>
  );

  return (
    <div className="flex min-h-[calc(100svh-4rem)] items-center justify-center px-6 pt-16">
      <div className="w-full max-w-[400px] rounded-panel border border-line bg-card p-8">
        <img src="/images/logo/srt-logo-dark.svg" alt="" className="h-12 w-auto" />
        <h1 className="mt-5 text-xl font-medium text-ink">Admin sign in</h1>
        <p className="mt-1 text-sm text-ink-3">Spice Road Truck</p>

        <div className="mt-8">
          {mode === 'forgot' ? (
            <form onSubmit={handleForgot} className="flex flex-col gap-4">
              <p className="text-[13px] text-ink-2">Enter your email and we will send you a code to reset your password</p>
              <label className="text-sm text-ink-2">
                Email
                <input type="email" autoComplete="email" className={`${fieldClass} mt-1`} value={email}
                  onChange={(e) => setEmail(e.target.value)} required />
              </label>
              {messages}
              <button type="submit" disabled={loading} className={primaryButton}>{loading ? 'Sending' : 'Send code'}</button>
              <button type="button" className={linkButton} onClick={backToSignIn}>Back to sign in</button>
            </form>
          ) : mode === 'reset' ? (
            <form onSubmit={handleReset} className="flex flex-col gap-4">
              {messages}
              <label className="text-sm text-ink-2">
                6-digit code
                <input type="text" inputMode="numeric" autoComplete="one-time-code" className={`${fieldClass} mt-1`}
                  value={code} onChange={(e) => setCode(e.target.value.trim())} required />
              </label>
              <label className="text-sm text-ink-2">
                New password
                <input type="password" autoComplete="new-password" className={`${fieldClass} mt-1`}
                  value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
              </label>
              <button type="submit" disabled={loading} className={primaryButton}>{loading ? 'Resetting' : 'Reset password'}</button>
              <button type="button" className={linkButton} onClick={backToSignIn}>Back to sign in</button>
            </form>
          ) : !needsNewPassword ? (
            <form onSubmit={handleLogin} className="flex flex-col gap-4">
              {messages}
              <label className="text-sm text-ink-2">
                Email
                <input type="email" autoComplete="username" className={`${fieldClass} mt-1`} value={email}
                  onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label className="text-sm text-ink-2">
                Password
                <input type="password" autoComplete="current-password" className={`${fieldClass} mt-1`} value={password}
                  onChange={(e) => setPassword(e.target.value)} required />
              </label>
              <button type="submit" disabled={loading} className={primaryButton}>{loading ? 'Signing in' : 'Sign in'}</button>
              <button type="button" className={linkButton} onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}>
                Forgot password
              </button>
            </form>
          ) : (
            <form onSubmit={handleNewPassword} className="flex flex-col gap-4">
              <p className="text-[13px] text-ink-2">Set a new password to continue</p>
              <label className="text-sm text-ink-2">
                New password
                <input type="password" autoComplete="new-password" className={`${fieldClass} mt-1`} value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)} required />
              </label>
              {error && <p role="alert" className="text-[13px] text-negative">{error}</p>}
              <button type="submit" disabled={loading} className={primaryButton}>
                {loading ? 'Setting password' : 'Set new password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
