import {
  BudgetStatus,
  BudgetSummary,
  Category,
  DailySummary,
  DatePreset,
  Expense,
  FilterState,
  PaymentMethod,
} from '../types/expense';
import {formatDateFriendly, toLocalDateKey, toLocalMonthKey} from './formatters';

export function getDateBoundsForPreset(
  preset: DatePreset,
  customStart: string,
  customEnd: string
): {startKey: string | null; endKey: string | null} {
  const now = new Date();
  const todayKey = toLocalDateKey(now);

  if (preset === 'today') {
    return {startKey: todayKey, endKey: todayKey};
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return {startKey: toLocalDateKey(start), endKey: todayKey};
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return {startKey: toLocalDateKey(start), endKey: todayKey};
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {startKey: toLocalDateKey(start), endKey: todayKey};
  }
  if (preset === 'custom') {
    return {
      startKey: customStart || null,
      endKey: customEnd || null,
    };
  }
  return {startKey: null, endKey: null};
}

export function filterExpenses(
  expenses: Expense[],
  filter: FilterState,
  categories: Category[],
  paymentMethods: PaymentMethod[]
): Expense[] {
  const {startKey, endKey} = getDateBoundsForPreset(
    filter.datePreset,
    filter.customStart,
    filter.customEnd
  );
  const q = filter.searchQuery.trim().toLowerCase();
  const minVal = filter.minAmount !== '' ? Number(filter.minAmount) : null;
  const maxVal = filter.maxAmount !== '' ? Number(filter.maxAmount) : null;
  const catMap = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
  const pmMap = new Map(paymentMethods.map((p) => [p.id, p.name.toLowerCase()]));

  const filtered = expenses.filter((exp) => {
    const dateKey = toLocalDateKey(exp.timestamp);
    if (startKey && dateKey < startKey) return false;
    if (endKey && dateKey > endKey) return false;

    if (filter.categoryIds.length > 0 && !filter.categoryIds.includes(exp.categoryId)) {
      return false;
    }
    if (
      filter.paymentMethodIds.length > 0 &&
      !filter.paymentMethodIds.includes(exp.paymentMethodId)
    ) {
      return false;
    }
    if (filter.tags.length > 0 && !filter.tags.some((t) => exp.tags.includes(t))) {
      return false;
    }

    if (filter.timeOfDay !== 'all') {
      const hr = new Date(exp.timestamp).getHours();
      if (filter.timeOfDay === 'morning' && !(hr >= 5 && hr < 12)) return false;
      if (filter.timeOfDay === 'afternoon' && !(hr >= 12 && hr < 17)) return false;
      if (filter.timeOfDay === 'evening' && !(hr >= 17 && hr < 21)) return false;
      if (filter.timeOfDay === 'night' && !(hr >= 21 || hr < 5)) return false;
    }

    if (minVal !== null && Number.isFinite(minVal) && exp.amount < minVal) return false;
    if (maxVal !== null && Number.isFinite(maxVal) && exp.amount > maxVal) return false;

    if (q) {
      const catName = catMap.get(exp.categoryId) ?? '';
      const pmName = pmMap.get(exp.paymentMethodId) ?? '';
      const hay = `${exp.note} ${exp.tags.join(' ')} ${catName} ${pmName} ${exp.amount}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (filter.sortBy === 'newest') {
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    }
    if (filter.sortBy === 'oldest') {
      return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    }
    if (filter.sortBy === 'highest') {
      return b.amount - a.amount;
    }
    return a.amount - b.amount;
  });
}

export function computeDailySummary(
  allExpenses: Expense[],
  scopedExpenses: Expense[]
): DailySummary {
  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = toLocalDateKey(yest);

  let todayTotal = 0;
  let yesterdayTotal = 0;
  for (const exp of allExpenses) {
    const dk = toLocalDateKey(exp.timestamp);
    if (dk === todayKey) todayTotal += exp.amount;
    else if (dk === yestKey) yesterdayTotal += exp.amount;
  }

  const deltaVsYesterday = todayTotal - yesterdayTotal;
  const deltaPercent =
    yesterdayTotal > 0 ? Math.round(((todayTotal - yesterdayTotal) / yesterdayTotal) * 100) : null;

  const byDay = new Map<string, number>();
  let scopedSum = 0;
  for (const exp of scopedExpenses) {
    const dk = toLocalDateKey(exp.timestamp);
    byDay.set(dk, (byDay.get(dk) ?? 0) + exp.amount);
    scopedSum += exp.amount;
  }

  let highestDay: DailySummary['highestDay'] = null;
  for (const [dateKey, amount] of byDay.entries()) {
    if (!highestDay || amount > highestDay.amount) {
      highestDay = {dateKey, label: formatDateFriendly(dateKey), amount};
    }
  }

  const activeDaysCount = byDay.size;
  const avgDaily = activeDaysCount > 0 ? scopedSum / activeDaysCount : 0;

  return {
    todayTotal,
    yesterdayTotal,
    deltaVsYesterday,
    deltaPercent,
    avgDaily,
    highestDay,
    activeDaysCount,
  };
}

export function getBudgetStatus(percent: number): BudgetStatus {
  if (percent >= 100) return 'exceeded';
  if (percent >= 80) return 'warning';
  return 'normal';
}

export function computeBudgets(
  allExpenses: Expense[],
  categories: Category[],
  overallLimit: number | null
): BudgetSummary {
  const monthKey = toLocalMonthKey(new Date());
  const monthExpenses = allExpenses.filter((e) => toLocalMonthKey(e.timestamp) === monthKey);

  const overallSpent = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
  const overallPercent =
    overallLimit && overallLimit > 0 ? Math.round((overallSpent / overallLimit) * 100) : 0;
  const overallStatus: BudgetStatus =
    overallLimit && overallLimit > 0 ? getBudgetStatus(overallPercent) : 'none';

  const spentByCat = new Map<string, number>();
  for (const e of monthExpenses) {
    spentByCat.set(e.categoryId, (spentByCat.get(e.categoryId) ?? 0) + e.amount);
  }

  const categoryBudgets = categories
    .filter((c) => !c.archived && c.monthlyLimit && c.monthlyLimit > 0)
    .map((category) => {
      const limit = category.monthlyLimit!;
      const spent = spentByCat.get(category.id) ?? 0;
      const percent = Math.round((spent / limit) * 100);
      return {
        category,
        limit,
        spent,
        percent,
        status: getBudgetStatus(percent),
      };
    })
    .sort((a, b) => b.percent - a.percent);

  const alerts: BudgetSummary['alerts'] = [];
  if (overallLimit && overallLimit > 0 && overallStatus !== 'normal') {
    alerts.push({
      id: 'overall',
      label: 'Monthly Budget',
      percent: overallPercent,
      status: overallStatus === 'exceeded' ? 'exceeded' : 'warning',
      spent: overallSpent,
      limit: overallLimit,
    });
  }

  for (const cb of categoryBudgets) {
    if (cb.status === 'warning' || cb.status === 'exceeded') {
      alerts.push({
        id: cb.category.id,
        label: cb.category.name,
        percent: cb.percent,
        status: cb.status,
        spent: cb.spent,
        limit: cb.limit,
      });
    }
  }

  return {
    monthKey,
    overallLimit,
    overallSpent,
    overallPercent,
    overallStatus,
    categoryBudgets,
    alerts,
  };
}

export interface TrendPoint {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export function computeTrendSeries(
  expenses: Expense[],
  preset: DatePreset,
  customStart: string,
  customEnd: string
): TrendPoint[] {
  const {startKey, endKey} = getDateBoundsForPreset(preset, customStart, customEnd);
  const now = new Date();

  // If 'all' spans > 45 days, group by month; otherwise group by day
  if (preset === 'all' && expenses.length > 0) {
    const byMonth = new Map<string, {amount: number; count: number}>();
    for (const e of expenses) {
      const mk = toLocalMonthKey(e.timestamp);
      const cur = byMonth.get(mk) ?? {amount: 0, count: 0};
      cur.amount += e.amount;
      cur.count += 1;
      byMonth.set(mk, cur);
    }
    return Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => {
        const [y, m] = key.split('-').map(Number);
        const label = new Date(y, m - 1, 1).toLocaleDateString([], {
          month: 'short',
          year: '2-digit',
        });
        return {key, label, ...val};
      });
  }

  const endDate = endKey ? new Date(`${endKey}T12:00:00`) : now;
  const startDate = startKey
    ? new Date(`${startKey}T12:00:00`)
    : new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - 13);

  const dayMap = new Map<string, {amount: number; count: number}>();
  for (const e of expenses) {
    const dk = toLocalDateKey(e.timestamp);
    const cur = dayMap.get(dk) ?? {amount: 0, count: 0};
    cur.amount += e.amount;
    cur.count += 1;
    dayMap.set(dk, cur);
  }

  const points: TrendPoint[] = [];
  const cursor = new Date(startDate);
  let safety = 0;
  while (cursor <= endDate && safety < 95) {
    const dk = toLocalDateKey(cursor);
    const val = dayMap.get(dk) ?? {amount: 0, count: 0};
    const label = cursor.toLocaleDateString([], {day: 'numeric', month: 'short'});
    points.push({key: dk, label, ...val});
    cursor.setDate(cursor.getDate() + 1);
    safety++;
  }
  return points;
}

export function computeCategoryBreakdown(expenses: Expense[], categories: Category[]) {
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byCat = new Map<string, {amount: number; count: number}>();
  for (const e of expenses) {
    const cur = byCat.get(e.categoryId) ?? {amount: 0, count: 0};
    cur.amount += e.amount;
    cur.count += 1;
    byCat.set(e.categoryId, cur);
  }

  const catMap = new Map(categories.map((c) => [c.id, c]));
  return Array.from(byCat.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId) ?? {
        id: categoryId,
        name: 'Other',
        iconKey: 'tag',
        colorHex: '#64748B',
        order: 99,
        archived: false,
      };
      return {
        category: cat,
        amount: data.amount,
        count: data.count,
        percent: total > 0 ? (data.amount / total) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export function computePaymentMethodBreakdown(
  expenses: Expense[],
  paymentMethods: PaymentMethod[]
) {
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byPm = new Map<string, {amount: number; count: number}>();
  for (const e of expenses) {
    const cur = byPm.get(e.paymentMethodId) ?? {amount: 0, count: 0};
    cur.amount += e.amount;
    cur.count += 1;
    byPm.set(e.paymentMethodId, cur);
  }

  const pmMap = new Map(paymentMethods.map((p) => [p.id, p]));
  return Array.from(byPm.entries())
    .map(([paymentMethodId, data]) => {
      const method = pmMap.get(paymentMethodId) ?? {
        id: paymentMethodId,
        name: 'Other',
        iconKey: 'wallet',
        order: 99,
        archived: false,
      };
      return {
        method,
        amount: data.amount,
        count: data.count,
        percent: total > 0 ? (data.amount / total) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export function computeCalendarHeatmap(expenses: Expense[], weeks = 12) {
  const totalDays = weeks * 7;
  const today = new Date();
  // Align end of grid to Saturday of current week
  const end = new Date(today);
  end.setDate(today.getDate() + (6 - today.getDay()));
  const start = new Date(end);
  start.setDate(end.getDate() - (totalDays - 1));

  const dayTotals = new Map<string, {amount: number; count: number}>();
  for (const e of expenses) {
    const dk = toLocalDateKey(e.timestamp);
    const cur = dayTotals.get(dk) ?? {amount: 0, count: 0};
    cur.amount += e.amount;
    cur.count += 1;
    dayTotals.set(dk, cur);
  }

  let maxAmount = 0;
  const cells: Array<{
    dateKey: string;
    label: string;
    amount: number;
    count: number;
    isFuture: boolean;
    weekday: number;
  }> = [];

  const todayKey = toLocalDateKey(today);
  const cursor = new Date(start);
  for (let i = 0; i < totalDays; i++) {
    const dk = toLocalDateKey(cursor);
    const entry = dayTotals.get(dk) ?? {amount: 0, count: 0};
    const isFuture = dk > todayKey;
    if (!isFuture && entry.amount > maxAmount) maxAmount = entry.amount;
    cells.push({
      dateKey: dk,
      label: cursor.toLocaleDateString([], {day: 'numeric', month: 'short', year: 'numeric'}),
      amount: entry.amount,
      count: entry.count,
      isFuture,
      weekday: cursor.getDay(),
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return {cells, maxAmount};
}

export function computeDayHourMatrix(expenses: Expense[]) {
  // 7 weekdays (Mon..Sun) x 4 time blocks (Night 0-5, Morning 5-12, Afternoon 12-17, Evening 17-24)
  const blocks = [
    {id: 'morning', label: '5am–12pm'},
    {id: 'afternoon', label: '12pm–5pm'},
    {id: 'evening', label: '5pm–9pm'},
    {id: 'night', label: '9pm–5am'},
  ] as const;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const grid: number[][] = Array.from({length: 7}, () => [0, 0, 0, 0]);
  let maxVal = 0;

  for (const e of expenses) {
    const dt = new Date(e.timestamp);
    const jsDay = dt.getDay(); // 0=Sun..6=Sat
    const dayIdx = jsDay === 0 ? 6 : jsDay - 1;
    const hr = dt.getHours();
    let blockIdx = 3;
    if (hr >= 5 && hr < 12) blockIdx = 0;
    else if (hr >= 12 && hr < 17) blockIdx = 1;
    else if (hr >= 17 && hr < 21) blockIdx = 2;

    grid[dayIdx][blockIdx] += e.amount;
    if (grid[dayIdx][blockIdx] > maxVal) maxVal = grid[dayIdx][blockIdx];
  }

  return {days, blocks, grid, maxVal};
}
