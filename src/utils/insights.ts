import {AppSettings, Category, Expense, Income, Payee} from '../types/expense';
import {toLocalDateKey} from './formatters';
import {findPayee} from './payees';
import {addDays, DateRange, daysBetween, periodRange} from './plan';

/** How many months a period covers. */
export type Span = 1 | 6 | 12;

export interface InsightFilter {
  categoryId: string;
  paymentMethodId: string;
  /** A payee's name in lower case. */
  payee: string;
}

export const NO_INSIGHT_FILTER: InsightFilter = {categoryId: '', paymentMethodId: '', payee: ''};

/** Who an expense went to: the name you gave the payee, or the note. */
export function payeeName(expense: Expense, payees: Payee[]): string {
  const known = expense.payeeKey ? findPayee(payees, expense.payeeKey) : undefined;
  return (known?.name || expense.note).trim();
}

export const payeeId = (expense: Expense, payees: Payee[]) =>
  payeeName(expense, payees).toLowerCase();

export function spanRange(
  span: Span,
  offset: number,
  settings: AppSettings,
  incomes: Income[],
  todayKey: string,
): DateRange {
  const last = offset * span;
  return {
    from: periodRange(last - span + 1, settings, incomes, todayKey).from,
    to: periodRange(last, settings, incomes, todayKey).to,
  };
}

/** The month a period mostly falls in, because a pay month can start on the 30th. */
export function periodMonth(range: DateRange): string {
  return addDays(range.from, 15).slice(0, 7);
}

/** "Dec" */
export function monthName(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', {month: 'short'}).slice(0, 3);
}

/** False if you started tracking partway through a period, which makes it look cheaper than it was. */
export function trackedFrom(expenses: Expense[], from: string): boolean {
  const latestStart = addDays(from, 4);
  return expenses.some((e) => toLocalDateKey(e.timestamp) < latestStart);
}

export interface Slice {
  id: string;
  total: number;
  /** The same thing in the period before. */
  previous: number;
}

export interface Insights {
  total: number;
  count: number;
  previousTotal: number;
  perDay: number;
  biggest: Expense | null;
  days: Array<{dateKey: string; total: number}>;
  /** Running totals by day number. The current one stops at today. */
  running: number[];
  previousRunning: number[];
  /** Average for each weekday, Sunday first. */
  weekdays: number[];
  categories: Array<Slice & {category: Category | undefined}>;
  payees: Array<Slice & {name: string}>;
  payments: Slice[];
}

function totalsBy(expenses: Expense[], key: (e: Expense) => string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const e of expenses) totals.set(key(e), (totals.get(key(e)) ?? 0) + e.amount);
  return totals;
}

const sum = (expenses: Expense[]) => expenses.reduce((total, e) => total + e.amount, 0);

export function applyFilter(
  expenses: Expense[],
  filter: InsightFilter,
  payees: Payee[],
): Expense[] {
  return expenses.filter(
    (e) =>
      (!filter.categoryId || e.categoryId === filter.categoryId) &&
      (!filter.paymentMethodId || e.paymentMethodId === filter.paymentMethodId) &&
      (!filter.payee || payeeId(e, payees) === filter.payee),
  );
}

export function totalIn(expenses: Expense[], range: DateRange): number {
  return sum(within(expenses, range.from, range.to));
}

function within(expenses: Expense[], from: string, to: string): Expense[] {
  return expenses.filter((e) => {
    const day = toLocalDateKey(e.timestamp);
    return day >= from && day < to;
  });
}

/** Compares a period with the one before, up to the same day if this one is still running. */
export function makeInsights({
  expenses,
  categories,
  payees,
  range,
  previous,
  todayKey,
}: {
  expenses: Expense[];
  categories: Category[];
  payees: Payee[];
  range: DateRange;
  previous: DateRange;
  todayKey: string;
}): Insights {
  const current = within(expenses, range.from, range.to);
  const isRunning = todayKey >= range.from && todayKey < range.to;
  const length = daysBetween(range.from, range.to);
  const elapsed = isRunning ? daysBetween(range.from, todayKey) + 1 : length;
  const samePoint = addDays(previous.from, elapsed);
  const before = within(
    expenses,
    previous.from,
    isRunning && samePoint < previous.to ? samePoint : previous.to,
  );

  const daily = (items: Expense[], from: string, days: number) => {
    const byDay = totalsBy(items, (e) => toLocalDateKey(e.timestamp));
    return Array.from({length: days}, (_, i) => {
      const dateKey = addDays(from, i);
      return {dateKey, total: byDay.get(dateKey) ?? 0};
    });
  };
  const runningTotal = (days: Array<{total: number}>) => {
    let total = 0;
    return days.map((d) => (total += d.total));
  };
  const slices = (key: (e: Expense) => string): Slice[] => {
    const earlier = totalsBy(before, key);
    return [...totalsBy(current, key)]
      .map(([id, total]) => ({id, total, previous: earlier.get(id) ?? 0}))
      .sort((a, b) => b.total - a.total);
  };

  const days = daily(current, range.from, length);
  const weekdayTotals = Array.from({length: 7}, () => ({total: 0, days: 0}));
  for (const d of days.slice(0, elapsed)) {
    const [y, m, day] = d.dateKey.split('-').map(Number);
    const slot = weekdayTotals[new Date(y, m - 1, day).getDay()];
    slot.total += d.total;
    slot.days += 1;
  }
  const names = new Map(current.map((e) => [payeeId(e, payees), payeeName(e, payees)]));
  const total = sum(current);

  return {
    total,
    count: current.length,
    previousTotal: sum(before),
    perDay: total / Math.max(1, elapsed),
    biggest: current.reduce<Expense | null>(
      (top, e) => (top && top.amount >= e.amount ? top : e),
      null,
    ),
    days,
    running: runningTotal(days.slice(0, elapsed)),
    previousRunning: runningTotal(
      daily(
        within(expenses, previous.from, previous.to),
        previous.from,
        daysBetween(previous.from, previous.to),
      ),
    ),
    weekdays: weekdayTotals.map((w) => (w.days ? w.total / w.days : 0)),
    categories: slices((e) => e.categoryId).map((s) => ({
      ...s,
      category: categories.find((c) => c.id === s.id),
    })),
    payees: slices((e) => payeeId(e, payees))
      .filter((s) => s.id !== '')
      .map((s) => ({...s, name: names.get(s.id) ?? s.id})),
    payments: slices((e) => e.paymentMethodId),
  };
}

const RECENT_DAYS = 60;

/** Categories with the most used lately first. */
export function byUse(categories: Category[], expenses: Expense[], todayKey: string): Category[] {
  const since = addDays(todayKey, -RECENT_DAYS);
  const uses = new Map<string, number>();
  for (const e of expenses) {
    if (toLocalDateKey(e.timestamp) >= since)
      uses.set(e.categoryId, (uses.get(e.categoryId) ?? 0) + 1);
  }
  return [...categories].sort(
    (a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.order - b.order,
  );
}
