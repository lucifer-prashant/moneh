import {
  Category,
  Expense,
  Payee,
  PaymentMethod,
  RecurringRule,
  UnsortedPayment,
} from '../types/expense';
import {toLocalDateKey} from './formatters';
import {billDay, shiftMonth} from './months';
import {daysBetween} from './plan';

/** What the Android side saw while the app was closed. See CaptureStore.java. */
export type CaptureOp = {seq: number; id: string} & (
  | {
      op: 'payment';
      amount?: number;
      payee: string;
      key: string;
      card: boolean;
      at: number;
      categoryId?: string;
      /** From the months before Gmail was connected. */
      old?: boolean;
    }
  | {op: 'category'; categoryId: string}
  | {op: 'undo'}
  | {op: 'autopay'; amount: number; payee: string; key: string; day: number; old?: boolean}
);

export interface CaptureState {
  expenses: Expense[];
  unsorted: UnsortedPayment[];
  payees: Payee[];
  rules: RecurringRule[];
}

interface CaptureContext {
  categories: Category[];
  paymentMethods: PaymentMethod[];
  now: Date;
}

const SAME_PAYMENT_MS = 20 * 60 * 1000;

export const capturedId = (id: string) => `cap_${id}`;
export const isCaptured = (expense: Expense) => expense.id.startsWith('cap_');

