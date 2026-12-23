import {BudgetStatus, BudgetSummary, Category, Expense} from '../types/expense';
import {toLocalMonthKey} from './formatters';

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
