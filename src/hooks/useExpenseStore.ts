import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  createSampleExpenses,
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_RECURRING_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_TAGS,
} from '../data/defaults';
import {AppSettings, Category, Expense, PaymentMethod, RecurringRule} from '../types/expense';
import {computeBudgets} from '../utils/analytics';
import {toLocalMonthKey} from '../utils/formatters';

const KEYS = {
  expenses: 'slatetap_v1_expenses',
  categories: 'slatetap_v1_categories',
  paymentMethods: 'slatetap_v1_payment_methods',
  tags: 'slatetap_v1_tags',
  recurring: 'slatetap_v1_recurring',
  settings: 'slatetap_v1_settings',
  seeded: 'slatetap_v1_seeded',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface ThresholdNotice {
  label: string;
  status: 'warning' | 'exceeded';
  percent: number;
}

export interface UndoState {
  type: 'added' | 'deleted';
  expense: Expense;
  label: string;
}

export function useExpenseStore() {
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const alreadySeeded = localStorage.getItem(KEYS.seeded);
    const saved = readJson<Expense[] | null>(KEYS.expenses, null);
    if (saved !== null) return saved;
    if (!alreadySeeded) {
      localStorage.setItem(KEYS.seeded, '1');
      return createSampleExpenses();
    }
    return [];
  });

  const [categories, setCategories] = useState<Category[]>(() =>
    readJson<Category[]>(KEYS.categories, DEFAULT_CATEGORIES)
  );

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(() =>
    readJson<PaymentMethod[]>(KEYS.paymentMethods, DEFAULT_PAYMENT_METHODS)
  );

  const [tags, setTags] = useState<string[]>(() =>
    readJson<string[]>(KEYS.tags, DEFAULT_TAGS)
  );

  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>(() =>
    readJson<RecurringRule[]>(KEYS.recurring, DEFAULT_RECURRING_RULES)
  );

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = readJson<Partial<AppSettings>>(KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      security: {
        ...DEFAULT_SETTINGS.security,
        ...(saved.security ?? {}),
      },
    };
  });

  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    const saved = readJson<Partial<AppSettings>>(KEYS.settings, {});
    return !(saved.security?.pinEnabled);
  });

  const [undoState, setUndoState] = useState<UndoState | null>(null);

  // Sync changes to localStorage
  useEffect(() => {
    localStorage.setItem(KEYS.expenses, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem(KEYS.categories, JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    localStorage.setItem(KEYS.paymentMethods, JSON.stringify(paymentMethods));
  }, [paymentMethods]);

  useEffect(() => {
    localStorage.setItem(KEYS.tags, JSON.stringify(tags));
  }, [tags]);

  useEffect(() => {
    localStorage.setItem(KEYS.recurring, JSON.stringify(recurringRules));
  }, [recurringRules]);

  useEffect(() => {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  }, [settings]);

  // Auto-log recurring rules that have autoLog === true when due this month
  useEffect(() => {
    const now = new Date();
    const currentMonthKey = toLocalMonthKey(now);
    const todayDay = now.getDate();

    const toAutoLog = recurringRules.filter(
      (r) =>
        r.active &&
        r.autoLog &&
        r.dayOfMonth <= todayDay &&
        r.lastProcessedMonth !== currentMonthKey
    );

    if (toAutoLog.length === 0) return;

    const newExpenses: Expense[] = toAutoLog.map((rule) => {
      const dt = new Date(now.getFullYear(), now.getMonth(), rule.dayOfMonth, 9, 0, 0, 0);
      const iso = dt.toISOString();
      return {
        id: `exp_rec_${rule.id}_${currentMonthKey}`,
        amount: rule.amount,
        categoryId: rule.categoryId,
        paymentMethodId: rule.paymentMethodId,
        timestamp: iso,
        tags: ['Recurring'],
        note: rule.title,
        recurringRuleId: rule.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });

    setExpenses((prev) => {
      const existingIds = new Set(prev.map((e) => e.id));
      const unique = newExpenses.filter((e) => !existingIds.has(e.id));
      return unique.length > 0 ? [...unique, ...prev] : prev;
    });

    setRecurringRules((prev) =>
      prev.map((r) =>
        toAutoLog.some((logged) => logged.id === r.id)
          ? {...r, lastProcessedMonth: currentMonthKey}
          : r
      )
    );
  }, [recurringRules]);

  const dueRecurringRules = useMemo(() => {
    const now = new Date();
    const currentMonthKey = toLocalMonthKey(now);
    const todayDay = now.getDate();
    return recurringRules.filter(
      (r) =>
        r.active &&
        !r.autoLog &&
        r.dayOfMonth <= todayDay &&
        r.lastProcessedMonth !== currentMonthKey
    );
  }, [recurringRules]);

  const addExpense = useCallback(
    (input: {
      amount: number;
      categoryId: string;
      paymentMethodId: string;
      timestamp?: string;
      tags?: string[];
      note?: string;
      recurringRuleId?: string;
    }): {expense: Expense; crossedAlerts: ThresholdNotice[]} => {
      const nowIso = new Date().toISOString();
      const ts = input.timestamp || nowIso;

      const beforeBudgets = computeBudgets(expenses, categories, settings.monthlyBudget);

      const newExpense: Expense = {
        id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        amount: input.amount,
        categoryId: input.categoryId,
        paymentMethodId: input.paymentMethodId,
        timestamp: ts,
        tags: input.tags ?? [],
        note: input.note?.trim() ?? '',
        recurringRuleId: input.recurringRuleId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextExpenses = [newExpense, ...expenses];
      const afterBudgets = computeBudgets(nextExpenses, categories, settings.monthlyBudget);

      const crossedAlerts: ThresholdNotice[] = [];
      if (toLocalMonthKey(ts) === afterBudgets.monthKey) {
        if (
          afterBudgets.overallStatus !== 'normal' &&
          afterBudgets.overallStatus !== 'none' &&
          afterBudgets.overallStatus !== beforeBudgets.overallStatus
        ) {
          crossedAlerts.push({
            label: 'Monthly Budget',
            status: afterBudgets.overallStatus,
            percent: afterBudgets.overallPercent,
          });
        }
        const beforeCat = beforeBudgets.categoryBudgets.find(
          (cb) => cb.category.id === input.categoryId
        );
        const afterCat = afterBudgets.categoryBudgets.find(
          (cb) => cb.category.id === input.categoryId
        );
        if (
          afterCat &&
          (afterCat.status === 'warning' || afterCat.status === 'exceeded') &&
          (!beforeCat || beforeCat.status !== afterCat.status)
        ) {
          crossedAlerts.push({
            label: afterCat.category.name,
            status: afterCat.status,
            percent: afterCat.percent,
          });
        }
      }

      setExpenses(nextExpenses);
      const catName =
        categories.find((c) => c.id === input.categoryId)?.name ?? 'Expense';
      setUndoState({
        type: 'added',
        expense: newExpense,
        label: `Logged ${settings.currencySymbol}${input.amount} · ${catName}`,
      });

      return {expense: newExpense, crossedAlerts};
    },
    [expenses, categories, settings.monthlyBudget, settings.currencySymbol]
  );

  const updateExpense = useCallback((id: string, patch: Partial<Expense>) => {
    setExpenses((prev) =>
      prev.map((e) =>
        e.id === id ? {...e, ...patch, updatedAt: new Date().toISOString()} : e
      )
    );
  }, []);

  const deleteExpense = useCallback(
    (id: string) => {
      const target = expenses.find((e) => e.id === id);
      if (!target) return;
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      setUndoState({
        type: 'deleted',
        expense: target,
        label: `Deleted ${settings.currencySymbol}${target.amount}`,
      });
    },
    [expenses, settings.currencySymbol]
  );

  const performUndo = useCallback(() => {
    if (!undoState) return;
    if (undoState.type === 'added') {
      setExpenses((prev) => prev.filter((e) => e.id !== undoState.expense.id));
    } else {
      setExpenses((prev) => [undoState.expense, ...prev]);
    }
    setUndoState(null);
  }, [undoState]);

  const dismissUndo = useCallback(() => setUndoState(null), []);

  // Category CRUD
  const saveCategory = useCallback((cat: Omit<Category, 'order'> & {order?: number}) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      if (exists) {
        return prev.map((c) => (c.id === cat.id ? {...c, ...cat} : c));
      }
      return [...prev, {...cat, order: cat.order ?? prev.length}];
    });
  }, []);

  const moveCategoryOrder = useCallback((id: string, dir: -1 | 1) => {
    setCategories((prev) => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((c) => c.id === id);
      const swapIdx = idx + dir;
      if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return prev;
      const copy = [...sorted];
      const temp = copy[idx];
      copy[idx] = copy[swapIdx];
      copy[swapIdx] = temp;
      return copy.map((c, i) => ({...c, order: i}));
    });
  }, []);

  // Payment Method CRUD
  const savePaymentMethod = useCallback(
    (pm: Omit<PaymentMethod, 'order'> & {order?: number}) => {
      setPaymentMethods((prev) => {
        const exists = prev.some((p) => p.id === pm.id);
        if (exists) {
          return prev.map((p) => (p.id === pm.id ? {...p, ...pm} : p));
        }
        return [...prev, {...pm, order: pm.order ?? prev.length}];
      });
    },
    []
  );

  // Tags CRUD
  const addTag = useCallback((tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    setTags((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  }, []);

  const removeTag = useCallback((tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  }, []);

  // Recurring Rules CRUD & Actions
  const saveRecurringRule = useCallback((rule: RecurringRule) => {
    setRecurringRules((prev) => {
      const exists = prev.some((r) => r.id === rule.id);
      if (exists) {
        return prev.map((r) => (r.id === rule.id ? rule : r));
      }
      return [...prev, rule];
    });
  }, []);

  const deleteRecurringRule = useCallback((id: string) => {
    setRecurringRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const markRecurringPaid = useCallback(
    (rule: RecurringRule) => {
      const currentMonthKey = toLocalMonthKey(new Date());
      addExpense({
        amount: rule.amount,
        categoryId: rule.categoryId,
        paymentMethodId: rule.paymentMethodId,
        timestamp: new Date().toISOString(),
        tags: ['Recurring'],
        note: rule.title,
        recurringRuleId: rule.id,
      });
      setRecurringRules((prev) =>
        prev.map((r) =>
          r.id === rule.id ? {...r, lastProcessedMonth: currentMonthKey} : r
        )
      );
    },
    [addExpense]
  );

  const skipRecurringThisMonth = useCallback((ruleId: string) => {
    const currentMonthKey = toLocalMonthKey(new Date());
    setRecurringRules((prev) =>
      prev.map((r) => (r.id === ruleId ? {...r, lastProcessedMonth: currentMonthKey} : r))
    );
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  }, []);

  const updateSecurity = useCallback((patch: Partial<AppSettings['security']>) => {
    setSettings((prev) => ({
      ...prev,
      security: {...prev.security, ...patch},
    }));
  }, []);

  const loadSampleData = useCallback(() => {
    localStorage.setItem(KEYS.seeded, '1');
    setExpenses(createSampleExpenses());
  }, []);

  const clearAllExpenses = useCallback(() => {
    localStorage.setItem(KEYS.seeded, '1');
    setExpenses([]);
  }, []);

  const exportFullBackup = useCallback(() => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        expenses,
        categories,
        paymentMethods,
        tags,
        recurringRules,
        settings: {
          ...settings,
          security: DEFAULT_SETTINGS.security,
        },
      },
      null,
      2
    );
  }, [expenses, categories, paymentMethods, tags, recurringRules, settings]);

  const importFullBackup = useCallback((rawJson: string): {ok: boolean; message: string} => {
    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed.expenses)) {
        return {ok: false, message: 'Invalid backup file: missing expenses list.'};
      }
      if (Array.isArray(parsed.categories)) setCategories(parsed.categories);
      if (Array.isArray(parsed.paymentMethods)) setPaymentMethods(parsed.paymentMethods);
      if (Array.isArray(parsed.tags)) setTags(parsed.tags);
      if (Array.isArray(parsed.recurringRules)) setRecurringRules(parsed.recurringRules);
      if (parsed.settings && typeof parsed.settings === 'object') {
        setSettings((prev) => ({
          ...prev,
          ...parsed.settings,
          security: prev.security,
        }));
      }
      setExpenses(parsed.expenses);
      return {
        ok: true,
        message: `Imported ${parsed.expenses.length} expenses successfully.`,
      };
    } catch {
      return {ok: false, message: 'Could not parse JSON backup file.'};
    }
  }, []);

  const activeCategories = useMemo(
    () => [...categories].filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [categories]
  );

  const activePaymentMethods = useMemo(
    () =>
      [...paymentMethods].filter((p) => !p.archived).sort((a, b) => a.order - b.order),
    [paymentMethods]
  );

  return {
    expenses,
    categories,
    activeCategories,
    paymentMethods,
    activePaymentMethods,
    tags,
    recurringRules,
    dueRecurringRules,
    settings,
    isUnlocked,
    setIsUnlocked,
    undoState,
    addExpense,
    updateExpense,
    deleteExpense,
    performUndo,
    dismissUndo,
    saveCategory,
    moveCategoryOrder,
    savePaymentMethod,
    addTag,
    removeTag,
    saveRecurringRule,
    deleteRecurringRule,
    markRecurringPaid,
    skipRecurringThisMonth,
    updateSettings,
    updateSecurity,
    loadSampleData,
    clearAllExpenses,
    exportFullBackup,
    importFullBackup,
  };
}
