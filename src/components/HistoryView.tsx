import React, {useMemo, useRef, useState} from 'react';
import {ChevronRight, Search, SlidersHorizontal, X} from 'lucide-react';
import {
  AppSettings,
  Category,
  Expense,
  Payee,
  PaymentMethod,
  RecurringRule,
} from '../types/expense';
import type {PartDraft} from '../utils/split';
import {
  formatCurrency,
  formatDateFriendly,
  formatTimeShort,
  toLocalDateKey,
  WEEKDAYS,
} from '../utils/formatters';
import {payeeId, payeeName} from '../utils/insights';
import {daysInMonth, monthLabel} from '../utils/months';
import {useScreenState} from '../utils/screenState';
import {ExpenseSheet} from './ExpenseSheet';
import {SplitSheet} from './SplitSheet';
import {SwipeRow} from './SwipeRow';
import {
  CategoryIcon,
  CategoryPicker,
  CategoryRow,
  Field,
  fieldClass,
  PaymentPicker,
  PickRow,
  primaryButton,
  quietButton,
  Sheet,
} from './ui';

export interface HistoryFilter {
  text: string;
  categoryId: string;
  paymentMethodId: string;
  /** A payee's name in lower case. */
  payee: string;
  /** "0" for Sunday to "6", or empty. */
  weekday: string;
  /** YYYY-MM-DD, or empty for no limit. */
  from: string;
  to: string;
}

export const NO_FILTER: HistoryFilter = {
  text: '',
  categoryId: '',
  paymentMethodId: '',
  payee: '',
  weekday: '',
  from: '',
  to: '',
};

const PAGE = 150;

