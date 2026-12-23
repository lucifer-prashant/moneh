import React, {useState} from 'react';
import {formatDateFriendly, formatTimeShort, toLocalDateKey} from '../utils/formatters';
import {NativeStatus, ReadEmail, SlateTap} from '../utils/native';
import {primaryButton, quietButton, Sheet} from './ui';

const when = (at: number) => {
  const iso = new Date(at).toISOString();
  return `${formatDateFriendly(toLocalDateKey(iso))}, ${formatTimeShort(iso)}`;
};

export const EmailsSheet: React.FC<{emails: ReadEmail[]; onClose: () => void}> = ({
  emails,
  onClose,
}) => (
  <Sheet title="Emails opened" onClose={onClose}>
    {emails.length === 0 && <p className="py-10 text-center text-base text-slate-400">None yet.</p>}
    <ul className="divide-y divide-white/10">
      {[...emails].reverse().map((e, i) => (
        <li key={`${e.at}-${i}`} className="py-3">
          <p className="truncate text-base text-slate-100">{e.subject}</p>
          <p className="mt-0.5 flex justify-between gap-3 text-sm text-slate-400">
            <span
              className={`truncate ${e.result === 'Could not be read' ? 'text-amber-300' : ''}`}
            >
              {e.result}
            </span>
            <span className="shrink-0">{when(e.at)}</span>
          </p>
        </li>
      ))}
    </ul>
  </Sheet>
);

/** Connects Gmail, and shows exactly which emails were opened. */
export const CaptureSettings: React.FC<{native: NativeStatus; onChange: () => void}> = ({
  native,
  onChange,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [emails, setEmails] = useState<ReadEmail[] | null>(null);

  const connect = async () => {
    setBusy(true);
    setError('');
    try {
      await SlateTap.connectGmail();
      await SlateTap.askForNotifications();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
    onChange();
  };

  const disconnect = async () => {
    setBusy(true);
    const {revoked} = await SlateTap.disconnectGmail();
    setError(
      revoked ? '' : 'Disconnected here. Remove SlateTap at myaccount.google.com/connections too.',
    );
    setBusy(false);
    onChange();
  };

  if (!native.gmail) {
    return (
      <>
        <button type="button" disabled={busy} onClick={connect} className={primaryButton}>
          Connect Gmail
        </button>
        <p className="mt-2 text-sm text-slate-400">Only opens mail from alerts@hdfcbank.bank.in</p>
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      </>
    );
  }

  const problem = error || native.error;
  return (
    <>
      <p className="truncate text-base">{native.account}</p>
      <p
        className={`mt-0.5 text-sm ${native.needsSignIn || problem ? 'text-amber-300' : 'text-slate-400'}`}
      >
        {native.needsSignIn
          ? 'Signed out by Google'
          : problem || `Last checked ${when(native.checked)}`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {native.needsSignIn ? (
          <button type="button" disabled={busy} onClick={connect} className={quietButton}>
            Reconnect
          </button>
        ) : (
          <button type="button" onClick={() => void SlateTap.checkMail()} className={quietButton}>
            Check now
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            setEmails((await SlateTap.mailLog()).emails);
            onChange();
          }}
          className={quietButton}
        >
          Emails opened
        </button>
        <button type="button" disabled={busy} onClick={disconnect} className={quietButton}>
          Disconnect
        </button>
      </div>
      {native.backfill === 'running' ? (
        <p className="mt-3 text-sm text-slate-300" role="status">
          Adding the last 4 months
          {native.backfillTotal > 0 && `: ${native.backfillRead} of ${native.backfillTotal} emails`}
        </p>
      ) : (
        native.backfill === '' && (
          <button
            type="button"
            disabled={native.needsSignIn}
            onClick={async () => {
              await SlateTap.backfill();
              onChange();
            }}
            className={`${quietButton} mt-2`}
          >
            Add the last 4 months
          </button>
        )
      )}
      {!native.notifications && (
        <div className="mt-3 flex min-h-[48px] items-center justify-between gap-3">
          <span className="text-base">Notifications</span>
          <button
            type="button"
            onClick={async () => {
              await SlateTap.askForNotifications();
              onChange();
            }}
            className="min-h-[44px] px-2 text-sm font-medium text-amber-300"
          >
            Turn on
          </button>
        </div>
      )}
      {emails && <EmailsSheet emails={emails} onClose={() => setEmails(null)} />}
    </>
  );
};
