import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  createSampleExpenses,
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SETTINGS,
  DEFAULT_TAGS,
} from '../data/defaults';
import {
  AppSettings,
  Category,
  Expense,
  Income,
  Payee,
  PaymentMethod,
  RecurringRule,
  UnsortedPayment,
} from '../types/expense';
import {computeBudgets} from '../utils/analytics';
import {
  applyCaptures,
  CaptureOp,
  CaptureState,
  fileKnown,
  fileRest,
  fileUnsorted,
  isCaptured,
  markSettled,
  unfile,
} from '../utils/capture';
import {
  findPayee,
  joinPayees,
  mergePayees,
  rememberPayee,
  separatePayee,
} from '../utils/payees';
import {toLocalDateKey, toLocalMonthKey} from '../utils/formatters';
import {billDay} from '../utils/months';
import {moveInstamart} from '../utils/corrections';
import {joinSplit, PartDraft, SplitChange, splitExpense} from '../utils/split';
import {persist} from '../utils/platform';

const KEYS = {
  expenses: 'slatetap_v1_expenses',
  categories: 'slatetap_v1_categories',
  paymentMethods: 'slatetap_v1_payment_methods',
  tags: 'slatetap_v1_tags',
  recurring: 'slatetap_v1_recurring',
  settings: 'slatetap_v1_settings',
  payees: 'slatetap_v1_payees',
  unsorted: 'slatetap_v1_unsorted',
  incomes: 'slatetap_v1_incomes',
  instamartMoved: 'slatetap_v1_instamart_moved',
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
  type: 'added' | 'deleted' | 'dismissed' | 'recategorized' | 'split';
  label: string;
  /** Added or deleted. When one tap filed several payments, all of them. */
  expenses?: Expense[];
  dismissed?: UnsortedPayment[];
  /** Before their category changed, or before a split. */
  before?: {expenses: Expense[]; rules: RecurringRule[]; payees: Payee[]};
  /** What was remembered before a payment was sorted, so that undo forgets the wrong choice. */
  payees?: Payee[];
}

