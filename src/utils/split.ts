import {Expense, RecurringRule, SplitInfo} from '../types/expense';
import {isCaptured, settledMonth} from './capture';
import {toLocalDateKey} from './formatters';
import {billDay, shiftMonth} from './months';
import {plain} from './payees';
import {daysBetween} from './plan';

/**
 * One payment for several things becomes several expenses, one for each part, so totals, filters
 * and alerts need no special rules. Each part remembers the payment it came from.
 */
export interface PartDraft {
  /** Set when this part was there before. */
  id?: string;
  amount: number;
  note: string;
  categoryId: string;
  /** Set when it pays the bill that findBill finds: which month of it. */
  billMonth?: string;
}

export const splitInfo = (e: Expense): SplitInfo =>
  e.split ?? {
    id: e.id,
    amount: e.amount,
    note: e.note,
    categoryId: e.categoryId,
    payeeKey: e.payeeKey,
    recurringRuleId: e.recurringRuleId,
  };

export const partsOf = (expenses: Expense[], e: Expense): Expense[] =>
  e.split ? expenses.filter((other) => other.split?.id === e.split?.id) : [e];

/** Counted in hundredths, because 0.1 + 0.2 is not 0.3. */
export const leftOver = (total: number, amounts: number[]): number =>
  (Math.round(total * 100) - amounts.reduce((sum, n) => sum + Math.round(n * 100), 0)) / 100;

export interface BillMatch {
  rule: RecurringRule;
  /** Months this could pay, the likeliest first. */
  months: Array<{
    month: string;
    /** Added for that month without an email, so this part takes its place. */
    replaces: Expense[];
  }>;
}

/** Everything but this payment, with what its parts had replaced put back. */
function without(expenses: Expense[], original: Expense): Expense[] {
  const parts = partsOf(expenses, original);
  return [...parts.flatMap((e) => e.replaced ?? []), ...expenses.filter((e) => !parts.includes(e))];
}

/** Bills are often paid a few days early or late. */
const NEAR_DAYS = 7;

/** The bill a part looks like it pays, unless other payments have paid it. */
export function findBill(
  expenses: Expense[],
  rules: RecurringRule[],
  original: Expense,
  part: {amount: number; note: string; categoryId: string},
): BillMatch | undefined {
  const name = ` ${plain(part.note)} `;
  const active = rules.filter((r) => r.active);
  const rule =
    active.find((r) => plain(r.title) !== '' && name.includes(` ${plain(r.title)} `)) ??
    active.find(
      (r) => part.amount > 0 && r.amount === part.amount && r.categoryId === part.categoryId,
    );
  if (!rule) return undefined;
  const paidOn = toLocalDateKey(original.timestamp);
  const own = paidOn.slice(0, 7);
  const nearest = settledMonth(rule, paidOn);
  const due = `${nearest}-${String(billDay(rule.dayOfMonth, nearest)).padStart(2, '0')}`;
  const isNear = Math.abs(daysBetween(paidOn, due)) <= NEAR_DAYS;
  const paid = without(expenses, original).filter((e) => e.recurringRuleId === rule.id);
  const months = [...new Set(isNear ? [nearest, own] : [own, nearest])]
    .map((month) => ({
      month,
      replaces: paid.filter(
        (e) => (e.billMonth ?? settledMonth(rule, toLocalDateKey(e.timestamp))) === month,
      ),
    }))
    .filter(({replaces}) => !replaces.some((e) => isCaptured(e) || e.split));
  return months.length > 0 ? {rule, months} : undefined;
}

export interface SplitChange {
  removed: Expense[];
  added: Expense[];
  rules: RecurringRule[];
}

/** Bills that only these parts had paid are due again. */
function reopenBills(rules: RecurringRule[], parts: Expense[]): RecurringRule[] {
  return rules.map((r) => {
    const part = parts.find((e) => e.recurringRuleId === r.id && e.billMonth);
    if (!part?.billMonth || part.replaced?.length || part.split?.recurringRuleId === r.id) return r;
    return r.lastProcessedMonth === part.billMonth
      ? {...r, lastProcessedMonth: shiftMonth(part.billMonth, -1)}
      : r;
  });
}

function change(
  expenses: Expense[],
  original: Expense,
  added: Expense[],
  rules: RecurringRule[],
): SplitChange {
  const before = partsOf(expenses, original);
  const restored = before.flatMap((e) => e.replaced ?? []);
  const replaced = new Set(added.flatMap((e) => e.replaced ?? []).map((e) => e.id));
  return {
    removed: [...before, ...expenses.filter((e) => replaced.has(e.id))],
    added: [...added, ...restored.filter((e) => !replaced.has(e.id))],
    rules,
  };
}

export function splitExpense(
  expenses: Expense[],
  rules: RecurringRule[],
  original: Expense,
  drafts: PartDraft[],
  now: Date,
): SplitChange {
  const info = splitInfo(original);
  const before = partsOf(expenses, original);
  const free = [
    info.id,
    ...Array.from({length: drafts.length + before.length}, (_, i) => `${info.id}_${i + 2}`),
  ].filter((id) => !drafts.some((d) => d.id === id));
  // The first part keeps the payment's own id, so that its email is not added again.
  const added = drafts.map((d): Expense => {
    const base = before.find((e) => e.id === d.id) ?? original;
    const bill = d.billMonth ? findBill(expenses, rules, original, d) : undefined;
    const pays = bill?.months.find((m) => m.month === d.billMonth);
    return {
      ...base,
      id: d.id ?? free.shift()!,
      amount: d.amount,
      note: d.note.trim(),
      categoryId: d.categoryId,
      recurringRuleId: pays && bill?.rule.id,
      billMonth: pays?.month,
      replaced: pays?.replaces,
      payeeKey: undefined,
      split: info,
      updatedAt: now.toISOString(),
    };
  });
  const settled = reopenBills(rules, before).map((r) => {
    const month = added.find((e) => e.recurringRuleId === r.id)?.billMonth;
    return month && month > (r.lastProcessedMonth ?? '') ? {...r, lastProcessedMonth: month} : r;
  });
  return change(expenses, original, added, settled);
}

/** Turns the parts back into the payment they came from. */
export function joinSplit(
  expenses: Expense[],
  rules: RecurringRule[],
  part: Expense,
  now: Date,
): SplitChange {
  const whole: Expense = {
    ...part,
    ...splitInfo(part),
    payeeKey: part.split?.payeeKey,
    recurringRuleId: part.split?.recurringRuleId,
    split: undefined,
    billMonth: undefined,
    replaced: undefined,
    updatedAt: now.toISOString(),
  };
  return change(expenses, part, [whole], reopenBills(rules, partsOf(expenses, part)));
}
