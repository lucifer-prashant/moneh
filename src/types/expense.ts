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

export interface Expense {
  id: string;
  amount: number;
  categoryId: string;
  paymentMethodId: string;
  timestamp: string; // ISO string
  tags: string[];
  note: string;
  recurringRuleId?: string;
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
  defaultPaymentMethodId: string;
  hapticsEnabled: boolean;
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