/** "Mrs ASHA RAO" becomes "Asha Rao". */
export function tidyName(raw: string): string {
  const name = raw.replace(/^(mr|mrs|ms|miss|dr|shri|smt|m\/s)\.?\s+(?=\S)/i, '').trim();
  if (name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  return name
    .toLowerCase()
    .replace(/(^|[\s.&-])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase());
}

export function rememberPayee(
  payees: Payee[],
  key: string,
  patch: {name?: string; categoryId: string; amount: number},
): Payee[] {
  if (!key) return payees;
  const known = payees.find((p) => p.key === key);
  const next: Payee = {
    key,
    name: patch.name || known?.name || '',
    categoryId: patch.categoryId,
    ask: known?.ask ?? false,
    max: Math.max(known?.max ?? 0, patch.amount),
  };
  return known ? payees.map((p) => (p.key === key ? next : p)) : [...payees, next];
}

/** At least this much of a UPI ID must be showing before it can identify anyone. */
const MIN_VPA = 4;

/**
 * True when two keys look like the same payee. The bank does not write a payee the same way every
 * time: people have several UPI IDs, and the visible part of an ID and the name both get cut off.
 * PaymentParser.samePayee does the same on the Android side.
 */
export function samePayee(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [nameA, idA = ''] = a.split('|');
  const [nameB, idB = ''] = b.split('|');
  if (nameA && nameA === nameB) return true;
  const visible = (id: string) => id.split('@')[0].length;
  return (
    Math.min(visible(idA), visible(idB)) >= MIN_VPA &&
    (idA.endsWith(idB) || idB.endsWith(idA)) &&
    (nameA.startsWith(nameB) || nameB.startsWith(nameA))
  );
}

/** Who a key belongs to. Nobody, if the ones it could be are filed differently. */
export function findPayee(payees: Payee[], key: string): Payee | undefined {
  const exact = payees.find((p) => p.key === key);
  if (exact) return exact;
  const alike = payees.filter((p) => samePayee(p.key, key));
  if (alike.some((p) => p.ask || p.categoryId !== alike[0].categoryId)) return undefined;
  return alike.sort((a, b) => b.max - a.max)[0];
}

/** ₹2,000 to the chai stall is worth a question. */
export const isUnusual = (payee: Payee, amount: number) => amount > 500 && amount > payee.max * 3;

function paymentMethodFor(card: boolean, {paymentMethods}: CaptureContext): string {
  const wanted = card ? 'pm_debit' : 'pm_upi';
  return (paymentMethods.find((p) => p.id === wanted) ?? paymentMethods[0])?.id ?? '';
}

const nameOf = (key: string) => key.split('|')[0];

function matchBill(rules: RecurringRule[], key: string): RecurringRule | undefined {
  if (!key) return undefined;
  return (
    rules.find((r) => r.active && r.payeeKey === key) ??
    rules.find((r) => {
      const title = r.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
      return (
        r.active && !r.payeeKey && title.length >= 4 && ` ${nameOf(key)} `.includes(` ${title} `)
      );
    })
  );
}

/** The month a payment settles. Rent for the 1st is often paid a few days early. */
function settledMonth(rule: RecurringRule, paidOn: string): string {
  const month = paidOn.slice(0, 7);
  const distance = (m: string) =>
    Math.abs(daysBetween(paidOn, `${m}-${String(billDay(rule.dayOfMonth, m)).padStart(2, '0')}`));
  return [month, shiftMonth(month, 1), shiftMonth(month, -1)].sort(
    (a, b) => distance(a) - distance(b),
  )[0];
}

export function markSettled(
  rules: RecurringRule[],
  id: string,
  paidOn: string,
  key?: string,
): RecurringRule[] {
  return rules.map((r) => {
    if (r.id !== id) return r;
    const month = settledMonth(r, paidOn);
    return {
      ...r,
      payeeKey: key || r.payeeKey,
      lastProcessedMonth:
        r.lastProcessedMonth && r.lastProcessedMonth > month ? r.lastProcessedMonth : month,
    };
  });
}

/** Turns a payment waiting to be sorted into an expense. */
export function fileUnsorted(
  state: CaptureState,
  id: string,
  choice: {categoryId: string; amount?: number; name?: string; remember: boolean},
  context: CaptureContext,
): CaptureState {
  const item = state.unsorted.find((u) => u.id === id);
  const amount = item?.amount ?? choice.amount;
  if (!item || !amount) return state;
  const known = findPayee(state.payees, item.key);
  const name = choice.name?.trim() || known?.name || tidyName(item.payee);
  const nowIso = context.now.toISOString();
  return {
    ...state,
    unsorted: state.unsorted.filter((u) => u.id !== id),
    expenses: [
      {
        id: capturedId(id),
        amount,
        categoryId: choice.categoryId,
        paymentMethodId: paymentMethodFor(item.card, context),
        timestamp: item.timestamp,
        tags: [],
        note: name,
        payeeKey: item.key,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      ...state.expenses,
    ],
    payees: choice.remember
      ? rememberPayee(state.payees, item.key, {name, categoryId: choice.categoryId, amount})
      : state.payees,
  };
}

/** Files the other payments waiting from the same payee, except unusually large ones. */
export function fileRest(
  state: CaptureState,
  key: string,
  categoryId: string,
  context: CaptureContext,
): CaptureState {
  return state.unsorted.reduce((next, u) => {
    const known = findPayee(state.payees, u.key);
    if (!known || !samePayee(u.key, key) || u.amount === null || isUnusual(known, u.amount)) {
      return next;
    }
    return fileUnsorted(next, u.id, {categoryId, remember: false}, context);
  }, state);
}

/** Files everything waiting from payees you have sorted before. */
export function fileKnown(state: CaptureState, context: CaptureContext): CaptureState {
  return state.unsorted.reduce((next, u) => {
    const known = u.undone ? undefined : findPayee(state.payees, u.key);
    if (!known || known.ask || u.amount === null || isUnusual(known, u.amount)) return next;
    if (!context.categories.some((c) => c.id === known.categoryId && !c.archived)) return next;
    return fileUnsorted(next, u.id, {categoryId: known.categoryId, remember: false}, context);
  }, state);
}

/** Puts a captured expense back in the list to sort. */
export function unfile(state: CaptureState, expense: Expense): CaptureState {
  return {
    ...state,
    expenses: state.expenses.filter((e) => e.id !== expense.id),
    unsorted: [
      {
        id: expense.id.replace(/^cap_/, ''),
        amount: expense.amount,
        payee: expense.note,
        key: expense.payeeKey ?? '',
        card: expense.paymentMethodId === 'pm_debit',
        timestamp: expense.timestamp,
        undone: true,
      },
      ...state.unsorted,
    ],
  };
}

function applyPayment(
  state: CaptureState,
  op: Extract<CaptureOp, {op: 'payment'}>,
  context: CaptureContext,
): CaptureState {
  const timestamp = new Date(op.at).toISOString();
  if (
    state.unsorted.some((u) => u.id === op.id) ||
    state.expenses.some((e) => e.id === capturedId(op.id))
  ) {
    return state;
  }
  const amount = op.amount ?? null;
  const queued: CaptureState = {
    ...state,
    unsorted: [
      {id: op.id, amount, payee: op.payee, key: op.key, card: op.card, timestamp},
      ...state.unsorted,
    ],
  };
  if (amount === null) return queued;

  // You may have typed this payment in already.
  const typed = state.expenses.find(
    (e) =>
      !isCaptured(e) &&
      !e.payeeKey &&
      e.amount === amount &&
      (Math.abs(new Date(e.timestamp).getTime() - op.at) <= SAME_PAYMENT_MS ||
        // Something typed in for an earlier day rarely has the right time.
        (!!op.old &&
          e.paymentMethodId !== 'pm_cash' &&
          toLocalDateKey(e.timestamp) === toLocalDateKey(timestamp))),
  );
  if (typed) {
    const known = state.payees.some((p) => p.key === op.key);
    return {
      ...state,
      expenses: state.expenses.map((e) => (e.id === typed.id ? {...e, payeeKey: op.key} : e)),
      payees: known
        ? state.payees
        : rememberPayee(state.payees, op.key, {
            name: typed.note || tidyName(op.payee),
            categoryId: typed.categoryId,
            amount,
          }),
    };
  }

  const bill = matchBill(state.rules, op.key);
  if (bill) {
    const paidOn = toLocalDateKey(timestamp);
    const month = settledMonth(bill, paidOn);
    const autoId = `exp_rec_${bill.id}_${month}`;
    const filed = fileUnsorted(
      // The app may have added this bill by itself on its day.
      {...queued, expenses: queued.expenses.filter((e) => e.id !== autoId)},
      op.id,
      {categoryId: bill.categoryId, name: bill.title, remember: false},
      context,
    );
    return {
      ...filed,
      expenses: filed.expenses.map((e) =>
        e.id === capturedId(op.id) ? {...e, recurringRuleId: bill.id} : e,
      ),
      rules: markSettled(state.rules, bill.id, paidOn, op.key).map((r) =>
        r.id === bill.id && !r.varies && !op.old ? {...r, amount} : r,
      ),
    };
  }

  // You may have sorted this payee after Android read the email, so look again.
  const known = findPayee(state.payees, op.key);
  const exists = context.categories.some((c) => c.id === known?.categoryId && !c.archived);
  if (known && exists && !known.ask && !isUnusual(known, amount)) {
    const choice = {categoryId: known.categoryId, remember: known.key === op.key};
    return fileUnsorted(queued, op.id, choice, context);
  }
  return op.categoryId
    ? fileUnsorted(queued, op.id, {categoryId: op.categoryId, remember: true}, context)
    : queued;
}

export function applyCaptures(
  start: CaptureState,
  ops: CaptureOp[],
  context: CaptureContext,
): CaptureState {
  return ops.reduce((state, op) => {
    const expense = state.expenses.find((e) => e.id === capturedId(op.id));
    switch (op.op) {
      case 'payment':
        return applyPayment(state, op, context);
      case 'category':
        if (!context.categories.some((c) => c.id === op.categoryId)) return state;
        if (!expense)
          return fileUnsorted(state, op.id, {categoryId: op.categoryId, remember: true}, context);
        return {
          ...state,
          expenses: state.expenses.map((e) =>
            e === expense ? {...e, categoryId: op.categoryId} : e,
          ),
          payees: rememberPayee(state.payees, expense.payeeKey ?? '', {
            name: expense.note,
            categoryId: op.categoryId,
            amount: expense.amount,
          }),
        };
      case 'undo':
        return expense ? unfile(state, expense) : state;
      case 'autopay': {
        const existing = matchBill(state.rules, op.key);
        // An old registration says nothing about today's price.
        if (existing && op.old) return state;
        if (existing) {
          return {
            ...state,
            rules: state.rules.map((r) =>
              r === existing ? {...r, amount: op.amount, dayOfMonth: op.day, payeeKey: op.key} : r,
            ),
          };
        }
        const today = toLocalDateKey(context.now);
        const category =
          context.categories.find((c) => c.id === 'cat_subs' && !c.archived) ??
          context.categories[0];
        return {
          ...state,
          rules: [
            ...state.rules,
            {
              id: `rec_${op.id}`,
              title: tidyName(op.payee),
              amount: op.amount,
              categoryId: category?.id ?? '',
              paymentMethodId: paymentMethodFor(true, context),
              dayOfMonth: op.day,
              autoLog: false,
              active: true,
              payeeKey: op.key,
              lastProcessedMonth: op.day < Number(today.slice(8)) ? today.slice(0, 7) : undefined,
            },
          ],
        };
      }
    }
  }, start);
}
