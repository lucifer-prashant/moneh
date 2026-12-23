export type AppTab = 'add' | 'history' | 'month' | 'bills';

export interface Category {
  id: string;
  name: string;
  iconKey: string;
  colorHex: string;
  order: number;
  archived: boolean;
  monthlyLimit?: number | null;
}

export interface PaymentMethod {
  id: string;
  name: string;
  iconKey: string;
  order: number;
  archived: boolean;
}

/** The whole payment, kept on each of its parts. */
export interface SplitInfo {
  id: string;
  amount: number;
  note: string;
  categoryId: string;
  payeeKey?: string;
  recurringRuleId?: string;
}

export interface Expense {
  id: string;
  amount: number;
  categoryId: string;
  paymentMethodId: string;
  timestamp: string; // ISO string
  tags: string[];
  note: string;
  recurringRuleId?: string;
  /** Set on payments read from the bank's emails. */
  payeeKey?: string;
  /** Set on a part of a split payment. */
  split?: SplitInfo;
  /** YYYY-MM of the bill this part pays. */
  billMonth?: string;
  /** Entries the app or you had added for that bill, which this part stands in for. */
  replaced?: Expense[];
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRule {
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  paymentMethodId: string;
  dayOfMonth: number; // 1 - 31
  autoLog: boolean;
  active: boolean;
  lastProcessedMonth?: string; // YYYY-MM
  /** The amount changes every time, so "amount" is only a first guess. */
  varies?: boolean;
  payeeKey?: string;
}

/** Someone you pay, and what it is usually for. */
export interface Payee {
  key: string;
  name: string;
  categoryId: string;
  /** Always ask, even though the category is known. */
  ask: boolean;
  /** The largest amount filed so far. */
  max: number;
  /** Other ways the bank writes this payee. */
  also?: string[];
  /** Not the same as others with this name, so never merge it with them. */
  apart?: boolean;
}

/** A payment read from an email that still needs a category. */
export interface UnsortedPayment {
  id: string;
  /** Null when the notification was cut off before the amount. */
  amount: number | null;
  payee: string;
  key: string;
  card: boolean;
  timestamp: string;
  /** You took it back out of a category, so it must not be filed again by itself. */
  undone?: boolean;
}

/**
 * The start of a spending period: a salary, or a share of it for the days left when you set it up.
 * "opening" is an amount typed in version 2.1 and earlier.
 */
export interface Income {
  id: string;
  kind: 'salary' | 'estimate' | 'opening';
  timestamp: string;
  amount: number;
}

export type Payday = 'second-last-working-day' | 'last-working-day' | number;

export interface Salary {
  amount: number;
  payday: Payday;
  /** Kept aside from each salary before working out what is safe to spend. */
  savings: number;
}

export interface SecuritySettings {
  pinEnabled: boolean;
  pinLength: 4 | 6;
  pinHash: string;
  pinSalt: string;
  biometricEnabled: boolean;
  credentialId?: string;
  allowQuickEntryBypass: boolean;
}

export interface AppSettings {
  currencySymbol: string;
  currencyPosition: 'prefix' | 'suffix';
  decimals: 0 | 2;
  numberFormat: 'en-IN' | 'en-US';
  monthlyBudget: number | null;
  salary: Salary | null;
  defaultPaymentMethodId: string;
  hapticsEnabled: boolean;
  /** Alerts when a category passes last month's total or a bill goes up. On unless false. */
  headsUps?: boolean;
  /** Alerts you folded away, each with the start of its month. */
  hiddenHeadsUps?: string[];
  security: SecuritySettings;
}

export type BudgetStatus = 'none' | 'normal' | 'warning' | 'exceeded';

export interface BudgetSummary {
  monthKey: string;
  overallLimit: number | null;
  overallSpent: number;
  overallPercent: number;
  overallStatus: BudgetStatus;
  categoryBudgets: Array<{
    category: Category;
    limit: number;
    spent: number;
    percent: number;
    status: BudgetStatus;
  }>;
  alerts: Array<{
    id: string;
    label: string;
    percent: number;
    status: 'warning' | 'exceeded';
    spent: number;
    limit: number;
  }>;
}
