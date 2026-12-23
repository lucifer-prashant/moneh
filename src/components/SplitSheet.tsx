import React, {useState} from 'react';
import {Plus, X} from 'lucide-react';
import {AppSettings, Category, Expense, RecurringRule} from '../types/expense';
import {formatCurrency, formatDateFriendly, toLocalDateKey} from '../utils/formatters';
import {monthLabel} from '../utils/months';
import {findBill, leftOver, PartDraft, partsOf, splitInfo} from '../utils/split';
import {
  CategoryPicker,
  CategoryRow,
  Chip,
  fieldClass,
  PickRow,
  primaryButton,
  quietButton,
  Sheet,
} from './ui';

interface Part {
  key: number;
  id?: string;
  amount: string;
  note: string;
  categoryId: string;
  /** The month of the bill it pays, or empty for none. Undefined until you pick. */
  billMonth?: string;
}

let nextKey = 0;
const newPart = (from?: Expense): Part => ({
  key: nextKey++,
  amount: '',
  note: from?.note ?? '',
  categoryId: from?.categoryId ?? '',
});

export const SplitSheet: React.FC<{
  expense: Expense;
  expenses: Expense[];
  rules: RecurringRule[];
  categories: Category[];
  settings: AppSettings;
  onSave: (parts: PartDraft[]) => void;
  /** Turns the parts back into one payment. */
  onJoin: () => void;
  onClose: () => void;
}> = ({expense, expenses, rules, categories, settings, onSave, onJoin, onClose}) => {
  const total = splitInfo(expense).amount;
  const [parts, setParts] = useState<Part[]>(() =>
    expense.split
      ? partsOf(expenses, expense).map((e) => ({
          key: nextKey++,
          id: e.id,
          amount: String(e.amount),
          note: e.note,
          categoryId: e.categoryId,
          billMonth: e.billMonth ?? '',
        }))
      : [newPart(expense)],
  );
  // With one part, that is your share. With more, you say so if something is left.
  const [notMine, setNotMine] = useState(true);
  const [picking, setPicking] = useState<number | null>(null);

  const money = (n: number) => formatCurrency(n, settings);
  const change = (key: number, patch: Partial<Part>) =>
    setParts((all) => all.map((p) => (p.key === key ? {...p, ...patch} : p)));

  const used = parts
    .filter((p) => p.amount !== '' || p.note.trim() !== '' || p.categoryId !== '')
    .map((p) => {
      const amount = parseFloat(p.amount) || 0;
      const draft = {amount, note: p.note, categoryId: p.categoryId};
      const bill = findBill(expenses, rules, expense, draft);
      const pays =
        p.billMonth === undefined
          ? bill?.months[0]
          : bill?.months.find((m) => m.month === p.billMonth);
      return {...p, amount, bill, pays};
    });
  const left = leftOver(
    total,
    used.map((p) => p.amount),
  );
  const complete = used.every((p) => p.amount > 0 && p.categoryId !== '');
  const valid = complete && (left === 0 ? used.length > 1 : left > 0 && notMine && used.length > 0);

  return (
    <Sheet title={`Split ${money(total)}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          onSave(
            used.map(({id, amount, note, categoryId, pays}) => ({
              id,
              amount,
              note,
              categoryId,
              billMonth: pays?.month,
            })),
          );
        }}
      >
        <ul className="space-y-3">
          {parts.map((p, i) => {
            const {bill, pays} = used.find((u) => u.key === p.key) ?? {};
            return (
              <li key={p.key} aria-label={`Part ${i + 1}`} className="rounded-2xl bg-[#14181F] p-3">
                <div className="flex items-center gap-2">
                  <label className="relative w-[7.5rem] shrink-0">
                    <span className="num absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      {settings.currencySymbol}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      aria-label={parts.length === 1 ? 'My share' : 'Amount'}
                      placeholder={parts.length === 1 ? 'My share' : '0'}
                      value={p.amount}
                      onChange={(e) => change(p.key, {amount: e.target.value})}
                      className={`${fieldClass} num bg-black pl-8 pr-2 text-lg font-semibold placeholder:text-sm placeholder:font-normal`}
                    />
                  </label>
                  <input
                    type="text"
                    aria-label="Name"
                    placeholder="Name"
                    value={p.note}
                    onChange={(e) => change(p.key, {note: e.target.value})}
                    className={`${fieldClass} min-w-0 flex-1 bg-black`}
                  />
                  {parts.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove part"
                      onClick={() => {
                        setParts((all) => all.filter((other) => other !== p));
                        if (parts.length === 2) setNotMine(true);
                      }}
                      className="-mr-2 flex h-12 w-10 shrink-0 items-center justify-center text-slate-500"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </div>
                <PickRow
                  label="Category"
                  value={
                    p.categoryId ? (
                      <CategoryRow category={categories.find((c) => c.id === p.categoryId)} />
                    ) : (
                      <span className="text-amber-300">Choose</span>
                    )
                  }
                  open={picking === p.key}
                  onToggle={() => setPicking(picking === p.key ? null : p.key)}
                >
                  <CategoryPicker
                    categories={categories}
                    value={p.categoryId}
                    onChange={(categoryId) => {
                      change(p.key, {categoryId});
                      setPicking(null);
                    }}
                  />
                </PickRow>
                {bill && (
                  <div className="border-t border-white/10 pt-3">
                    <span className="mb-2 block text-slate-400">
                      Pays the {bill.rule.title} bill
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {bill.months.map(({month}) => (
                        <Chip
                          key={month}
                          active={pays?.month === month}
                          onClick={() => change(p.key, {billMonth: month})}
                        >
                          {monthLabel(month)}
                        </Chip>
                      ))}
                      <Chip active={!pays} onClick={() => change(p.key, {billMonth: ''})}>
                        No
                      </Chip>
                    </div>
                    {pays && pays.replaces.length > 0 && (
                      <p className="pt-2 text-[13px] text-slate-400">
                        Replaces{' '}
                        {pays.replaces
                          .map(
                            (e) =>
                              `${money(e.amount)} added ${formatDateFriendly(toLocalDateKey(e.timestamp))}`,
                          )
                          .join(', ')}
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="sticky bottom-0 -mx-5 mt-3 bg-[#0C0E12] px-5 pb-1 pt-3">
          <div
            role="status"
            className={`num text-center text-lg font-semibold ${
              left < 0
                ? 'text-rose-300'
                : left > 0 && !notMine
                  ? 'text-amber-300'
                  : 'text-slate-300'
            }`}
          >
            {left < 0
              ? `${money(-left)} too much`
              : left === 0
                ? 'Nothing left'
                : left === total
                  ? `${money(total)} to split`
                  : notMine
                    ? `${money(left)} is not my expense`
                    : `${money(left)} left`}
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setParts((all) => [...all, newPart()]);
                setNotMine(false);
              }}
              className={`${quietButton} flex flex-1 items-center justify-center gap-1.5`}
            >
              <Plus className="h-4 w-4" />
              Add part
            </button>
            {left > 0 && parts.length > 1 && (
              <button
                type="button"
                aria-pressed={notMine}
                onClick={() => setNotMine(!notMine)}
                className={`${quietButton} flex-1 ${notMine ? 'ring-2 ring-emerald-500' : ''}`}
              >
                Rest is not mine
              </button>
            )}
          </div>
          <button type="submit" disabled={!valid} className={`${primaryButton} mt-3`}>
            Save split
          </button>
        </div>
        {expense.split && (
          <button
            type="button"
            onClick={onJoin}
            className="mt-1 min-h-[48px] w-full text-base font-medium text-slate-400"
          >
            Undo split
          </button>
        )}
      </form>
    </Sheet>
  );
};
