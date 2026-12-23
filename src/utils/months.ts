import {toLocalMonthKey} from './formatters';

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
