import {PluginListenerHandle, registerPlugin} from '@capacitor/core';
import {AppSettings, Category, Expense, Payee, RecurringRule} from '../types/expense';
import {CaptureOp} from './capture';
import {formatCurrency} from './formatters';
import {addDays, Plan, upcomingBills} from './plan';

export interface NativeStatus {
  /** Notification access, which makes payments show up at once. */
  access: boolean;
  notifications: boolean;
  gmail: boolean;
  account: string;
  needsSignIn: boolean;
  /** Bank emails that did not match any known wording. */
  unreadable: number;
  error: string;
  checked: number;
}

export interface ReadEmail {
  at: number;
  subject: string;
  result: string;
  unread: boolean;
}

/** The Android side of the app: SlateTapPlugin.java. */
export const SlateTap = registerPlugin<{
  status(): Promise<NativeStatus>;
  connectGmail(): Promise<void>;
  disconnectGmail(): Promise<{revoked: boolean}>;
  checkMail(): Promise<void>;
  mailLog(): Promise<{emails: ReadEmail[]}>;
  openAccessSettings(): Promise<void>;
  askForNotifications(): Promise<void>;
  addWidget(): Promise<{asked: boolean}>;
  pending(): Promise<{ops: CaptureOp[]}>;
  sync(options: {snapshot?: object; readUpTo?: number}): Promise<void>;
  dismiss(options: {id: string}): Promise<void>;
  addListener(event: 'capture', fn: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'open', fn: (data: {screen: string}) => void): Promise<PluginListenerHandle>;
}>('SlateTap');

const REMIND_DAYS_AHEAD = 60;

/** Everything Android needs to file payments, draw the widget and post reminders by itself. */
export function makeSnapshot({
  categories,
  payees,
  expenses,
  rules,
  settings,
  plan,
  todayKey,
}: {
  categories: Category[];
  payees: Payee[];
  expenses: Expense[];
  rules: RecurringRule[];
  settings: AppSettings;
  plan: Plan | null;
  todayKey: string;
}) {
  const uses = new Map<string, number>();
  for (const e of expenses) uses.set(e.categoryId, (uses.get(e.categoryId) ?? 0) + 1);
  const locked = settings.security.pinEnabled;

  const reminders = upcomingBills(rules, expenses, todayKey, addDays(todayKey, REMIND_DAYS_AHEAD)).map(
    ({rule, dueDate, amount}) => ({
      id: `bill_${rule.id}_${dueDate}`,
      date: addDays(dueDate, -1),
      title: `${rule.title} is due tomorrow`,
      text: `${rule.varies ? 'About ' : ''}${formatCurrency(amount, settings)}`,
      open: 'bills',
    })
  );
  if (settings.salary && plan) {
    reminders.push({
      id: `payday_${plan.until}`,
      date: plan.until,
      title: 'Salary in?',
      text: 'Start your new month',
      open: 'salary',
    });
  }

  return {
    currency: settings.currencySymbol,
    locale: settings.numberFormat,
    locked,
    categories: categories
      .filter((c) => !c.archived)
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.order - b.order)
      .map(({id, name}) => ({id, name})),
    payees: Object.fromEntries(
      payees.map(({key, name, categoryId, ask, max}) => [key, {name, categoryId, ask, max}])
    ),
    plan: plan && {left: plan.left, spentToday: plan.spentToday, asOf: todayKey, payday: plan.until},
    reminders,
  };
}
