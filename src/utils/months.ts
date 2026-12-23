import {Category, Expense} from '../types/expense';
import {toLocalDateKey, toLocalMonthKey} from './formatters';

export function shiftMonth(monthKey: string, by: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  return toLocalMonthKey(new Date(y, m - 1 + by, 1));
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const sameYear = y === new Date().getFullYear();
  return new Date(y, m - 1, 1).toLocaleDateString(
    'en-IN',
    sameYear ? {month: 'long'} : {month: 'long', year: 'numeric'}
  );
}

/** The day a bill falls on, so that a bill on the 31st still comes due in February. */
export function billDay(dayOfMonth: number, monthKey: string): number {
  return Math.min(dayOfMonth, daysInMonth(monthKey));
}

export interface MonthSummary {
  total: number;
  count: number;
  /** One entry per day of the month, starting at the 1st. */
  days: Array<{dateKey: string; total: number}>;
  categories: Array<{category: Category | undefined; id: string; total: number}>;
  payments: Array<{id: string; total: number}>;
  /** Last month's spending up to the same day, or its full total for a past month. */
  previousTotal: number;
  daysLeft: number;
}

function sumBy(expenses: Expense[], key: (e: Expense) => string) {
  const totals = new Map<string, number>();
  for (const e of expenses) totals.set(key(e), (totals.get(key(e)) ?? 0) + e.amount);
  return [...totals].map(([id, total]) => ({id, total})).sort((a, b) => b.total - a.total);
}

export function summarizeMonth(
  expenses: Expense[],
  categories: Category[],
  monthKey: string,
  todayKey: string
): MonthSummary {
  const isCurrent = todayKey.startsWith(monthKey);
  const todayDay = Number(todayKey.slice(8));
  const length = daysInMonth(monthKey);
  const inMonth = expenses.filter((e) => toLocalMonthKey(e.timestamp) === monthKey);
  const byDay = new Map(sumBy(inMonth, (e) => toLocalDateKey(e.timestamp)).map((d) => [d.id, d.total]));

  const previousKey = shiftMonth(monthKey, -1);
  const previousTotal = expenses
    .filter((e) => {
      const day = toLocalDateKey(e.timestamp);
      return day.startsWith(previousKey) && (!isCurrent || Number(day.slice(8)) <= todayDay);
    })
    .reduce((sum, e) => sum + e.amount, 0);

  return {
    total: inMonth.reduce((sum, e) => sum + e.amount, 0),
    count: inMonth.length,
    days: Array.from({length}, (_, i) => {
      const dateKey = `${monthKey}-${String(i + 1).padStart(2, '0')}`;
      return {dateKey, total: byDay.get(dateKey) ?? 0};
    }),
    categories: sumBy(inMonth, (e) => e.categoryId).map((c) => ({
      ...c,
      category: categories.find((cat) => cat.id === c.id),
    })),
    payments: sumBy(inMonth, (e) => e.paymentMethodId),
    previousTotal,
    daysLeft: isCurrent ? length - todayDay + 1 : 0,
  };
}
