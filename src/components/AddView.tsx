import React, {useCallback, useEffect, useState} from 'react';
import {Check, ChevronDown, ChevronRight, Delete, LayoutGrid, Pencil, Settings} from 'lucide-react';
import {ThresholdNotice} from '../hooks/useExpenseStore';
import {AppSettings, Category, Expense, PaymentMethod} from '../types/expense';
import {
  formatCurrency,
  formatDateFriendly,
  formatTimeShort,
  toDatetimeLocalInput,
  toLocalDateKey,
} from '../utils/formatters';
import {byUse} from '../utils/insights';
import {Plan} from '../utils/plan';
import {useScreenState} from '../utils/screenState';
import {DynamicIcon} from './IconPicker';
import {Field, fieldClass, primaryButton, Sheet, TagPicker} from './ui';

interface AddViewProps {
  /** Only used to put the most used categories first. */
  expenses: Expense[];
  todayKey: string;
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
  }) => {crossedAlerts: ThresholdNotice[]; headsUp: string | null};
  onPaymentMethodChange: (id: string) => void;
  onUndo: () => void;
  onOpenToday: () => void;
  onOpenPlan: () => void;
  onOpenSettings: () => void;
}

/** Categories on the home screen. The rest are behind More, so the page never fills up. */
const SHORTCUTS = 3;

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

const rank = (ranking: string[], id: string) =>
  ranking.includes(id) ? ranking.indexOf(id) : ranking.length;

const CategoryTile: React.FC<{category: Category; selected: boolean; onTap: () => void}> = ({
  category,
  selected,
  onTap,
}) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onTap}
    className={`flex h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-xs font-medium leading-tight ${
      selected ? 'tile-in text-white' : 'bg-[#14181F] text-slate-200'
    }`}
    style={
      selected
        ? {
            backgroundColor: `${category.colorHex}40`,
            boxShadow: `inset 0 0 0 2.5px ${category.colorHex}`,
          }
        : undefined
    }
  >
    {selected ? (
      <Check className="h-6 w-6" strokeWidth={3.5} style={{color: category.colorHex}} />
    ) : (
      <span style={{color: category.colorHex}}>
        <DynamicIcon name={category.iconKey} className="h-6 w-6" />
      </span>
    )}
    <span className="line-clamp-2 w-full break-words text-center">{category.name}</span>
  </button>
);

