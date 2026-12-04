'use client';

import { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  UsersRound,
  X,
} from 'lucide-react';
import { isSixDigitPin, pinCredential } from '@/lib/auth';
import { maximumSessionAgeMs, sessionExpiresAt } from '@/lib/session-security';
import { browserClient } from '@/lib/supabase/browser';
import { ConfirmDialog } from './ui/confirm-dialog';
import { AuthenticatorSettings } from './authenticator-settings';

export type SettingsPreferences = {
  businessName: string;
  invoiceBankDefault: boolean;
  bankDetails: string;
  showPaymentTerms: boolean;
  paymentTerms: string;
  notificationsEnabled: boolean;
  invoiceReminderDays: number;
  renewalReminderDays: number;
  eventReminderDays: number;
  idleLockMinutes: number;
};

type TabId = 'general' | 'appearance' | 'invoices' | 'reminders' | 'team' | 'security';

const tabs: Array<{ id: TabId; label: string; hint: string; icon: typeof Building2 }> = [
  { id: 'general', label: 'General', hint: 'Business profile', icon: Building2 },
  { id: 'appearance', label: 'Appearance', hint: 'Light or dark', icon: Palette },
  { id: 'invoices', label: 'Invoices', hint: 'Document defaults', icon: FileText },
  { id: 'reminders', label: 'Reminders', hint: 'Bell and attention', icon: Bell },
  { id: 'team', label: 'Team & access', hint: 'Users and roles', icon: UsersRound },
  { id: 'security', label: 'Security', hint: 'Sign-in and sessions', icon: ShieldCheck },
];

const tabStorageKey = 'infonits-settings-tab';
export const idleLockOptions = [0, 5, 15, 30, 60];
const idleActivityKey = 'infonits-last-activity';

function readSavedTab(): TabId {
  try {
    const saved = window.localStorage.getItem(tabStorageKey);
    return tabs.some((tab) => tab.id === saved) ? (saved as TabId) : 'general';
  } catch {
    return 'general';
  }
}

