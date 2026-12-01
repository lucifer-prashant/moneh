import {AppSettings, Category, Expense, FilterState, PaymentMethod, RecurringRule} from '../types/expense';

export const DEFAULT_CATEGORIES: Category[] = [
  {id: 'cat_food', name: 'Food & Chai', iconKey: 'utensils', colorHex: '#10B981', order: 0, archived: false, monthlyLimit: 8000},
  {id: 'cat_groceries', name: 'Groceries', iconKey: 'shopping-bag', colorHex: '#34D399', order: 1, archived: false, monthlyLimit: 6000},
  {id: 'cat_transport', name: 'Transport', iconKey: 'car', colorHex: '#38BDF8', order: 2, archived: false, monthlyLimit: 4000},
  {id: 'cat_utilities', name: 'Bills & Power', iconKey: 'zap', colorHex: '#F59E0B', order: 3, archived: false, monthlyLimit: 5000},
  {id: 'cat_housing', name: 'Rent & Home', iconKey: 'home', colorHex: '#818CF8', order: 4, archived: false, monthlyLimit: 18000},
  {id: 'cat_shopping', name: 'Shopping', iconKey: 'tag', colorHex: '#F472B6', order: 5, archived: false, monthlyLimit: 5000},
  {id: 'cat_health', name: 'Health', iconKey: 'heart-pulse', colorHex: '#FB7185', order: 6, archived: false, monthlyLimit: null},
  {id: 'cat_invest', name: 'Investments', iconKey: 'trending-up', colorHex: '#2DD4BF', order: 7, archived: false, monthlyLimit: null},
  {id: 'cat_subs', name: 'Subscriptions', iconKey: 'repeat', colorHex: '#A78BFA', order: 8, archived: false, monthlyLimit: 2000},
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethod[] = [
  {id: 'pm_upi', name: 'UPI', iconKey: 'smartphone', order: 0, archived: false},
  {id: 'pm_cash', name: 'Cash', iconKey: 'banknote', order: 1, archived: false},
  {id: 'pm_credit', name: 'Credit card', iconKey: 'credit-card', order: 2, archived: false},
  {id: 'pm_debit', name: 'Debit card', iconKey: 'card', order: 3, archived: false},
  {id: 'pm_bank', name: 'Bank transfer', iconKey: 'landmark', order: 4, archived: false},
];

export const DEFAULT_TAGS: string[] = [
  'Essential',
  'Work',
  'Split',
  'Impulse',
  'Family',
  'Travel',
];

export const DEFAULT_RECURRING_RULES: RecurringRule[] = [
  {
    id: 'rec_rent',
    title: 'Rent',
    amount: 15000,
    categoryId: 'cat_housing',
    paymentMethodId: 'pm_bank',
    dayOfMonth: 1,
    autoLog: false,
    active: true,
  },
  {
    id: 'rec_electricity',
    title: 'Electricity',
    amount: 1850,
    categoryId: 'cat_utilities',
    paymentMethodId: 'pm_upi',
    dayOfMonth: 5,
    autoLog: false,
    active: true,
  },
  {
    id: 'rec_internet',
    title: 'Internet',
    amount: 999,
    categoryId: 'cat_utilities',
    paymentMethodId: 'pm_upi',
    dayOfMonth: 10,
    autoLog: false,
    active: true,
  },
  {
    id: 'rec_subs',
    title: 'Subscriptions',
    amount: 649,
    categoryId: 'cat_subs',
    paymentMethodId: 'pm_credit',
    dayOfMonth: 15,
    autoLog: false,
    active: true,
  },
  {
    id: 'rec_invest',
    title: 'Monthly investments',
    amount: 5000,
    categoryId: 'cat_invest',
    paymentMethodId: 'pm_bank',
    dayOfMonth: 7,
    autoLog: false,
    active: true,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  currencySymbol: '₹',
  currencyPosition: 'prefix',
  decimals: 0,
  numberFormat: 'en-IN',
  monthlyBudget: 45000,
  launchIntoQuickEntry: false,
  quickEntryShowPayment: true,
  quickEntryShowTags: false,
  quickEntryShowNote: false,
  defaultCategoryId: 'cat_food',
  defaultPaymentMethodId: 'pm_upi',
  hapticsEnabled: true,
  security: {
    pinEnabled: false,
    pinLength: 4,
    pinHash: '',
    pinSalt: '',
    biometricEnabled: false,
    allowQuickEntryBypass: true,
  },
};

export const DEFAULT_FILTER_STATE: FilterState = {
  searchQuery: '',
  datePreset: '30d',
  customStart: '',
  customEnd: '',
  categoryIds: [],
  paymentMethodIds: [],
  tags: [],
  timeOfDay: 'all',
  minAmount: '',
  maxAmount: '',
  sortBy: 'newest',
};

export const CATEGORY_COLOR_SWATCHES = [
  '#10B981',
  '#34D399',
  '#2DD4BF',
  '#38BDF8',
  '#818CF8',
  '#A78BFA',
  '#F472B6',
  '#FB7185',
  '#F59E0B',
  '#F97316',
];

export function createSampleExpenses(): Expense[] {
  const now = new Date();
  const entries: Array<{
    daysAgo: number;
    hour: number;
    minute: number;
    amount: number;
    cat: string;
    pm: string;
    tags: string[];
    note: string;
  }> = [
    {daysAgo: 0, hour: 9, minute: 15, amount: 85, cat: 'cat_food', pm: 'pm_upi', tags: ['Essential'], note: 'Morning filter coffee & poha'},
    {daysAgo: 0, hour: 13, minute: 40, amount: 340, cat: 'cat_food', pm: 'pm_upi', tags: ['Work'], note: 'Office lunch thali'},
    {daysAgo: 0, hour: 18, minute: 10, amount: 180, cat: 'cat_transport', pm: 'pm_cash', tags: ['Essential'], note: 'Auto rickshaw'},
    {daysAgo: 1, hour: 8, minute: 30, amount: 620, cat: 'cat_groceries', pm: 'pm_upi', tags: ['Essential', 'Family'], note: 'Fresh produce & milk'},
    {daysAgo: 1, hour: 19, minute: 50, amount: 490, cat: 'cat_food', pm: 'pm_credit', tags: ['Split'], note: 'Dinner roll & juice'},
    {daysAgo: 2, hour: 11, minute: 20, amount: 1250, cat: 'cat_utilities', pm: 'pm_upi', tags: ['Essential'], note: 'Mobile recharge + gas cylinder'},
    {daysAgo: 2, hour: 21, minute: 5, amount: 260, cat: 'cat_food', pm: 'pm_upi', tags: ['Impulse'], note: 'Late night ice cream'},
    {daysAgo: 3, hour: 16, minute: 12, amount: 2450, cat: 'cat_shopping', pm: 'pm_credit', tags: [], note: 'Running socks & USB-C cable'},
    {daysAgo: 4, hour: 10, minute: 5, amount: 5000, cat: 'cat_invest', pm: 'pm_bank', tags: ['Essential'], note: 'Index fund SIP'},
    {daysAgo: 5, hour: 14, minute: 25, amount: 420, cat: 'cat_health', pm: 'pm_debit', tags: ['Essential'], note: 'Pharmacy vitamins'},
    {daysAgo: 6, hour: 20, minute: 15, amount: 1380, cat: 'cat_food', pm: 'pm_credit', tags: ['Split'], note: 'Weekend dinner with friends'},
    {daysAgo: 7, hour: 9, minute: 45, amount: 150, cat: 'cat_transport', pm: 'pm_upi', tags: [], note: 'Metro card top-up'},
    {daysAgo: 8, hour: 17, minute: 30, amount: 1450, cat: 'cat_groceries', pm: 'pm_upi', tags: ['Essential'], note: 'Weekly pantry restock'},
    {daysAgo: 10, hour: 12, minute: 15, amount: 649, cat: 'cat_subs', pm: 'pm_credit', tags: ['Essential'], note: 'Streaming & cloud storage'},
    {daysAgo: 12, hour: 19, minute: 0, amount: 999, cat: 'cat_utilities', pm: 'pm_upi', tags: ['Essential'], note: 'Fiber broadband bill'},
    {daysAgo: 14, hour: 15, minute: 40, amount: 3100, cat: 'cat_shopping', pm: 'pm_debit', tags: ['Family'], note: 'Kitchen blender replacement'},
    {daysAgo: 16, hour: 11, minute: 10, amount: 1850, cat: 'cat_utilities', pm: 'pm_upi', tags: ['Essential'], note: 'Electricity bill'},
    {daysAgo: 18, hour: 13, minute: 5, amount: 280, cat: 'cat_food', pm: 'pm_cash', tags: [], note: 'Street dosa & chai'},
    {daysAgo: 21, hour: 10, minute: 0, amount: 15000, cat: 'cat_housing', pm: 'pm_bank', tags: ['Essential'], note: 'Monthly apartment rent'},
    {daysAgo: 24, hour: 18, minute: 45, amount: 740, cat: 'cat_transport', pm: 'pm_credit', tags: ['Work'], note: 'Airport cab share'},
    {daysAgo: 27, hour: 20, minute: 30, amount: 920, cat: 'cat_groceries', pm: 'pm_upi', tags: ['Essential'], note: 'Organic fruits & coffee beans'},
  ];

  return entries.map((item, idx) => {
    const dt = new Date(now);
    dt.setDate(now.getDate() - item.daysAgo);
    dt.setHours(item.hour, item.minute, 0, 0);
    const iso = dt.toISOString();
    return {
      id: `sample_${idx}_${dt.getTime()}`,
      amount: item.amount,
      categoryId: item.cat,
      paymentMethodId: item.pm,
      timestamp: iso,
      tags: item.tags,
      note: item.note,
      createdAt: iso,
      updatedAt: iso,
    };
  });
}