export const AddView: React.FC<AddViewProps> = ({
  expenses,
  todayKey,
  categories,
  paymentMethods,
  tags,
  settings,
  plan,
  spentToday,
  notice,
  historyLocked,
  onSave,
  onPaymentMethodChange,
  onUndo,
  onOpenToday,
  onOpenPlan,
  onOpenSettings,
}) => {
  const [typed, setTyped] = useScreenState('typed', '0');
  const [selectedId, setSelectedId] = useScreenState<string | null>('selectedId', null);
  const [open, setOpen] = useState<'more' | 'payment' | null>(null);
  // Worked out once per visit, so the buttons do not swap places while you use them.
  const [ranking] = useState(() => byUse(categories, expenses, todayKey).map((c) => c.id));
  const [customTime, setCustomTime] = useScreenState<string | null>('customTime', null);
  const [note, setNote] = useScreenState('note', '');
  const [selectedTags, setSelectedTags] = useScreenState<string[]>('selectedTags', []);
  const [showDetails, setShowDetails] = useState(false);
  const [needsAmount, setNeedsAmount] = useState(false);
  const [saved, setSaved] = useState<{
    text: string;
    alerts: ThresholdNotice[];
    headsUp: string | null;
  } | null>(null);

  const amount = parseFloat(typed) || 0;
  const payment =
    paymentMethods.find((p) => p.id === settings.defaultPaymentMethodId) ?? paymentMethods[0];
  const ranked = [...categories].sort((a, b) => rank(ranking, a.id) - rank(ranking, b.id));
  const shortcuts = ranked.slice(0, SHORTCUTS);
  // One picked from More takes the last place, so you can see it and tap it again.
  const selected = categories.find((c) => c.id === selectedId);
  if (selected && !shortcuts.includes(selected)) shortcuts[SHORTCUTS - 1] = selected;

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
      if (showDetails || open) return;
      if (/^[0-9.]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('BACK');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [press, showDetails, open]);

  /** The first tap selects, and the second one saves. */
  const tap = (category: Category) => {
    if (category.id !== selectedId) {
      setSelectedId(category.id);
      setNeedsAmount(false);
      setSaved(null);
      if (settings.hapticsEnabled) navigator.vibrate?.(8);
      return;
    }
    setOpen(null);
    if (amount <= 0) {
      setNeedsAmount(true);
      return;
    }
    save(category);
  };

  const save = (category: Category) => {
    const {crossedAlerts, headsUp} = onSave({
      amount,
      categoryId: category.id,
      paymentMethodId: payment?.id ?? '',
      timestamp: customTime ?? new Date().toISOString(),
      tags: selectedTags,
      note,
    });
    if (settings.hapticsEnabled) navigator.vibrate?.(18);
    setSaved({
      text: `${formatCurrency(amount, settings)} in ${category.name}`,
      // A past expense must not show through the lock.
      alerts: historyLocked ? [] : crossedAlerts,
      headsUp: historyLocked ? null : headsUp,
    });
    setTyped('0');
    setSelectedId(null);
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
      <div className="flex min-h-[44px] items-center justify-between gap-2">
        {historyLocked ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={plan ? onOpenPlan : onOpenToday}
            className="min-h-[44px] text-left text-sm text-slate-400"
          >
            {plan ? (
              <>
                <span
                  className={`num text-lg font-semibold ${plan.safeToday < 0 ? 'text-rose-300' : 'text-emerald-300'}`}
                >
                  {formatCurrency(Math.floor(Math.abs(plan.safeToday)), settings)}
                </span>{' '}
                {plan.safeToday < 0 ? 'over for today' : 'safe to spend today'}
              </>
            ) : (
              <>
                <span className="num text-lg font-semibold text-slate-100">
                  {formatCurrency(spentToday, settings)}
                </span>{' '}
                spent today
              </>
            )}
          </button>
        )}
        <button
          type="button"
          aria-label="Settings"
          onClick={onOpenSettings}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-slate-400"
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

      <div className="flex min-h-[124px] flex-1 flex-col items-center justify-center pt-4">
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
          ) : (
            saved && (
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
            )
          )}
        </div>
        {saved?.headsUp && <p className="text-center text-sm text-amber-300">{saved.headsUp}</p>}
        {saved?.alerts.map((a) => (
          <p
            key={a.label}
            className={`text-sm ${a.status === 'exceeded' ? 'text-rose-300' : 'text-amber-300'}`}
          >
            {a.label}: {a.percent}% used
          </p>
        ))}
      </div>

      <div className="flex justify-center gap-2">
        <button
          type="button"
          aria-label={`Paid with ${payment?.name ?? 'nothing'}`}
          onClick={() => setOpen('payment')}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#14181F] px-4 text-sm text-slate-200"
        >
          {payment?.name}
          <ChevronDown className="h-4 w-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => setShowDetails(true)}
          className="inline-flex min-h-[44px] min-w-0 items-center gap-2 rounded-full bg-[#14181F] px-4 text-sm text-slate-200"
        >
          <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{hasDetails ? details : 'Add note'}</span>
        </button>
      </div>

      <div className="mt-3 grid grid-cols-3">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            aria-label={k === 'BACK' ? 'Backspace' : k}
            className="num flex h-[60px] items-center justify-center rounded-2xl text-[30px] font-medium text-slate-100 active:bg-[#14181F]"
          >
            {k === 'BACK' ? <Delete className="h-6 w-6 text-slate-400" /> : k}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {shortcuts.map((c) => (
          <CategoryTile
            key={c.id}
            category={c}
            selected={c.id === selectedId}
            onTap={() => tap(c)}
          />
        ))}
        {categories.length > SHORTCUTS && (
          <button
            type="button"
            onClick={() => setOpen('more')}
            className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-medium text-slate-400"
          >
            <LayoutGrid className="h-6 w-6" />
            More
          </button>
        )}
      </div>

      {open === 'more' && (
        <Sheet title="Category" onClose={() => setOpen(null)}>
          <div className="grid grid-cols-3 gap-2">
            {ranked.map((c) => (
              <CategoryTile
                key={c.id}
                category={c}
                selected={c.id === selectedId}
                onTap={() => tap(c)}
              />
            ))}
          </div>
        </Sheet>
      )}

      {open === 'payment' && (
        <Sheet title="Paid with" onClose={() => setOpen(null)}>
          <ul>
            {paymentMethods.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={p.id === payment?.id}
                  onClick={() => {
                    onPaymentMethodChange(p.id);
                    setOpen(null);
                  }}
                  className="flex min-h-[56px] w-full items-center justify-between text-left text-base"
                >
                  {p.name}
                  {p.id === payment?.id && <Check className="h-5 w-5 text-emerald-400" />}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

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
