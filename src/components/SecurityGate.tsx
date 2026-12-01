import React, {useCallback, useEffect, useState} from 'react';
import {Delete, Fingerprint, Lock, Zap} from 'lucide-react';
import {SecuritySettings} from '../types/expense';
import {verifyBiometricCredential, verifyPin} from '../utils/formatters';

interface SecurityGateProps {
  security: SecuritySettings;
  onUnlock: () => void;
  onBypassToQuickEntry?: () => void;
}

export const SecurityGate: React.FC<SecurityGateProps> = ({
  security,
  onUnlock,
  onBypassToQuickEntry,
}) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const attemptVerify = useCallback(
    async (candidate: string) => {
      setChecking(true);
      const ok = await verifyPin(candidate, security.pinSalt, security.pinHash);
      setChecking(false);
      if (ok) {
        setDigits('');
        setError('');
        onUnlock();
      } else {
        if (navigator.vibrate) navigator.vibrate([35, 45, 35]);
        setError('Incorrect PIN');
        setDigits('');
      }
    },
    [security.pinHash, security.pinSalt, onUnlock]
  );

  const handleDigit = useCallback(
    (d: string) => {
      if (checking) return;
      setError('');
      setDigits((prev) => {
        if (prev.length >= security.pinLength) return prev;
        const next = prev + d;
        if (next.length === security.pinLength) {
          void attemptVerify(next);
        }
        return next;
      });
    },
    [checking, security.pinLength, attemptVerify]
  );

  const handleBackspace = useCallback(() => {
    setError('');
    setDigits((prev) => prev.slice(0, -1));
  }, []);

  const handleBiometric = useCallback(async () => {
    if (!security.biometricEnabled || !security.credentialId) return;
    setError('');
    const ok = await verifyBiometricCredential(security.credentialId);
    if (ok) {
      onUnlock();
    } else {
      setError('Biometric check cancelled or failed. Enter PIN.');
    }
  }, [security.biometricEnabled, security.credentialId, onUnlock]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) handleDigit(e.key);
      else if (e.key === 'Backspace') handleBackspace();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace]);

  return (
    <div className="min-h-screen bg-black text-slate-50 flex flex-col items-center justify-center px-5 py-8">
      <div className="w-full max-w-sm flex flex-col items-center">
        <div className="w-12 h-12 rounded-2xl border border-white/10 bg-[#0C0E12] flex items-center justify-center mb-5">
          <Lock className="w-5 h-5 text-emerald-400" />
        </div>
        <h1 className="text-xl font-semibold text-slate-50">SlateTap Locked</h1>
        <p className="mt-1 text-sm text-slate-400 text-center">
          Enter your {security.pinLength}-digit PIN to open insights and ledger.
        </p>

        <div className="mt-7 flex items-center gap-3.5" aria-label="PIN entry progress">
          {Array.from({length: security.pinLength}).map((_, i) => {
            const filled = i < digits.length;
            return (
              <div
                key={i}
                className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                  filled
                    ? 'bg-emerald-400 border-emerald-400 scale-110'
                    : 'bg-transparent border-slate-600'
                }`}
              />
            );
          })}
        </div>

        <div className="h-6 mt-3 flex items-center justify-center">
          {error && <span className="text-xs font-medium text-rose-400">{error}</span>}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 w-full max-w-[290px]">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleDigit(n)}
              className="h-14 rounded-2xl border border-white/8 bg-[#0C0E12] text-xl font-mono-tabular font-medium text-slate-100 hover:bg-[#14181F] active:scale-95 transition"
            >
              {n}
            </button>
          ))}
          <div className="flex items-center justify-center">
            {security.biometricEnabled && security.credentialId ? (
              <button
                type="button"
                onClick={handleBiometric}
                className="h-14 w-full rounded-2xl border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-center text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition"
                aria-label="Unlock with fingerprint"
              >
                <Fingerprint className="w-6 h-6" />
              </button>
            ) : (
              <div />
            )}
          </div>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl border border-white/8 bg-[#0C0E12] text-xl font-mono-tabular font-medium text-slate-100 hover:bg-[#14181F] active:scale-95 transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-14 rounded-2xl border border-white/8 bg-[#0C0E12] flex items-center justify-center text-slate-300 hover:bg-[#14181F] active:scale-95 transition"
            aria-label="Backspace"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {security.allowQuickEntryBypass && onBypassToQuickEntry && (
          <button
            type="button"
            onClick={onBypassToQuickEntry}
            className="mt-8 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0C0E12] px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white hover:border-white/20 transition min-h-[44px]"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-400" />
            <span>Quick-Log Expense Without Unlocking</span>
          </button>
        )}
      </div>
    </div>
  );
};
