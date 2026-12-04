'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { isSixDigitPin, normalizeEmail, pinCredential } from '@/lib/auth';
import { clearLocalWorkspace } from '@/lib/local-workspace-storage';
import { Button } from './ui/button';

type AuthStep = 'login' | 'complete' | 'verify';
const rememberedEmailKey = 'infonits-finance-login-email';

export function AuthForm({
  configured,
  initialError,
  complete = false,
  verify = false,
}: {
  configured: boolean;
  initialError?: string;
  complete?: boolean;
  /** Signed in with the PIN, but the authenticator code is still needed. */
  verify?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [credential, setCredential] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showCredential, setShowCredential] = useState(false);
  const [error, setError] = useState(
    initialError === 'membership'
      ? 'Your account has no active workspace membership. Contact the workspace administrator.'
      : initialError === 'session-expired'
        ? 'For your security, your 2-hour session ended. Sign in again to continue.'
        : initialError === 'idle'
          ? 'The workspace was locked after a period of inactivity. Sign in again to continue.'
          : initialError
            ? 'This secure link could not be verified. Request a new PIN link.'
            : '',
  );
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<AuthStep>(complete ? 'complete' : verify ? 'verify' : 'login');
  const [code, setCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    const remembered = window.localStorage.getItem(rememberedEmailKey);
    if (remembered) setEmail(remembered);
  }, []);

  // Anyone reaching the sign-in page without a session must not find the last
  // person's workspace still stored in this browser.
  useEffect(() => {
    if (!configured) return;
    void browserClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!data.user) clearLocalWorkspace();
      });
  }, [configured]);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accountSetupFromUrl = ['invite', 'recovery'].includes(params.get('type') ?? '');
    const db = browserClient();
    const finishAccountSetup = (hasUser: boolean) => {
      if (!active) return;
      setSessionReady(hasUser);
      if (hasUser && accountSetupFromUrl) {
        setStep('complete');
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    void db.auth.getUser().then(({ data }) => finishAccountSetup(!!data.user));
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => finishAccountSetup(!!session?.user));
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  async function sendPinLink() {
    setError('');
    setNotice('');
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      setError('Enter your email address first.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await browserClient().auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/auth/complete`,
      });
      if (error) throw error;
      window.localStorage.setItem(rememberedEmailKey, normalizedEmail);
      setNotice('Check your email for a secure link to create a new 6-digit PIN.');
    } catch {
      setError('The PIN email could not be sent right now. Wait a moment and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!configured) throw new Error('Supabase is not connected yet.');
      const db = browserClient();
      if (step === 'login') {
        const normalizedEmail = normalizeEmail(email);
        if (!isSixDigitPin(credential)) {
          throw new Error('Enter your 6-digit PIN.');
        }
        const password = await pinCredential(normalizedEmail, credential);
        const { error } = await db.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) {
          throw new Error('Email or PIN is incorrect. You can reset the PIN below.');
        }
        window.localStorage.setItem(rememberedEmailKey, normalizedEmail);
        setSessionReady(true);
        const {
          data: { user },
        } = await db.auth.getUser();
        const { data: profile } = await db
          .from('profiles')
          .select('active')
          .eq('id', user!.id)
          .single();
        if (!profile?.active) {
          await db.auth.signOut();
          throw new Error(
            'Your account has no active workspace membership. Contact the administrator.',
          );
        }
        // An authenticator app is set up and this browser is not trusted: ask for the code.
        const check = await fetch('/api/auth/trusted-device', { cache: 'no-store' });
        const { needed } = (await check.json()) as { needed?: boolean };
        if (needed) {
          setCredential('');
          setCode('');
          setStep('verify');
          return;
        }
      } else if (step === 'verify') {
        if (!/^\d{6}$/.test(code))
          throw new Error('Enter the 6-digit code from your authenticator app.');
        const { data: factors, error: factorError } = await db.auth.mfa.listFactors();
        const factor = factors?.totp.find((item) => item.status === 'verified');
        if (factorError || !factor) {
          throw new Error('Your sign-in expired. Sign in again with your email and PIN.');
        }
        const { error } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
        if (error) {
          setCode('');
          throw new Error('That code is not right or has expired. Try the newest code in the app.');
        }
        if (trustDevice) {
          await fetch('/api/auth/trusted-device', { method: 'POST' }).catch(() => undefined);
        }
      } else if (step === 'complete') {
        if (!isSixDigitPin(credential)) throw new Error('Choose exactly 6 numbers for your PIN.');
        if (credential !== confirmPin) throw new Error('The two PIN entries do not match.');
        const {
          data: { user },
        } = await db.auth.getUser();
        if (!user?.email) throw new Error('Your recovery session expired. Request a new PIN link.');
        const password = await pinCredential(user.email, credential);
        const { error } = await db.auth.updateUser({ password });
        if (error) {
          throw new Error(
            error.message.toLowerCase().includes('session')
              ? 'Your recovery session expired. Request a new PIN link.'
              : 'Unable to save this PIN right now. Wait a moment and try again.',
          );
        }
      }
      router.push('/local');
      router.refresh();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title =
    step === 'complete'
      ? 'Create your PIN'
      : step === 'verify'
        ? 'Enter your code'
        : 'Welcome back';
  const description =
    step === 'complete'
      ? 'Choose six numbers you can enter quickly on any device.'
      : step === 'verify'
        ? 'Open your authenticator app and type the 6-digit code for Infonits.'
        : 'Use your email and 6-digit PIN to open your workspace.';

  return (
    <div className="auth-glass-page">
      <main className="auth-glass-card">
        <img
          className="auth-glass-logo"
          src="/infonits-logo.png"
          alt="Infonits"
          width={128}
          height={30}
        />
        <h1>{title}</h1>
        <p className="auth-glass-lead">{description}</p>

        {!configured && (
          <div className="notice">
            <ShieldCheck size={18} />
            <span>Connect Supabase to enable secure sign-in.</span>
          </div>
        )}

        <form onSubmit={submit}>
          {step === 'login' && (
            <>
              <label className="field auth-icon-field">
                <span>Email address</span>
                <span className="auth-input-wrap">
                  <Mail size={17} aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@infonits.io"
                    required
                  />
                </span>
              </label>
              <label className="field auth-icon-field">
                <span>6-digit PIN</span>
                <span className="auth-input-wrap">
                  <KeyRound size={17} aria-hidden="true" />
                  <input
                    type={showCredential ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="current-password"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={credential}
                    onChange={(event) =>
                      setCredential(event.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="••••••"
                    required
                  />
                  <button
                    className="auth-reveal"
                    type="button"
                    aria-label={showCredential ? 'Hide credential' : 'Show credential'}
                    onClick={() => setShowCredential((value) => !value)}
                  >
                    {showCredential ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </label>
              <div className="auth-login-options">
                <button type="button" onClick={() => void sendPinLink()} disabled={busy}>
                  Set or reset PIN
                </button>
              </div>
            </>
          )}

          {step === 'complete' && (
            <div className="auth-pin-grid">
              <label className="field">
                <span>New 6-digit PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  value={credential}
                  onChange={(event) =>
                    setCredential(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="••••••"
                  required
                />
              </label>
              <label className="field">
                <span>Confirm PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  value={confirmPin}
                  onChange={(event) =>
                    setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="••••••"
                  required
                />
              </label>
            </div>
          )}

          {step === 'verify' && (
            <>
              <label className="field auth-icon-field">
                <span>Authenticator code</span>
                <span className="auth-input-wrap">
                  <Smartphone size={17} aria-hidden="true" />
                  <input
                    className="auth-code-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    autoFocus
                    required
                  />
                </span>
              </label>
              <label className="auth-trust">
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(event) => setTrustDevice(event.target.checked)}
                />
                <span>
                  <b>Trust this device for 1 day</b>
                  <small>Skip the code on this browser until the same time tomorrow.</small>
                </span>
              </label>
            </>
          )}

          {notice && (
            <p className="auth-success" role="status">
              <CheckCircle2 size={17} />
              {notice}
            </p>
          )}
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}

          <Button className="auth-submit" type="submit" disabled={busy || !configured}>
            {busy ? <LoaderCircle size={17} className="spin" /> : null}
            {step === 'login'
              ? 'Open workspace'
              : step === 'verify'
                ? 'Verify & open workspace'
                : 'Save PIN & continue'}
            <ArrowRight size={16} />
          </Button>
        </form>

        {(sessionReady || step === 'verify') && (
          <button
            className="text-link"
            onClick={async () => {
              await browserClient().auth.signOut();
              clearLocalWorkspace();
              setStep('login');
              setCode('');
              setSessionReady(false);
            }}
          >
            Sign out and use another account
          </button>
        )}
      </main>
      <footer className="auth-glass-footer">
        <ShieldCheck size={13} /> Private workspace · Session ends after 2 hours
        <Link href="https://infonits.io/" target="_blank" rel="noreferrer">
          infonits.io <ArrowUpRight size={12} />
        </Link>
      </footer>
    </div>
  );
}
