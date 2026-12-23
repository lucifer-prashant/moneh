import {AppSettings, Expense, Income, Payday, RecurringRule, Salary, UnsortedPayment} from '../types/expense';
import {toLocalDateKey} from './formatters';
import {billDay, daysInMonth, shiftMonth} from './months';

// Dates are YYYY-MM-DD strings, so they compare in order. Ranges include "from" but not "to".

export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toLocalDateKey(new Date(y, m - 1, d + days));
}

export function daysBetween(from: string, to: string): number {
  const utc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86400000);
}

/** When salary should land in a month. Bank holidays are not known, only weekends. */
export function paydayIn(monthKey: string, payday: Payday): string {
  if (typeof payday === 'number') {
    return `${monthKey}-${String(billDay(payday, monthKey)).padStart(2, '0')}`;
  }
  const [y, m] = monthKey.split('-').map(Number);
  let toFind = payday === 'last-working-day' ? 1 : 2;
  for (let day = daysInMonth(monthKey); day > 0; day--) {
    const weekday = new Date(y, m - 1, day).getDay();
    if (weekday !== 0 && weekday !== 6 && --toFind === 0) {
      return `${monthKey}-${String(day).padStart(2, '0')}`;
    }
  }
  return `${monthKey}-01`;
}

function paydayAfter(dateKey: string, payday: Payday): string {
  let month = dateKey.slice(0, 7);
  for (;;) {
    const date = paydayIn(month, payday);
    if (date > dateKey) return date;
    month = shiftMonth(month, 1);
  }
}

/** What a bill will probably cost: the average of its last three payments if it varies. */
export function expectedAmount(rule: RecurringRule, expenses: Expense[]): number {
  if (!rule.varies) return rule.amount;
  const past = expenses
    .filter((e) => e.recurringRuleId === rule.id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 3);
  if (past.length === 0) return rule.amount;
  return Math.round(past.reduce((sum, e) => sum + e.amount, 0) / past.length);
}

export interface UpcomingBill {
  rule: RecurringRule;
  dueDate: string;
  amount: number;
}