export function useExpenseStore() {
  const [expenses, setExpenses] = useState<Expense[]>(() =>
    readJson<Expense[]>(KEYS.expenses, [])
  );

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
    readJson<RecurringRule[]>(KEYS.recurring, [])
  );

  const [payees, setPayees] = useState<Payee[]>(() =>
    mergePayees(readJson<Payee[]>(KEYS.payees, []))
  );

  const [unsorted, setUnsorted] = useState<UnsortedPayment[]>(() =>
    readJson<UnsortedPayment[]>(KEYS.unsorted, [])
  );

  const [incomes, setIncomes] = useState<Income[]>(() => readJson<Income[]>(KEYS.incomes, []));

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

  // The app can stay open in the background for days, so "today" has to move on.
  const [todayKey, setTodayKey] = useState(() => toLocalDateKey(new Date()));
  useEffect(() => {
    const refresh = () => setTodayKey(toLocalDateKey(new Date()));
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const [undoState, setUndoState] = useState<UndoState | null>(null);

  // Sync changes to localStorage
  useEffect(() => {
    void persist(KEYS.expenses, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    void persist(KEYS.categories, JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    void persist(KEYS.paymentMethods, JSON.stringify(paymentMethods));
  }, [paymentMethods]);

  useEffect(() => {
    void persist(KEYS.tags, JSON.stringify(tags));
  }, [tags]);

  useEffect(() => {
    void persist(KEYS.recurring, JSON.stringify(recurringRules));
  }, [recurringRules]);

  useEffect(() => {
    void persist(KEYS.settings, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    void persist(KEYS.payees, JSON.stringify(payees));
  }, [payees]);

  useEffect(() => {
    void persist(KEYS.unsorted, JSON.stringify(unsorted));
  }, [unsorted]);

  useEffect(() => {
    void persist(KEYS.incomes, JSON.stringify(incomes));
  }, [incomes]);

  // Auto-log recurring rules that have autoLog === true when due this month
  useEffect(() => {
    const now = new Date();
    const currentMonthKey = toLocalMonthKey(now);
    const todayDay = now.getDate();

    const toAutoLog = recurringRules.filter(
      (r) =>
        r.active &&
        r.autoLog &&
        billDay(r.dayOfMonth, currentMonthKey) <= todayDay &&
        (r.lastProcessedMonth ?? '') < currentMonthKey
    );

    if (toAutoLog.length === 0) return;

    const newExpenses: Expense[] = toAutoLog.map((rule) => {
      const dt = new Date(now.getFullYear(), now.getMonth(), billDay(rule.dayOfMonth, currentMonthKey), 9, 0, 0, 0);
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
  }, [recurringRules, todayKey]);

  const dueRecurringRules = useMemo(() => {
    const now = new Date();
    const currentMonthKey = toLocalMonthKey(now);
    const todayDay = now.getDate();
    return recurringRules.filter(
      (r) =>
        r.active &&
        !r.autoLog &&
        billDay(r.dayOfMonth, currentMonthKey) <= todayDay &&
        (r.lastProcessedMonth ?? '') < currentMonthKey
    );
  }, [recurringRules, todayKey]);

  const latest = useRef({expenses, unsorted, payees, rules: recurringRules, categories, paymentMethods});
  latest.current = {expenses, unsorted, payees, rules: recurringRules, categories, paymentMethods};

  const setCaptureState = useCallback((next: CaptureState) => {
    latest.current = {...latest.current, ...next};
    setExpenses(next.expenses);
    setUnsorted(next.unsorted);
    setPayees(next.payees);
    setRecurringRules(next.rules);
  }, []);

  /** Takes in what Android captured. Resolves once it is safely stored, with what is left to sort. */
  const takeCaptures = useCallback(
    async (ops: CaptureOp[]) => {
      const next = applyCaptures(latest.current, ops, {...latest.current, now: new Date()});
      setCaptureState(next);
      await Promise.all([
        persist(KEYS.expenses, JSON.stringify(next.expenses)),
        persist(KEYS.unsorted, JSON.stringify(next.unsorted)),
        persist(KEYS.payees, JSON.stringify(next.payees)),
        persist(KEYS.recurring, JSON.stringify(next.rules)),
      ]);
      return next.unsorted;
    },
    [setCaptureState]
  );

  useEffect(() => {
    if (localStorage.getItem(KEYS.instamartMoved)) return;
    void persist(KEYS.instamartMoved, '1');
    const {expenses, payees, categories} = latest.current;
    if (!categories.some((c) => c.id === 'cat_groceries' && !c.archived)) return;
    const {moved, payees: corrected} = moveInstamart(expenses, payees);
    const ids = new Set(moved.map((e) => e.id));
    setCaptureState({
      ...latest.current,
      payees: corrected,
      expenses: expenses.map((e) => (ids.has(e.id) ? {...e, categoryId: 'cat_groceries'} : e)),
    });
    if (moved.length === 0) return;
    setUndoState({
      type: 'recategorized',
      before: {expenses: moved, rules: [], payees},
      label: `${moved.length} Instamart moved to Groceries`,
    });
  }, [setCaptureState]);

  // Two entries for one shop can appear when either of them changes.
  useEffect(() => setPayees(mergePayees), [payees]);

  // Sorting or correcting one payment can answer for others that are still waiting.
  useEffect(() => {
    const {unsorted: waiting, payees: payeesBefore} = latest.current;
    const next = fileKnown(latest.current, {...latest.current, now: new Date()});
    if (next.unsorted.length === waiting.length) return;
    const left = new Set(next.unsorted.map((u) => u.id));
    const filed = new Set(waiting.filter((u) => !left.has(u.id)).map((u) => `cap_${u.id}`));
    setCaptureState(next);
    setUndoState({
      type: 'added',
      expenses: next.expenses.filter((e) => filed.has(e.id)),
      label: `${filed.size} ${filed.size === 1 ? 'payment' : 'payments'} sorted`,
      payees: payeesBefore,
    });
  }, [payees, unsorted, setCaptureState]);

  const sortPayment = useCallback(
    (id: string, choice: {categoryId: string; amount?: number; name?: string; remember: boolean}) => {
      const context = {...latest.current, now: new Date()};
      const {payees: payeesBefore, unsorted: waiting} = latest.current;
      let next = fileUnsorted(latest.current, id, choice, context);
      const expense = next.expenses.find((e) => e.id === `cap_${id}`);
      if (!expense) return;
      if (choice.remember) next = fileRest(next, expense.payeeKey ?? '', choice.categoryId, context);
      const left = new Set(next.unsorted.map((u) => u.id));
      const filed = new Set(waiting.filter((u) => !left.has(u.id)).map((u) => `cap_${u.id}`));
      const expenses = next.expenses.filter((e) => filed.has(e.id));
      setCaptureState(next);
      const name = categories.find((c) => c.id === choice.categoryId)?.name ?? 'Expense';
      setUndoState({
        type: 'added',
        expenses,
        label:
          expenses.length > 1
            ? `${expenses.length} payments · ${name}`
            : `${settings.currencySymbol}${expense.amount} · ${name}`,
        payees: payeesBefore,
      });
    },
    [setCaptureState, categories, settings.currencySymbol]
  );

  const dismissPayments = useCallback((ids: string[]) => {
    const dismissed = latest.current.unsorted.filter((u) => ids.includes(u.id));
    setUnsorted((prev) => prev.filter((u) => !ids.includes(u.id)));
    setUndoState({
      type: 'dismissed',
      dismissed,
      label: dismissed.length === 1 ? 'Payment removed' : `${dismissed.length} payments removed`,
    });
  }, []);

  /** Moves expenses to a category, along with the bills they came from. */
  const recategorize = useCallback((ids: string[], categoryId: string) => {
    const {expenses, rules, payees} = latest.current;
    const changed = expenses.filter((e) => ids.includes(e.id));
    const ruleIds = new Set(changed.map((e) => e.recurringRuleId));
    const owners = new Set(changed.map((e) => findPayee(payees, e.payeeKey ?? '')?.key));
    const updatedAt = new Date().toISOString();
    setExpenses((prev) =>
      prev.map((e) => (ids.includes(e.id) ? {...e, categoryId, updatedAt} : e))
    );
    setRecurringRules((prev) => prev.map((r) => (ruleIds.has(r.id) ? {...r, categoryId} : r)));
    setPayees((prev) => prev.map((p) => (owners.has(p.key) ? {...p, categoryId} : p)));
    setUndoState({
      type: 'recategorized',
      before: {expenses: changed, rules: rules.filter((r) => ruleIds.has(r.id)), payees},
      label: `${changed.length} ${changed.length === 1 ? 'expense' : 'expenses'} changed`,
    });
  }, []);

  const savePayee = useCallback((payee: Payee) => {
    setPayees((prev) => prev.map((p) => (p.key === payee.key ? payee : p)));
  }, []);

  const forgetPayee = useCallback((key: string) => {
    setPayees((prev) => prev.filter((p) => p.key !== key));
  }, []);

  const joinDuplicates = useCallback((group: Payee[], categoryId: string) => {
    setPayees((prev) => joinPayees(prev, group, categoryId));
  }, []);

  const keepApart = useCallback((group: Payee[]) => {
    setPayees((prev) => prev.map((p) => (group.includes(p) ? {...p, apart: true} : p)));
  }, []);

  const splitPayee = useCallback((payee: Payee, key: string) => {
    setPayees((prev) => separatePayee(prev, payee, key));
  }, []);

  const addIncome = useCallback((kind: 'salary' | 'estimate', amount: number) => {
    const now = new Date();
    // Covers everything spent that day.
    now.setHours(0, 0, 0, 0);
    setIncomes((prev) => [
      ...prev.filter((i) => i.kind === 'salary'),
      {id: `inc_${Date.now()}`, kind, amount, timestamp: now.toISOString()},
    ]);
  }, []);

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
        expenses: [newExpense],
        label: `Logged ${settings.currencySymbol}${input.amount} · ${catName}`,
      });

      return {expense: newExpense, crossedAlerts};
    },
    [expenses, categories, settings.monthlyBudget, settings.currencySymbol]
  );

  /** With "learn", a new category also counts for the next payments to the same payee. */
  const updateExpense = useCallback((id: string, patch: Partial<Expense>, learn = true) => {
    const before = latest.current.expenses.find((e) => e.id === id);
    // Correcting a captured payment teaches the app for next time.
    if (before?.payeeKey) {
      const after = {...before, ...patch};
      const known = findPayee(latest.current.payees, before.payeeKey);
      const newCategory = learn && after.categoryId !== before.categoryId;
      // A note on one order must not rename a shop with many UPI IDs.
      const newName = after.note !== before.note && !known?.also?.length;
      if (newCategory || newName) {
        setPayees((prev) =>
          rememberPayee(prev, before.payeeKey ?? '', {
            name: newName ? after.note : known?.name || after.note,
            categoryId: newCategory ? after.categoryId : (known ?? before).categoryId,
            amount: after.amount,
          })
        );
      }
    }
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
        expenses: [target],
        label: `Deleted ${settings.currencySymbol}${target.amount}`,
      });
    },
    [expenses, settings.currencySymbol]
  );

  const applySplit = useCallback((change: SplitChange, label: string) => {
    const {rules, payees} = latest.current;
    const removed = new Set(change.removed.map((e) => e.id));
    setExpenses((prev) => [...change.added, ...prev.filter((e) => !removed.has(e.id))]);
    setRecurringRules(change.rules);
    setUndoState({
      type: 'split',
      expenses: change.added,
      before: {expenses: change.removed, rules, payees},
      label,
    });
  }, []);

  const splitInParts = useCallback(
    (expense: Expense, parts: PartDraft[]) => {
      const {expenses, rules} = latest.current;
      applySplit(
        splitExpense(expenses, rules, expense, parts, new Date()),
        parts.length === 1
          ? `${settings.currencySymbol}${parts[0].amount} is your share`
          : `Split into ${parts.length} parts`
      );
    },
    [applySplit, settings.currencySymbol]
  );

  /** Turns the parts back into the payment they came from. */
  const joinParts = useCallback(
    (part: Expense) => {
      if (!part.split) return;
      const {expenses, rules} = latest.current;
      applySplit(joinSplit(expenses, rules, part, new Date()), 'Split undone');
    },
    [applySplit]
  );

  const performUndo = useCallback(() => {
    if (!undoState) return;
    const {type, expenses: touched = [], dismissed = [], before} = undoState;
    if (type === 'split') {
      const added = new Set(touched.map((e) => e.id));
      const settled = new Map(before?.rules.map((r) => [r.id, r.lastProcessedMonth]));
      setExpenses((prev) => [...(before?.expenses ?? []), ...prev.filter((e) => !added.has(e.id))]);
      setRecurringRules((prev) =>
        prev.map((r) => (settled.has(r.id) ? {...r, lastProcessedMonth: settled.get(r.id)} : r))
      );
    } else if (type === 'dismissed') {
      setUnsorted((prev) => [...dismissed, ...prev]);
    } else if (type === 'recategorized') {
      const category = new Map(
        [...(before?.expenses ?? []), ...(before?.rules ?? [])].map((x) => [x.id, x.categoryId])
      );
      setExpenses((prev) =>
        prev.map((e) => ({...e, categoryId: category.get(e.id) ?? e.categoryId}))
      );
      setRecurringRules((prev) =>
        prev.map((r) => ({...r, categoryId: category.get(r.id) ?? r.categoryId}))
      );
      if (before) setPayees(before.payees);
    } else if (type === 'deleted') {
      setExpenses((prev) => [...touched, ...prev]);
    } else if (touched.some(isCaptured)) {
      const payees = undoState.payees ?? latest.current.payees;
      setCaptureState(touched.reduce(unfile, {...latest.current, payees}));
    } else {
      const ids = new Set(touched.map((e) => e.id));
      const ruleIds = new Set(touched.map((e) => e.recurringRuleId));
      setExpenses((prev) => prev.filter((e) => !ids.has(e.id)));
      setRecurringRules((prev) =>
        prev.map((r) => (ruleIds.has(r.id) ? {...r, lastProcessedMonth: undefined} : r))
      );
    }
    setUndoState(null);
  }, [undoState, setCaptureState]);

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
    (rule: RecurringRule, amount: number) => {
      addExpense({
        amount,
        categoryId: rule.categoryId,
        paymentMethodId: rule.paymentMethodId,
        timestamp: new Date().toISOString(),
        tags: ['Recurring'],
        note: rule.title,
        recurringRuleId: rule.id,
      });
      setRecurringRules((prev) => markSettled(prev, rule.id, toLocalDateKey(new Date())));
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
    setExpenses(createSampleExpenses());
    setUndoState(null);
  }, []);

  const clearAllExpenses = useCallback(() => {
    setExpenses([]);
    setUndoState(null);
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
        payees,
        unsorted,
        incomes,
        settings: {
          ...settings,
          security: DEFAULT_SETTINGS.security,
        },
      },
      null,
      2
    );
  }, [expenses, categories, paymentMethods, tags, recurringRules, payees, unsorted, incomes, settings]);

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
      if (Array.isArray(parsed.payees)) setPayees(parsed.payees);
      if (Array.isArray(parsed.unsorted)) setUnsorted(parsed.unsorted);
      if (Array.isArray(parsed.incomes)) setIncomes(parsed.incomes);
      setExpenses(parsed.expenses);
      setUndoState(null);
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
    todayKey,
    payees,
    unsorted,
    incomes,
    takeCaptures,
    sortPayment,
    dismissPayments,
    recategorize,
    savePayee,
    forgetPayee,
    joinDuplicates,
    keepApart,
    splitPayee,
    addIncome,
    addExpense,
    updateExpense,
    deleteExpense,
    splitInParts,
    joinParts,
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
