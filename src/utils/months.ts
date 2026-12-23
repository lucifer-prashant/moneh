import {Category, Expense} from '../types/expense';
import {toLocalDateKey, toLocalMonthKey} from './formatters';
import {addDays, DateRange, daysBetween} from './plan';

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

export interface PeriodSummary {
  total: number;
  count: number;
  /** One entry per day of the period. */
  days: Array<{dateKey: string; total: number}>;
  categories: Array<{category: Category | undefined; id: string; total: number}>;
  payments: Array<{id: string; total: number}>;
  /** The period before, up to the same number of days if this one is still running. */
  previousTotal: number;
}

function sumBy(expenses: Expense[], key: (e: Expense) => string) {
  const totals = new Map<string, number>();
  for (const e of expenses) totals.set(key(e), (totals.get(key(e)) ?? 0) + e.amount);
  return [...totals].map(([id, total]) => ({id, total})).sort((a, b) => b.total - a.total);
}

export function summarize(
  expenses: Expense[],
  categories: Category[],
  range: DateRange,
  previous: DateRange,
  todayKey: string
): PeriodSummary {
  const between = (from: string, to: string) =>
    expenses.filter((e) => {
      const day = toLocalDateKey(e.timestamp);
      return day >= from && day < to;
    });
  const inPeriod = between(range.from, range.to);
  const byDay = new Map(sumBy(inPeriod, (e) => toLocalDateKey(e.timestamp)).map((d) => [d.id, d.total]));
  const running = todayKey < range.to;
  const samePoint = addDays(previous.from, daysBetween(range.from, todayKey) + 1);
  const previousEnd = running && samePoint < previous.to ? samePoint : previous.to;

  return {
    total: inPeriod.reduce((sum, e) => sum + e.amount, 0),
    count: inPeriod.length,
    days: Array.from({length: daysBetween(range.from, range.to)}, (_, i) => {
      const dateKey = addDays(range.from, i);
      return {dateKey, total: byDay.get(dateKey) ?? 0};
    }),
    categories: sumBy(inPeriod, (e) => e.categoryId).map((c) => ({
      ...c,
      category: categories.find((cat) => cat.id === c.id),
    })),
    payments: sumBy(inPeriod, (e) => e.paymentMethodId),
    previousTotal: between(previous.from, previousEnd).reduce((sum, e) => sum + e.amount, 0),
  };
}
