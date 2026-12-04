'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, ShieldCheck, Smartphone } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { ConfirmDialog } from './ui/confirm-dialog';

type Setup = { factorId: string; qr: string; secret: string };

/**
 * Two-step sign-in with an authenticator app (Google Authenticator, Microsoft Authenticator,
 * 1Password and the like). After the PIN, sign-in asks for the app's 6-digit code, unless the
 * browser was trusted for the day.
 */
export function AuthenticatorSettings({
  preview,
  onStatus,
}: {
  preview: boolean;
  onStatus?: (on: boolean) => void;
}) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(preview);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  useEffect(() => {
    if (preview) return;
    let active = true;
    void browserClient()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!active) return;
        const verified = data?.totp.find((factor) => factor.status === 'verified');
        setFactorId(verified?.id ?? null);
        onStatus?.(Boolean(verified));
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [preview, onStatus]);

  function reset() {
    setNotice('');
    setError('');
  }

  async function start() {
    reset();
    if (preview) {
      setNotice('Two-step sign-in is turned off in the preview.');
      return;
    }
    setBusy(true);
    try {
      const db = browserClient();
      // A set-up that was started but never finished would block a new one with the same name.
      const { data: existing } = await db.auth.mfa.listFactors();
      for (const factor of existing?.all ?? []) {
        if (factor.factor_type === 'totp' && factor.status !== 'verified')
          await db.auth.mfa.unenroll({ factorId: factor.id });
      }
      const { data, error: enrollError } = await db.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Infonits',
        issuer: 'Infonits',
      });
      if (enrollError || !data) throw enrollError ?? new Error('enroll');
      setSetup({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
      setCode('');
    } catch {
      setError('Two-step sign-in could not be started. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (!setup) return;
    reset();
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code the app shows.');
      return;
    }
    setBusy(true);
    const { error: verifyError } = await browserClient().auth.mfa.challengeAndVerify({
      factorId: setup.factorId,
      code,
    });
    setBusy(false);
    if (verifyError) {
      setCode('');
      setError('That code did not match. Check the time on your phone and try the newest code.');
      return;
    }
    setFactorId(setup.factorId);
    setSetup(null);
    onStatus?.(true);
    setNotice('Two-step sign-in is on. Sign-in now asks for a code from your app.');
  }

  async function cancelSetup() {
    if (setup) await browserClient().auth.mfa.unenroll({ factorId: setup.factorId });
    setSetup(null);
    reset();
  }

  async function turnOff() {
    setConfirmOff(false);
    if (!factorId) return;
    reset();
    setBusy(true);
    const { error: offError } = await browserClient().auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (offError) {
      setError(
        offError.code === 'insufficient_aal'
          ? 'For safety, sign out and sign in again with your code, then turn this off.'
          : 'Two-step sign-in could not be turned off. Try again in a moment.',
      );
      return;
    }
    setFactorId(null);
    onStatus?.(false);
    setNotice('Two-step sign-in is off. Sign-in asks only for your PIN.');
  }

  async function copySecret() {
    if (!setup) return;
    await navigator.clipboard.writeText(setup.secret);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="set-2fa">
      <div className="set-row">
        <div className="set-row-copy">
          <strong>
            Authenticator app{' '}
            {loaded && (
              <span className={factorId ? 'set-2fa-badge is-on' : 'set-2fa-badge'}>
                {factorId ? 'On' : 'Off'}
              </span>
            )}
          </strong>
          <p>
            {factorId
              ? 'Sign-in asks for a 6-digit code after your PIN. Trusted browsers skip it for a day.'
              : 'Add a second step: a 6-digit code from Google Authenticator, Microsoft Authenticator or a similar app.'}
          </p>
        </div>
        {!setup &&
          (factorId ? (
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => setConfirmOff(true)}
            >
              Turn off
            </button>
          ) : (
            <button
              type="button"
              className="button button-primary"
              disabled={busy || !loaded}
              onClick={() => void start()}
            >
              <Smartphone size={16} /> {busy ? 'Starting…' : 'Set up'}
            </button>
          ))}
      </div>

      {setup && (
        <form className="set-2fa-setup" onSubmit={confirm}>
          <ol>
            <li>
              <b>Scan this QR code</b> with your authenticator app.
              <img
                src={setup.qr}
                alt="QR code for the authenticator app"
                width={176}
                height={176}
              />
              <span className="set-2fa-secret">
                Can&apos;t scan? Enter this key: <code>{setup.secret}</code>
                <button type="button" onClick={() => void copySecret()}>
                  <Copy size={13} /> {copied ? 'Copied' : 'Copy'}
                </button>
              </span>
            </li>
            <li>
              <b>Type the 6-digit code</b> the app shows for Infonits.
              <span className="set-2fa-confirm">
                <input
                  className="auth-code-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  placeholder="000000"
                  aria-label="Code from the authenticator app"
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button className="button button-primary" type="submit" disabled={busy}>
                  <ShieldCheck size={16} /> {busy ? 'Checking…' : 'Turn on'}
                </button>
                <button
                  className="button button-outline"
                  type="button"
                  onClick={() => void cancelSetup()}
                >
                  Cancel
                </button>
              </span>
            </li>
          </ol>
        </form>
      )}

      {notice && (
        <p className="set-message is-ok" role="status">
          <Check size={15} /> {notice}
        </p>
      )}
      {error && (
        <p className="set-message is-error" role="alert">
          <AlertTriangle size={15} /> {error}
        </p>
      )}

      {confirmOff && (
        <ConfirmDialog
          title="Turn off two-step sign-in?"
          description="Sign-in will ask only for your PIN. Anyone who learns your PIN could then open the workspace."
          confirmLabel="Turn off"
          onConfirm={() => void turnOff()}
          onCancel={() => setConfirmOff(false)}
        />
      )}
    </div>
  );
}