interface HistoryViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  payees: Payee[];
  settings: AppSettings;
  unsortedCount: number;
  onSort: () => void;
  onUpdate: (id: string, patch: Partial<Expense>) => void;
  onDelete: (id: string) => void;
  rules: RecurringRule[];
  onSplit: (expense: Expense, parts: PartDraft[]) => void;
  onJoinParts: (part: Expense) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  tags,
  payees,
  settings,
  unsortedCount,
  onSort,
  onUpdate,
  onDelete,
  rules,
  onSplit,
  onJoinParts,
}) => {
  const [filter, onFilterChange] = useScreenState('filter', NO_FILTER);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [splitting, setSplitting] = useState<Expense | null>(null);
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const deletedAt = useRef(0);
  const [openRow, setOpenRow] = useState<'category' | 'payment' | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [shown, setShown] = useScreenState('shown', PAGE);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const paymentById = useMemo(
    () => new Map(paymentMethods.map((p) => [p.id, p])),
    [paymentMethods],
  );

  const matches = useMemo(() => {
    const text = filter.text.trim().toLowerCase();
    return expenses
      .filter((e) => {
        const day = toLocalDateKey(e.timestamp);
        if (filter.from && day < filter.from) return false;
        if (filter.to && day > filter.to) return false;
        if (filter.categoryId && e.categoryId !== filter.categoryId) return false;
        if (filter.paymentMethodId && e.paymentMethodId !== filter.paymentMethodId) return false;
        if (filter.payee && payeeId(e, payees) !== filter.payee) return false;
        if (filter.weekday && new Date(e.timestamp).getDay() !== Number(filter.weekday))
          return false;
        if (!text) return true;
        return [
          e.note,
          categoryById.get(e.categoryId)?.name,
          paymentById.get(e.paymentMethodId)?.name,
          String(e.amount),
          ...e.tags,
        ].some((value) => value?.toLowerCase().includes(text));
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [expenses, payees, filter, categoryById, paymentById]);

  const days = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of matches) {
      const key = toLocalDateKey(e.timestamp);
      totals.set(key, (totals.get(key) ?? 0) + e.amount);
    }
    const groups = new Map<string, Expense[]>();
    for (const e of matches.slice(0, shown)) {
      const key = toLocalDateKey(e.timestamp);
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    return [...groups].map(([key, items]) => ({key, items, total: totals.get(key) ?? 0}));
  }, [matches, shown]);

  const wholeMonth =
    filter.from.endsWith('-01') &&
    filter.to === `${filter.from.slice(0, 8)}${daysInMonth(filter.from.slice(0, 7))}`;
  const active = [
    filter.categoryId && categoryById.get(filter.categoryId)?.name,
    filter.paymentMethodId && paymentById.get(filter.paymentMethodId)?.name,
    filter.payee && (matches[0] ? payeeName(matches[0], payees) : filter.payee),
    filter.weekday && `${WEEKDAYS[Number(filter.weekday)]}s`,
    (filter.from || filter.to) &&
      (wholeMonth
        ? monthLabel(filter.from.slice(0, 7))
        : filter.from === filter.to
          ? formatDateFriendly(filter.from)
          : `${filter.from ? formatDateFriendly(filter.from) : 'Start'} to ${
              filter.to ? formatDateFriendly(filter.to) : 'now'
            }`),
  ].filter(Boolean);
  const narrowed = active.length > 0 || filter.text !== '';

  return (
    <div className="px-4 pb-6">
      <div className="sticky top-0 z-10 -mx-4 bg-black px-4 pt-2 pb-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              aria-label="Search expenses"
              value={filter.text}
              onChange={(e) => onFilterChange({...filter, text: e.target.value})}
              placeholder="Search"
              className={`${fieldClass} pl-11`}
            />
          </div>
          <button
            type="button"
            aria-label="Filter"
            onClick={() => setShowFilter(true)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#14181F] text-slate-200"
          >
            <SlidersHorizontal className="h-5 w-5" />
          </button>
        </div>
        {narrowed && (
          <div className="mt-2 flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-slate-300">
              <span className="num font-semibold text-white">
                {formatCurrency(
                  matches.reduce((sum, e) => sum + e.amount, 0),
                  settings,
                )}
              </span>
              {active.length > 0 && ` · ${active.join(', ')}`}
            </span>
            <button
              type="button"
              onClick={() => onFilterChange(NO_FILTER)}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 text-emerald-400"
            >
              <X className="h-4 w-4" />
              Clear
            </button>
          </div>
        )}
      </div>

      {unsortedCount > 0 && !narrowed && (
        <button
          type="button"
          onClick={onSort}
          className="mb-4 flex min-h-[48px] w-full items-center justify-between rounded-xl bg-amber-300 px-4 text-sm font-semibold text-black"
        >
          {unsortedCount} {unsortedCount === 1 ? 'payment' : 'payments'} to sort
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {days.length === 0 && (
        <p className="py-16 text-center text-base text-slate-400">
          {narrowed ? 'Nothing matches.' : 'No expenses yet.'}
        </p>
      )}

      {days.map((day) => (
        <section key={day.key} className="mb-5">
          <div className="flex items-baseline justify-between pb-1 text-sm text-slate-400">
            <h2 className="font-medium">{formatDateFriendly(day.key)}</h2>
            <span className="num">{formatCurrency(day.total, settings)}</span>
          </div>
          <ul>
            {day.items.map((e) => {
              const category = categoryById.get(e.categoryId);
              const name = category?.name ?? 'Uncategorized';
              return (
                <li key={e.id}>
                  <SwipeRow
                    name={e.note || name}
                    open={swipedId === e.id}
                    onOpenChange={(open) => setSwipedId(open ? e.id : null)}
                    onTap={() => {
                      // One tap too many after deleting must not open the row that moved up.
                      if (Date.now() - deletedAt.current > 600) setEditing(e);
                    }}
                    onDelete={() => {
                      setSwipedId(null);
                      deletedAt.current = Date.now();
                      onDelete(e.id);
                    }}
                  >
                    <button
                      type="button"
                      className="flex min-h-[60px] w-full items-center gap-3 rounded-xl text-left active:bg-[#0C0E12]"
                    >
                      <CategoryIcon category={category} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base text-slate-100">
                          {e.note || name}
                        </span>
                        <span className="block truncate text-[13px] text-slate-500">
                          {[
                            e.note && name,
                            paymentById.get(e.paymentMethodId)?.name,
                            formatTimeShort(e.timestamp),
                            e.split && 'Split',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <span className="num text-lg text-white">
                        {formatCurrency(e.amount, settings)}
                      </span>
                    </button>
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {matches.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className={`${quietButton} w-full`}
        >
          Show older
        </button>
      )}

      {editing && (
        <ExpenseSheet
          expense={editing}
          categories={categories}
          paymentMethods={paymentMethods}
          tags={tags}
          settings={settings}
          onSave={(patch) => {
            onUpdate(editing.id, patch);
            setEditing(null);
          }}
          onSplit={() => {
            setSplitting(editing);
            setEditing(null);
          }}
          onDelete={() => {
            onDelete(editing.id);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {splitting && (
        <SplitSheet
          expense={splitting}
          expenses={expenses}
          rules={rules}
          categories={categories}
          settings={settings}
          onSave={(parts) => {
            onSplit(splitting, parts);
            setSplitting(null);
          }}
          onJoin={() => {
            onJoinParts(splitting);
            setSplitting(null);
          }}
          onClose={() => setSplitting(null)}
        />
      )}

      {showFilter && (
        <Sheet title="Filter" onClose={() => setShowFilter(false)}>
          <div className="space-y-5">
            <div className="divide-y divide-white/10">
              <PickRow
                label="Category"
                value={
                  filter.categoryId ? (
                    <CategoryRow category={categoryById.get(filter.categoryId)} />
                  ) : (
                    'Any'
                  )
                }
                open={openRow === 'category'}
                onToggle={() => setOpenRow(openRow === 'category' ? null : 'category')}
              >
                <CategoryPicker
                  categories={categories}
                  value={filter.categoryId}
                  onChange={(id) => {
                    onFilterChange({...filter, categoryId: id === filter.categoryId ? '' : id});
                    setOpenRow(null);
                  }}
                />
              </PickRow>
              <PickRow
                label="Paid with"
                value={paymentById.get(filter.paymentMethodId)?.name ?? 'Any'}
                open={openRow === 'payment'}
                onToggle={() => setOpenRow(openRow === 'payment' ? null : 'payment')}
              >
                <PaymentPicker
                  paymentMethods={paymentMethods}
                  value={filter.paymentMethodId}
                  onChange={(id) => {
                    onFilterChange({
                      ...filter,
                      paymentMethodId: id === filter.paymentMethodId ? '' : id,
                    });
                    setOpenRow(null);
                  }}
                />
              </PickRow>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From">
                <input
                  type="date"
                  value={filter.from}
                  onChange={(e) => onFilterChange({...filter, from: e.target.value})}
                  className={fieldClass}
                />
              </Field>
              <Field label="To">
                <input
                  type="date"
                  value={filter.to}
                  onChange={(e) => onFilterChange({...filter, to: e.target.value})}
                  className={fieldClass}
                />
              </Field>
            </div>
            <button type="button" onClick={() => setShowFilter(false)} className={primaryButton}>
              Show {matches.length} {matches.length === 1 ? 'expense' : 'expenses'}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
};