export function WorkspaceSettingsPage({
  preferences,
  onChange,
  counts,
  preview,
  teamPanel,
  theme,
  onThemeChange,
  onClose,
}: {
  preferences: SettingsPreferences;
  onChange: (update: (current: SettingsPreferences) => SettingsPreferences) => void;
  counts: { clients: number; projects: number; expenses: number };
  preview: boolean;
  teamPanel: React.ReactNode;
  theme?: 'light' | 'dark';
  onThemeChange?: (theme: 'light' | 'dark') => void;
  /** Set when the settings open as a popup. */
  onClose?: () => void;
}) {
  const [tab, setTab] = useState<TabId>('general');
  const update = <K extends keyof SettingsPreferences>(key: K, value: SettingsPreferences[K]) =>
    onChange((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    const saved = readSavedTab();
    if (saved !== 'general') setTab(saved);
  }, []);

  function selectTab(next: TabId) {
    setTab(next);
    document
      .getElementById(`settings-tab-${next}`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    try {
      window.localStorage.setItem(tabStorageKey, next);
    } catch {
      // Remembering the tab is only a convenience.
    }
  }

  function onTabKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = {
      ArrowDown: 1,
      ArrowRight: 1,
      ArrowUp: -1,
      ArrowLeft: -1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[(index + keys[event.key] + tabs.length) % tabs.length];
    selectTab(next.id);
    document.getElementById(`settings-tab-${next.id}`)?.focus();
  }

  return (
    <div className={onClose ? 'set-layout is-popup' : 'set-layout'}>
      <nav className="set-nav" aria-label="Settings sections">
        {onClose && <p className="set-nav-title">Settings</p>}
        <div role="tablist" aria-orientation="vertical" className="set-tabs">
          {tabs.map((item, index) => {
            const Icon = item.icon;
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                id={`settings-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`settings-panel-${item.id}`}
                tabIndex={selected ? 0 : -1}
                className={selected ? 'set-tab is-active' : 'set-tab'}
                onClick={() => selectTab(item.id)}
                onKeyDown={(event) => onTabKey(event, index)}
              >
                <span className="set-tab-icon">
                  <Icon size={17} />
                </span>
                <span className="set-tab-copy">
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </button>
            );
          })}
        </div>
        <p className="set-saved">
          <CheckCircle2 size={15} /> Changes save automatically
        </p>
      </nav>

      <div
        className="set-panel"
        role="tabpanel"
        id={`settings-panel-${tab}`}
        aria-labelledby={`settings-tab-${tab}`}
      >
        {onClose && (
          <header className="set-popup-head">
            <h2>{tabs.find((item) => item.id === tab)?.label}</h2>
            <button type="button" aria-label="Close settings" onClick={onClose}>
              <X size={18} />
            </button>
          </header>
        )}
        {tab === 'appearance' && (
          <SettingsCard title="Theme" description="Choose how the workspace looks on this device.">
            <div className="set-theme-options" role="radiogroup" aria-label="Theme">
              {(
                [
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={theme === id}
                  className={`set-theme-option is-${id}${theme === id ? ' is-active' : ''}`}
                  onClick={() => onThemeChange?.(id)}
                >
                  <span className="set-theme-preview" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="set-theme-label">
                    <Icon size={15} /> {label}
                    {theme === id && <Check size={15} className="set-theme-check" />}
                  </span>
                </button>
              ))}
            </div>
          </SettingsCard>
        )}
        {tab === 'general' && (
          <>
            <SettingsCard
              title="Business profile"
              description="Your business name appears on invoices, quotations and letters."
            >
              <Field label="Business name">
                <input
                  value={preferences.businessName}
                  maxLength={120}
                  onChange={(event) => update('businessName', event.target.value)}
                />
              </Field>
            </SettingsCard>
            <SettingsCard title="Workspace" description="What this workspace holds right now.">
              <dl className="set-stats">
                <div>
                  <dt>Clients</dt>
                  <dd>{counts.clients}</dd>
                </div>
                <div>
                  <dt>Projects</dt>
                  <dd>{counts.projects}</dd>
                </div>
                <div>
                  <dt>Expenses</dt>
                  <dd>{counts.expenses}</dd>
                </div>
              </dl>
            </SettingsCard>
          </>
        )}

        {tab === 'invoices' && (
          <SettingsCard
            title="Invoice defaults"
            description="New invoices start with these choices. You can still change each invoice."
          >
            <SwitchRow
              title="Bank details"
              description="Print your bank account on new invoices."
              checked={preferences.invoiceBankDefault}
              onChange={(value) => update('invoiceBankDefault', value)}
            />
            {preferences.invoiceBankDefault && (
              <Field label="Bank details" nested>
                <textarea
                  rows={4}
                  maxLength={600}
                  value={preferences.bankDetails}
                  onChange={(event) => update('bankDetails', event.target.value)}
                  placeholder={'Bank name\nAccount name\nAccount number / SWIFT'}
                />
              </Field>
            )}
            <SwitchRow
              title="Payment terms"
              description="Add a payment terms note under the totals."
              checked={preferences.showPaymentTerms}
              onChange={(value) => update('showPaymentTerms', value)}
            />
            {preferences.showPaymentTerms && (
              <Field label="Payment terms" nested>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={preferences.paymentTerms}
                  onChange={(event) => update('paymentTerms', event.target.value)}
                />
              </Field>
            )}
          </SettingsCard>
        )}

        {tab === 'reminders' && (
          <SettingsCard
            title="Reminders"
            description="Choose when items appear in the bell and the Attention page."
          >
            <SwitchRow
              title="Workspace reminders"
              description="Show due invoices, renewals and calendar items before they are due."
              checked={preferences.notificationsEnabled}
              onChange={(value) => update('notificationsEnabled', value)}
            />
            <div className={preferences.notificationsEnabled ? '' : 'set-disabled'}>
              <ChoiceRow
                title="Invoices"
                description="Before an invoice is due"
                options={[3, 7, 14]}
                unit="day"
                value={preferences.invoiceReminderDays}
                disabled={!preferences.notificationsEnabled}
                onChange={(value) => update('invoiceReminderDays', value)}
              />
              <ChoiceRow
                title="Renewals"
                description="Before a domain or hosting renewal"
                options={[14, 30, 60]}
                unit="day"
                value={preferences.renewalReminderDays}
                disabled={!preferences.notificationsEnabled}
                onChange={(value) => update('renewalReminderDays', value)}
              />
              <ChoiceRow
                title="Calendar"
                description="Before a meeting or task"
                options={[1, 3, 7]}
                unit="day"
                value={preferences.eventReminderDays}
                disabled={!preferences.notificationsEnabled}
                onChange={(value) => update('eventReminderDays', value)}
              />
            </div>
          </SettingsCard>
        )}

        {tab === 'team' && <div className="set-team">{teamPanel}</div>}

        {tab === 'security' && (
          <SecurityPanel
            preview={preview}
            idleLockMinutes={preferences.idleLockMinutes}
            onIdleLockChange={(value) => update('idleLockMinutes', value)}
          />
        )}
      </div>
    </div>
  );
}

function SettingsCard({
  title,
  description,
  children,
  tone,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  tone?: 'danger';
}) {
  return (
    <section className={tone ? `set-card is-${tone}` : 'set-card'}>
      <header className="set-card-head">
        <h2>{title}</h2>
        <p>{description}</p>
      </header>
      <div className="set-card-body">{children}</div>
    </section>
  );
}

function Field({
  label,
  nested,
  children,
}: {
  label: string;
  nested?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={nested ? 'set-field is-nested' : 'set-field'}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function SwitchRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="set-row">
      <div className="set-row-copy">
        <strong id={`${id}-title`}>{title}</strong>
        <p id={`${id}-text`}>{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        className="set-switch"
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function ChoiceRow({
  title,
  description,
  options,
  value,
  unit,
  disabled,
  onChange,
  format,
}: {
  title: string;
  description: string;
  options: number[];
  value: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}) {
  const id = useId();
  const label = (option: number) =>
    format ? format(option) : `${option} ${unit}${option === 1 ? '' : 's'}`;
  return (
    <div className="set-row">
      <div className="set-row-copy">
        <strong id={`${id}-title`}>{title}</strong>
        <p>{description}</p>
      </div>
      <div className="set-segment" role="radiogroup" aria-labelledby={`${id}-title`}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            disabled={disabled}
            className={value === option ? 'is-active' : ''}
            onClick={() => onChange(option)}
          >
            {label(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

function SecurityPanel({
  preview,
  idleLockMinutes,
  onIdleLockChange,
}: {
  preview: boolean;
  idleLockMinutes: number;
  onIdleLockChange: (value: number) => void;
}) {
  const [account, setAccount] = useState<{ email: string; signedInAt: string } | null>(null);
  const [secureConnection, setSecureConnection] = useState(true);
  const [pinOpen, setPinOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmGlobal, setConfirmGlobal] = useState(false);
  const [twoStep, setTwoStep] = useState<boolean | null>(null);

  useEffect(() => {
    const { protocol, hostname } = window.location;
    setSecureConnection(protocol === 'https:' || hostname === 'localhost');
    if (preview) {
      setAccount({ email: 'preview@infonits.local', signedInAt: new Date().toISOString() });
      return;
    }
    let active = true;
    void browserClient()
      .auth.getUser()
      .then(({ data }) => {
        if (active && data.user)
          setAccount({
            email: data.user.email ?? '',
            signedInAt: data.user.last_sign_in_at ?? '',
          });
      });
    return () => {
      active = false;
    };
  }, [preview]);

  const expiresAt = account ? sessionExpiresAt(account.signedInAt) : 0;
  const sessionHours = maximumSessionAgeMs / 3_600_000;

  async function changePin(event: React.FormEvent) {
    event.preventDefault();
    setNotice('');
    setError('');
    if (preview) {
      setNotice('PIN changes are turned off in the preview.');
      return;
    }
    if (!isSixDigitPin(currentPin)) {
      setError('Enter your current 6-digit PIN.');
      return;
    }
    if (!isSixDigitPin(newPin)) {
      setError('Enter exactly 6 numbers for the new PIN.');
      return;
    }
    if (
      /^(\d)\1{5}$/.test(newPin) ||
      '0123456789'.includes(newPin) ||
      '9876543210'.includes(newPin)
    ) {
      setError('Choose a PIN that is harder to guess than repeated or running numbers.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('The two PIN entries do not match.');
      return;
    }
    setBusy(true);
    try {
      const db = browserClient();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user?.email) throw new Error('Your session expired. Sign in again to change the PIN.');
      // Confirm the current PIN first, so an unattended open session cannot change it.
      const { error: verifyError } = await db.auth.signInWithPassword({
        email: user.email,
        password: await pinCredential(user.email, currentPin),
      });
      if (verifyError) throw new Error('CURRENT_PIN');
      const password = await pinCredential(user.email, newPin);
      const { error: updateError } = await db.auth.updateUser({ password });
      if (updateError) throw updateError;
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinOpen(false);
      setNotice('Your PIN was changed.');
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === 'CURRENT_PIN'
          ? 'Your current PIN is not correct.'
          : caught instanceof Error && caught.message.includes('session')
            ? caught.message
            : 'Unable to change the PIN right now. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut(scope: 'local' | 'global') {
    setConfirmGlobal(false);
    if (preview) {
      setNotice('Signing out is turned off in the preview.');
      return;
    }
    setBusy(true);
    setError('');
    const { error: signOutError } = await browserClient().auth.signOut({ scope });
    if (signOutError) {
      setError('Unable to sign out right now. Please try again.');
      setBusy(false);
      return;
    }
    window.location.assign('/login');
  }

  const checks = [
    { ok: true, label: '6-digit PIN sign-in', detail: 'Your PIN is never stored in plain text.' },
    {
      ok: twoStep !== false,
      label: twoStep === false ? 'Two-step sign-in is off' : 'Two-step sign-in',
      detail:
        twoStep === false
          ? 'Turn on the authenticator app below, so a PIN alone cannot open the workspace.'
          : 'Sign-in asks for a code from your authenticator app.',
    },
    {
      ok: true,
      label: `Sessions end after ${sessionHours} hours`,
      detail: 'You sign in again after this, on every device.',
    },
    {
      ok: idleLockMinutes > 0,
      label:
        idleLockMinutes > 0 ? `Locks after ${idleLockMinutes} minutes idle` : 'Idle lock is off',
      detail:
        idleLockMinutes > 0
          ? 'An unattended screen signs itself out.'
          : 'Turn it on below so an unattended screen signs itself out.',
    },
    {
      ok: secureConnection,
      label: secureConnection ? 'Encrypted connection' : 'Connection is not encrypted',
      detail: secureConnection
        ? 'Everything travels over HTTPS.'
        : 'Open the app from its https:// address.',
    },
    {
      ok: true,
      label: 'Members-only data',
      detail: 'Only signed-in workspace members can read or change data.',
    },
  ];
  const passed = checks.filter((check) => check.ok).length;

  return (
    <>
      <section className="set-shield" aria-label="Protection status">
        <div className="set-shield-head">
          <span
            className={passed === checks.length ? 'set-shield-icon' : 'set-shield-icon is-warn'}
          >
            <ShieldCheck size={24} />
          </span>
          <div>
            <h2>{passed === checks.length ? 'Your workspace is protected' : 'Almost protected'}</h2>
            <p>
              {passed} of {checks.length} protections on
            </p>
          </div>
          <div
            className="set-meter"
            role="meter"
            aria-label="Protections on"
            aria-valuemin={0}
            aria-valuemax={checks.length}
            aria-valuenow={passed}
          >
            <span style={{ width: `${(passed / checks.length) * 100}%` }} />
          </div>
        </div>
        <ul className="set-checks">
          {checks.map((check) => (
            <li key={check.label} className={check.ok ? 'is-ok' : 'is-warn'}>
              {check.ok ? <Check size={14} /> : <AlertTriangle size={14} />}
              <div>
                <strong>{check.label}</strong>
                <small>{check.detail}</small>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <SettingsCard title="Your account" description="The account you are signed in with.">
        <dl className="set-account">
          <div>
            <dt>
              <Mail size={15} /> Email
            </dt>
            <dd>{account?.email || 'Loading…'}</dd>
          </div>
          <div>
            <dt>
              <Clock3 size={15} /> Signed in
            </dt>
            <dd>{account?.signedInAt ? timeFormat.format(new Date(account.signedInAt)) : '—'}</dd>
          </div>
          <div>
            <dt>
              <Lock size={15} /> Session ends
            </dt>
            <dd>{expiresAt ? timeFormat.format(new Date(expiresAt)) : '—'}</dd>
          </div>
        </dl>
        <div className="set-row">
          <div className="set-row-copy">
            <strong>Sign-in PIN</strong>
            <p>Change the 6-digit PIN you use to sign in.</p>
          </div>
          <button
            type="button"
            className="button button-outline"
            disabled={busy}
            onClick={() => {
              setPinOpen((open) => !open);
              setCurrentPin('');
              setNewPin('');
              setConfirmPin('');
              setNotice('');
              setError('');
            }}
          >
            <KeyRound size={16} /> {pinOpen ? 'Cancel' : 'Change PIN'}
          </button>
        </div>
        {pinOpen && (
          <form className="set-pin-form" onSubmit={changePin}>
            <Field label="Current PIN" nested>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                pattern="[0-9]{6}"
                maxLength={6}
                value={currentPin}
                onChange={(event) =>
                  setCurrentPin(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="••••••"
                required
              />
            </Field>
            <Field label="New PIN" nested>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                pattern="[0-9]{6}"
                maxLength={6}
                value={newPin}
                onChange={(event) => setNewPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                required
              />
            </Field>
            <Field label="Confirm new PIN" nested>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                pattern="[0-9]{6}"
                maxLength={6}
                value={confirmPin}
                onChange={(event) =>
                  setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="••••••"
                required
              />
            </Field>
            <button className="button button-primary" type="submit" disabled={busy}>
              <Check size={16} /> {busy ? 'Saving…' : 'Save PIN'}
            </button>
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
      </SettingsCard>

      <SettingsCard
        title="Two-step sign-in"
        description="A code from an app on your phone, asked after the PIN."
      >
        <AuthenticatorSettings preview={preview} onStatus={setTwoStep} />
      </SettingsCard>

      <SettingsCard
        title="Idle lock"
        description="Sign out automatically when nobody uses the app for a while."
      >
        <ChoiceRow
          title="Lock after"
          description="Counted across all open tabs on this device"
          options={idleLockOptions}
          value={idleLockMinutes}
          format={(value) => (value === 0 ? 'Off' : `${value} min`)}
          onChange={onIdleLockChange}
        />
      </SettingsCard>

      <SettingsCard
        title="Devices"
        description="End your session here, or on every phone and computer at once."
        tone="danger"
      >
        <div className="set-row">
          <div className="set-row-copy">
            <strong>This device</strong>
            <p>Sign out of this browser only.</p>
          </div>
          <button
            type="button"
            className="button button-outline"
            disabled={busy}
            onClick={() => void signOut('local')}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
        <div className="set-row">
          <div className="set-row-copy">
            <strong>All devices</strong>
            <p>Use this if a phone or laptop is lost, or someone else may know your PIN.</p>
          </div>
          <button
            type="button"
            className="button set-danger-button"
            disabled={busy}
            onClick={() => setConfirmGlobal(true)}
          >
            <Laptop size={16} /> Sign out everywhere
          </button>
        </div>
      </SettingsCard>

      {confirmGlobal && (
        <ConfirmDialog
          title="Sign out everywhere?"
          description="Every phone, tablet and computer signed in to your account will be signed out, including this one."
          confirmLabel="Sign out everywhere"
          onConfirm={() => void signOut('global')}
          onCancel={() => setConfirmGlobal(false)}
        />
      )}
    </>
  );
}

/**
 * Signs the user out after a period without any input. Activity is shared through
 * localStorage so a second open tab keeps the first one alive, and the check also runs
 * when a sleeping laptop wakes up.
 */
export function IdleLock({ minutes, disabled }: { minutes: number; disabled: boolean }) {
  useEffect(() => {
    if (disabled || minutes <= 0) return;
    const limit = minutes * 60_000;
    let lastWrite = 0;
    let locking = false;

    const markActive = () => {
      const now = Date.now();
      if (now - lastWrite < 5_000) return;
      lastWrite = now;
      try {
        window.localStorage.setItem(idleActivityKey, String(now));
      } catch {
        // Without storage each tab simply tracks its own activity.
      }
    };
    const lastActivity = () => {
      try {
        return Math.max(lastWrite, Number(window.localStorage.getItem(idleActivityKey)) || 0);
      } catch {
        return lastWrite;
      }
    };
    const check = async () => {
      if (locking || Date.now() - lastActivity() < limit) return;
      locking = true;
      await browserClient().auth.signOut({ scope: 'local' });
      window.location.assign('/login?error=idle');
    };

    markActive();
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((name) => window.addEventListener(name, markActive, { passive: true }));
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => void check(), 30_000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, markActive));
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [minutes, disabled]);
  return null;
}
