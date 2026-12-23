import React, {useCallback, useEffect, useState} from 'react';
import {Check, ChevronRight, Delete, Pencil, Settings} from 'lucide-react';
import {ThresholdNotice} from '../hooks/useExpenseStore';
import {AppSettings, Category, PaymentMethod} from '../types/expense';
import {
  formatCurrency,
  formatDateFriendly,
  formatTimeShort,
  toDatetimeLocalInput,
  toLocalDateKey,
} from '../utils/formatters';
import {Plan} from '../utils/plan';
import {DynamicIcon} from './IconPicker';
import {Chip, Field, fieldClass, primaryButton, Sheet, TagPicker} from './ui';

interface AddViewProps {
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  settings: AppSettings;
  plan: Plan | null;
  spentToday: number;
  /** At most one thing that needs attention, such as payments to sort. */
  notice: {text: string; onClick: () => void} | null;
  /** True when a PIN is set and not entered yet, so past spending must stay hidden. */
  historyLocked: boolean;
  onSave: (input: {
    amount: number;
    categoryId: string;
    paymentMethodId: string;
    timestamp: string;
    tags: string[];
    note: string;
  }) => {crossedAlerts: ThresholdNotice[]};
  onUndo: () => void;
  onOpenToday: () => void;
  onOpenPlan: () => void;
  onOpenSettings: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'];

function pressKey(current: string, key: string): string {
  if (key === 'BACK') return current.slice(0, -1) || '0';
  if (key === '.') return current.includes('.') ? current : `${current}.`;
  if (current === '0') return key;
  const [whole, decimals] = current.split('.');
  if (decimals !== undefined) return decimals.length >= 2 ? current : current + key;
  return whole.length >= 8 ? current : current + key;
}

/** Shows what was typed, with the separators of the chosen number format. */
function formatTyped(typed: string, settings: AppSettings): string {
  const [whole, decimals] = typed.split('.');
  const grouped = Number(whole).toLocaleString(settings.numberFormat);
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

export const AddView: React.FC<AddViewProps> = ({
  categories,
  paymentMethods,
  tags,
  settings,
  plan,
  spentToday,
  notice,
  historyLocked,
  onSave,
  onUndo,
  onOpenToday,
  onOpenPlan,
  onOpenSettings,
}) => {
  const [typed, setTyped] = useState('0');
  const [paymentId, setPaymentId] = useState(settings.defaultPaymentMethodId);
  const [customTime, setCustomTime] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [needsAmount, setNeedsAmount] = useState(false);
  const [saved, setSaved] = useState<{text: string; alerts: ThresholdNotice[]} | null>(null);

  const amount = parseFloat(typed) || 0;
  const activePaymentId = paymentMethods.some((p) => p.id === paymentId)
    ? paymentId
    : (paymentMethods[0]?.id ?? '');

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), 6000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const press = useCallback((key: string) => {
    setNeedsAmount(false);
    setTyped((prev) => pressKey(prev, key));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showDetails) return;
      if (/^[0-9.]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('BACK');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [press, showDetails]);

  const save = (category: Category) => {
    if (amount <= 0) {
      setNeedsAmount(true);
      return;
    }
    const {crossedAlerts} = onSave({
      amount,
      categoryId: category.id,
      paymentMethodId: activePaymentId,
      timestamp: customTime ?? new Date().toISOString(),
      tags: selectedTags,
      note,
    });
    if (settings.hapticsEnabled) navigator.vibrate?.(18);
    setSaved({
      text: `${formatCurrency(amount, settings)} in ${category.name}`,
      alerts: crossedAlerts,
    });
    setTyped('0');
    setNote('');
    setSelectedTags([]);
    setCustomTime(null);
  };

  const when = customTime
    ? `${formatDateFriendly(toLocalDateKey(customTime))}, ${formatTimeShort(customTime)}`
    : 'Now';
  const details = [when, note, selectedTags.join(', ')].filter(Boolean).join(' · ');
  const hasDetails = customTime !== null || note !== '' || selectedTags.length > 0;

  return (
    <div className="flex min-h-full flex-col px-4 pt-2 pb-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowDetails(true)}
          className="inline-flex min-h-[44px] min-w-0 items-center gap-2 rounded-full bg-[#14181F] px-4 text-sm text-slate-300"
        >
          <Pencil className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="truncate">{hasDetails ? details : 'Now · Add note'}</span>
        </button>
        <button
          type="button"
          aria-label="Settings"
          onClick={onOpenSettings}
          className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400"
        >
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {notice && (
        <button
          type="button"
          onClick={notice.onClick}
          className="mt-2 flex min-h-[44px] items-center justify-between rounded-xl bg-amber-300 px-4 text-sm font-semibold text-black"
        >
          {notice.text}
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      <div className="flex min-h-[108px] flex-1 flex-col items-center justify-center">
        <div
          className={`num flex items-baseline gap-1 font-semibold leading-none ${
            typed.length > 7 ? 'text-5xl' : 'text-7xl'
          } ${amount > 0 ? 'text-white' : 'text-slate-600'}`}
        >
          {settings.currencyPosition === 'prefix' && (
            <span className="text-[0.5em] font-medium text-slate-500">
              {settings.currencySymbol}
            </span>
          )}
          <span data-testid="amount">{formatTyped(typed, settings)}</span>
          {settings.currencyPosition === 'suffix' && (
            <span className="text-[0.5em] font-medium text-slate-500">
              {settings.currencySymbol}
            </span>
          )}
        </div>

        <div className="flex min-h-[40px] items-center text-sm" role="status">
          {needsAmount ? (
            <span className="text-amber-300">Type an amount first</span>
          ) : saved ? (
            <span className="flex items-center gap-1.5 text-emerald-300">
              <Check className="h-4 w-4 shrink-0" />
              {saved.text}
              <button
                type="button"
                onClick={() => {
                  onUndo();
                  setSaved(null);
                }}
                className="min-h-[40px] px-2 font-semibold text-white underline underline-offset-4"
              >
                Undo
              </button>
            </span>
          ) : (
            !historyLocked && (
              <button
                type="button"
                onClick={plan ? onOpenPlan : onOpenToday}
                className="min-h-[40px] text-slate-400"
              >
                {plan ? (
                  <>
                    <span
                      className={`num text-base font-semibold ${plan.safeToday < 0 ? 'text-rose-300' : 'text-emerald-300'}`}
                    >
                      {formatCurrency(Math.floor(Math.abs(plan.safeToday)), settings)}
                    </span>{' '}
                    {plan.safeToday < 0 ? 'over for today' : 'safe to spend today'}
                  </>
                ) : (
                  <>
                    <span className="num text-slate-100">{formatCurrency(spentToday, settings)}</span>{' '}
                    today
                  </>
                )}
              </button>
            )
          )}
        </div>
        {saved?.alerts.map((a) => (
          <p
            key={a.label}
            className={`text-sm ${a.status === 'exceeded' ? 'text-rose-300' : 'text-amber-300'}`}
          >
            {a.label}: {a.percent}% used
          </p>
        ))}
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {paymentMethods.map((p) => (
          <Chip key={p.id} active={p.id === activePaymentId} onClick={() => setPaymentId(p.id)}>
            {p.name}
          </Chip>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-3">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            aria-label={k === 'BACK' ? 'Backspace' : k}
            className="num flex h-[52px] items-center justify-center rounded-2xl text-[28px] font-medium text-slate-100 active:bg-[#14181F]"
          >
            {k === 'BACK' ? <Delete className="h-6 w-6 text-slate-400" /> : k}
          </button>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => save(c)}
            className={`flex h-14 flex-col items-center justify-center gap-1 rounded-xl px-1.5 text-[13px] font-medium leading-none transition-colors active:bg-emerald-500 active:text-black ${
              amount > 0 ? 'bg-[#1A2029] text-white' : 'bg-[#0C0E12] text-slate-400'
            }`}
          >
            <span style={{color: c.colorHex}}>
              <DynamicIcon name={c.iconKey} className="h-[18px] w-[18px]" />
            </span>
            <span className="w-full truncate text-center leading-tight">{c.name}</span>
          </button>
        ))}
      </div>

      {showDetails && (
        <Sheet title="Details" onClose={() => setShowDetails(false)}>
          <div className="space-y-5">
            <Field label="Note">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What was it for?"
                className={fieldClass}
              />
            </Field>
            <Field label="Date and time">
              <input
                type="datetime-local"
                value={toDatetimeLocalInput(customTime ?? new Date().toISOString())}
                onChange={(e) =>
                  setCustomTime(e.target.value ? new Date(e.target.value).toISOString() : null)
                }
                className={fieldClass}
              />
            </Field>
            {tags.length > 0 && (
              <div>
                <span className="mb-1.5 block text-sm text-slate-400">Tags</span>
                <TagPicker tags={tags} value={selectedTags} onChange={setSelectedTags} />
              </div>
            )}
            <button type="button" onClick={() => setShowDetails(false)} className={primaryButton}>
              Done
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
};
