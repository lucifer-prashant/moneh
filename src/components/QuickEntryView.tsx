import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Check,
  Delete,
  Lock,
  RotateCcw,
  StickyNote,
  Tag,
} from 'lucide-react';
import {AppSettings, BudgetSummary, Category, PaymentMethod} from '../types/expense';
import {ThresholdNotice} from '../hooks/useExpenseStore';
import {formatCurrency, toDatetimeLocalInput} from '../utils/formatters';
import {DynamicIcon} from './IconPicker';

interface QuickEntryViewProps {
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  settings: AppSettings;
  budgets: BudgetSummary;
  onSave: (input: {
    amount: number;
    categoryId: string;
    paymentMethodId: string;
    timestamp: string;
    tags: string[];
    note: string;
  }) => {crossedAlerts: ThresholdNotice[]};
  onGoToInsights: () => void;
  onLockNow?: () => void;
}

export const QuickEntryView: React.FC<QuickEntryViewProps> = ({
  categories,
  paymentMethods,
  tags,
  settings,
  budgets,
  onSave,
  onGoToInsights,
  onLockNow,
}) => {
  const [amountStr, setAmountStr] = useState<string>('0');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(() => {
    const found = categories.find((c) => c.id === settings.defaultCategoryId);
    return found ? found.id : (categories[0]?.id ?? '');
  });
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(() => {
    const found = paymentMethods.find((p) => p.id === settings.defaultPaymentMethodId);
    return found ? found.id : (paymentMethods[0]?.id ?? '');
  });
  const [customTimestamp, setCustomTimestamp] = useState<string | null>(null);
  const [showTimeEditor, setShowTimeEditor] = useState(false);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [showNoteField, setShowNoteField] = useState(false);
  const [showTagsField, setShowTagsField] = useState(false);
  const [savedFlash, setSavedFlash] = useState<{
    text: string;
    alerts: ThresholdNotice[];
  } | null>(null);

  // Keep live clock updated every 10s when not manually overridden
  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(new Date()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  // Ensure selected category & payment remain valid if customized
  useEffect(() => {
    if (!categories.some((c) => c.id === selectedCategoryId) && categories[0]) {
      setSelectedCategoryId(categories[0].id);
    }
  }, [categories, selectedCategoryId]);

  useEffect(() => {
    if (!paymentMethods.some((p) => p.id === selectedPaymentId) && paymentMethods[0]) {
      setSelectedPaymentId(paymentMethods[0].id);
    }
  }, [paymentMethods, selectedPaymentId]);

  const activeCategoryBudget = useMemo(
    () => budgets.categoryBudgets.find((cb) => cb.category.id === selectedCategoryId),
    [budgets.categoryBudgets, selectedCategoryId]
  );

  const handleKeyPress = useCallback((key: string) => {
    setAmountStr((prev) => {
      if (key === 'BACK') {
        const next = prev.slice(0, -1);
        return next === '' ? '0' : next;
      }
      if (key === '.') {
        if (prev.includes('.')) return prev;
        return `${prev}.`;
      }
      if (prev === '0') return key;
      if (prev.includes('.')) {
        const [, dec] = prev.split('.');
        if (dec && dec.length >= 2) return prev;
      }
      if (prev.replace('.', '').length >= 8) return prev;
      return `${prev}${key}`;
    });
  }, []);

  const numericAmount = useMemo(() => {
    const val = parseFloat(amountStr);
    return Number.isFinite(val) ? val : 0;
  }, [amountStr]);

  const handleSave = useCallback(() => {
    if (numericAmount <= 0 || !selectedCategoryId) return;
    const timestamp = customTimestamp ?? new Date().toISOString();
    const {crossedAlerts} = onSave({
      amount: numericAmount,
      categoryId: selectedCategoryId,
      paymentMethodId: selectedPaymentId,
      timestamp,
      tags: selectedTags,
      note,
    });

    if (settings.hapticsEnabled && navigator.vibrate) {
      navigator.vibrate(18);
    }

    const catName =
      categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Expense';
    setSavedFlash({
      text: `Saved ${formatCurrency(numericAmount, settings)} · ${catName}`,
      alerts: crossedAlerts,
    });

    setAmountStr('0');
    setNote('');
    setSelectedTags([]);
    setCustomTimestamp(null);
    setShowNoteField(false);
    setShowTagsField(false);
    setShowTimeEditor(false);

    window.setTimeout(() => {
      setSavedFlash(null);
    }, 3500);
  }, [
    numericAmount,
    selectedCategoryId,
    selectedPaymentId,
    customTimestamp,
    onSave,
    selectedTags,
    note,
    settings,
    categories,
  ]);

  // Desktop keyboard support for quick entry
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (/^[0-9]$/.test(e.key)) handleKeyPress(e.key);
      else if (e.key === '.') handleKeyPress('.');
      else if (e.key === 'Backspace') handleKeyPress('BACK');
      else if (e.key === 'Enter') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyPress, handleSave]);

  const displayedDate = customTimestamp ? new Date(customTimestamp) : nowClock;
  const formattedDateTime = `${displayedDate.toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })} · ${displayedDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })}`;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="min-h-[100dvh] bg-black text-slate-50 flex flex-col items-center justify-between px-4 pt-3 pb-24 lg:pb-8 lg:py-8">
      <div className="w-full max-w-md lg:max-w-lg flex-1 flex flex-col justify-between lg:rounded-3xl lg:border lg:border-white/10 lg:bg-[#07090C] lg:p-6">
        {/* Top Row: Live Timestamp + Insights Switcher */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowTimeEditor((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/8 bg-[#0C0E12] px-3 py-2 text-xs font-mono-tabular text-slate-300 hover:border-white/20 transition min-h-[44px]"
          >
            <CalendarClock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{formattedDateTime}</span>
            {customTimestamp && (
              <span className="text-amber-400 font-sans font-medium">Edited</span>
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {settings.security.pinEnabled && onLockNow && (
              <button
                type="button"
                onClick={onLockNow}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/8 bg-[#0C0E12] text-slate-400 hover:text-slate-100 transition"
                aria-label="Lock app"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onGoToInsights}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0C0E12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-white transition min-h-[44px] whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Insights</span>
            </button>
          </div>
        </div>

        {/* Optional Timestamp Backdate Drawer */}
        {showTimeEditor && (
          <div className="mt-2 rounded-2xl border border-white/10 bg-[#0C0E12] p-3 flex items-center justify-between gap-2">
            <input
              type="datetime-local"
              value={toDatetimeLocalInput(customTimestamp ?? nowClock.toISOString())}
              onChange={(e) => {
                if (e.target.value) {
                  setCustomTimestamp(new Date(e.target.value).toISOString());
                }
              }}
              className="flex-1 bg-black border border-white/10 rounded-xl px-3 py-2 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => {
                setCustomTimestamp(null);
                setShowTimeEditor(false);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-white/8 px-3 py-2 text-xs text-slate-200 hover:bg-white/15 min-h-[38px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Now</span>
            </button>
          </div>
        )}

        {/* Saved / Budget Alert Feedback */}
        {savedFlash && (
          <div className="mt-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-emerald-300 font-medium">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedFlash.text}</span>
            </div>
            {savedFlash.alerts.map((al) => (
              <div
                key={al.label}
                className={`mt-1.5 flex items-center gap-1.5 font-medium ${
                  al.status === 'exceeded' ? 'text-rose-300' : 'text-amber-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {al.label}: {al.percent}% consumed (
                  {al.status === 'exceeded' ? 'Over Budget' : '80% Warning'})
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Center Anchor: Giant Tabular Amount Display */}
        <div className="my-4 lg:my-6 flex flex-col items-center justify-center text-center">
          <div className="flex items-baseline justify-center gap-1.5">
            {settings.currencyPosition === 'prefix' && (
              <span className="text-2xl font-medium text-slate-400">
                {settings.currencySymbol}
              </span>
            )}
            <span
              className={`font-mono-tabular font-semibold tracking-tight transition-colors ${
                numericAmount > 0 ? 'text-white' : 'text-slate-600'
              } ${
                amountStr.length > 7
                  ? 'text-4xl'
                  : amountStr.length > 5
                  ? 'text-5xl'
                  : 'text-6xl'
              }`}
            >
              {amountStr}
            </span>
            {settings.currencyPosition === 'suffix' && (
              <span className="text-2xl font-medium text-slate-400">
                {settings.currencySymbol}
              </span>
            )}
          </div>

          {activeCategoryBudget && activeCategoryBudget.status !== 'normal' && (
            <div
              className={`mt-2 inline-flex items-center gap-1.5 text-xs font-medium ${
                activeCategoryBudget.status === 'exceeded'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {activeCategoryBudget.category.name} · {activeCategoryBudget.percent}% of monthly
                limit ({activeCategoryBudget.status === 'exceeded' ? 'Over Budget' : '80% Warning'})
              </span>
            </div>
          )}
        </div>

        {/* Category Selector Grid */}
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {categories.slice(0, 9).map((cat) => {
              const active = cat.id === selectedCategoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`min-h-[46px] flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium border transition active:scale-[0.98] ${
                    active
                      ? 'bg-[#141A21] border-emerald-500/70 text-white'
                      : 'bg-[#0C0E12] border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${cat.colorHex}20`,
                      color: cat.colorHex,
                    }}
                  >
                    <DynamicIcon name={cat.iconKey} className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">{cat.name}</span>
                </button>
              );
            })}
          </div>

          {/* Optional Payment Method Strip (toggleable in Settings) */}
          {settings.quickEntryShowPayment && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {paymentMethods.map((pm) => {
                const active = pm.id === selectedPaymentId;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setSelectedPaymentId(pm.id)}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-black border-white'
                        : 'bg-[#0C0E12] text-slate-300 border-white/8 hover:border-white/20'
                    }`}
                  >
                    <DynamicIcon name={pm.iconKey} className="w-3.5 h-3.5" />
                    <span>{pm.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Optional Note / Tags Toggles */}
          {(settings.quickEntryShowNote || settings.quickEntryShowTags) && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                {settings.quickEntryShowNote && (
                  <button
                    type="button"
                    onClick={() => setShowNoteField((v) => !v)}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs border transition ${
                      showNoteField || note
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/8 bg-[#0C0E12] text-slate-400'
                    }`}
                  >
                    <StickyNote className="w-3.5 h-3.5" />
                    <span>{note ? 'Note added' : 'Add note'}</span>
                  </button>
                )}
                {settings.quickEntryShowTags && (
                  <button
                    type="button"
                    onClick={() => setShowTagsField((v) => !v)}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs border transition ${
                      showTagsField || selectedTags.length > 0
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/8 bg-[#0C0E12] text-slate-400'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>
                      {selectedTags.length > 0 ? `${selectedTags.length} tags` : 'Tags'}
                    </span>
                  </button>
                )}
              </div>

              {showNoteField && (
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional merchant or note..."
                  className="w-full rounded-xl border border-white/10 bg-[#0C0E12] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              )}

              {showTagsField && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const active = selectedTags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTag(t)}
                        className={`rounded-lg px-2.5 py-1 text-xs border transition ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                            : 'bg-[#0C0E12] border-white/10 text-slate-400'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Ergonomic 3x4 Keypad */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleKeyPress(k)}
                aria-label={k === 'BACK' ? 'Backspace' : `Key ${k}`}
                className="h-13 sm:h-14 rounded-2xl border border-white/8 bg-[#0C0E12] flex items-center justify-center text-xl font-mono-tabular font-medium text-slate-100 hover:bg-[#14181F] active:scale-95 transition"
              >
                {k === 'BACK' ? <Delete className="w-5 h-5 text-slate-300" /> : k}
              </button>
            ))}
          </div>

          {/* Primary Save Expense CTA */}
          <button
            type="button"
            onClick={handleSave}
            disabled={numericAmount <= 0}
            className="w-full h-13 rounded-2xl bg-emerald-500 text-black font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-400 active:scale-[0.98] transition disabled:opacity-35 disabled:pointer-events-none"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>
              {numericAmount > 0
                ? `Save ${formatCurrency(numericAmount, settings)}`
                : 'Enter Amount'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