/** Unpaid bills due before a date, including any already late this month. */
export function upcomingBills(
  rules: RecurringRule[],
  expenses: Expense[],
  todayKey: string,
  before: string
): UpcomingBill[] {
  const bills: UpcomingBill[] = [];
  for (const rule of rules) {
    if (!rule.active) continue;
    for (let month = todayKey.slice(0, 7); month <= before.slice(0, 7); month = shiftMonth(month, 1)) {
      if (rule.lastProcessedMonth && rule.lastProcessedMonth >= month) continue;
      const dueDate = `${month}-${String(billDay(rule.dayOfMonth, month)).padStart(2, '0')}`;
      if (dueDate < before) bills.push({rule, dueDate, amount: expectedAmount(rule, expenses)});
    }
  }
  return bills.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export interface Plan {
  /** When this period's money started, as an ISO time. */
  since: string;
  /** The day the money has to last until. */
  until: string;
  income: number;
  savings: number;
  spent: number;
  spentToday: number;
  bills: UpcomingBill[];
  billsTotal: number;
  left: number;
  daysLeft: number;
  /** Negative when today has gone over. */
  safeToday: number;
  salaryDue: boolean;
  /** True until the first salary, when "income" is a share of it. */
  estimated: boolean;
}

/**
 * What to count on until the first payday: an even share of a month's free money, plus the bills
 * still to come.
 */
export function shareUntilPayday(
  salary: Salary,
  rules: RecurringRule[],
  expenses: Expense[],
  todayKey: string
): number {
  const until = paydayAfter(todayKey, salary.payday);
  const start = paydayIn(shiftMonth(until.slice(0, 7), -1), salary.payday);
  const total = (amounts: number[]) => amounts.reduce((sum, n) => sum + n, 0);
  const monthlyBills = total(rules.filter((r) => r.active).map((r) => expectedAmount(r, expenses)));
  const toCome = total(upcomingBills(rules, expenses, todayKey, until).map((b) => b.amount));
  const free = Math.max(0, salary.amount - salary.savings - monthlyBills);
  return Math.round((free * daysBetween(todayKey, until)) / daysBetween(start, until) + toCome);
}

interface PlanInput {
  settings: AppSettings;
  incomes: Income[];
  expenses: Expense[];
  unsorted: UnsortedPayment[];
  rules: RecurringRule[];
  todayKey: string;
}

/** Null when there is no salary or budget yet, or no starting amount for this period. */
export function makePlan({
  settings,
  incomes,
  expenses,
  unsorted,
  rules,
  todayKey,
}: PlanInput): Plan | null {
  const {salary, monthlyBudget} = settings;
  let since: string;
  let until: string;
  let income: number;
  let savings = 0;
  let estimated = false;

  if (salary) {
    const last = [...incomes].sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
    if (!last) return null;
    const lastDay = toLocalDateKey(last.timestamp);
    // Salary can come a few days early, so skip a payday that close to the last one.
    until = paydayAfter(last.kind === 'salary' ? addDays(lastDay, 10) : lastDay, salary.payday);
    since = last.timestamp;
    income = last.amount;
    if (last.kind === 'salary') savings = salary.savings;
    estimated = last.kind === 'estimate';
  } else if (monthlyBudget) {
    const [y, m] = todayKey.split('-').map(Number);
    since = new Date(y, m - 1, 1).toISOString();
    until = toLocalDateKey(new Date(y, m, 1));
    income = monthlyBudget;
  } else {
    return null;
  }

  const paid = [
    ...expenses.map((e) => ({timestamp: e.timestamp, amount: e.amount})),
    ...unsorted.map((u) => ({timestamp: u.timestamp, amount: u.amount ?? 0})),
  ].filter((p) => p.timestamp >= since);
  const total = (items: Array<{amount: number}>) => items.reduce((sum, i) => sum + i.amount, 0);

  const spent = total(paid);
  const spentToday = total(paid.filter((p) => toLocalDateKey(p.timestamp) === todayKey));
  const bills = upcomingBills(rules, expenses, todayKey, until);
  const billsTotal = total(bills);
  const left = income - savings - spent - billsTotal;
  const daysLeft = Math.max(1, daysBetween(todayKey, until));

  return {
    since,
    until,
    income,
    savings,
    spent,
    spentToday,
    bills,
    billsTotal,
    left,
    daysLeft,
    // Android repeats this sum in SafeToSpend.java for the widget.
    safeToday: (left + spentToday) / daysLeft - spentToday,
    salaryDue: salary !== null && todayKey >= until,
    estimated,
  };
}

export interface DateRange {
  from: string;
  to: string;
}

/** The spending period "offset" months from now: payday to payday, or a calendar month. */
export function periodRange(
  offset: number,
  settings: AppSettings,
  incomes: Income[],
  todayKey: string
): DateRange {
  const thisMonth = todayKey.slice(0, 7);
  const {salary} = settings;
  if (!salary) {
    return {
      from: `${shiftMonth(thisMonth, offset)}-01`,
      to: `${shiftMonth(thisMonth, offset + 1)}-01`,
    };
  }
  const salaryDays = incomes
    .filter((i) => i.kind === 'salary')
    .map((i) => toLocalDateKey(i.timestamp));
  const start = (month: string) => {
    const expected = paydayIn(month, salary.payday);
    const actual = salaryDays.find((d) => Math.abs(daysBetween(expected, d)) <= 10);
    if (actual) return actual;
    // Salary is a few days late, so the old period is still running.
    const late = daysBetween(expected, todayKey);
    return salaryDays.length > 0 && late >= 0 && late <= 10 ? addDays(todayKey, 1) : expected;
  };
  const current = start(thisMonth) <= todayKey ? thisMonth : shiftMonth(thisMonth, -1);
  return {
    from: start(shiftMonth(current, offset)),
    to: start(shiftMonth(current, offset + 1)),
  };
}
