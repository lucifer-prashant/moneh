import {AppSettings, Category, Expense, Income, RecurringRule} from '../types/expense';
import {formatCurrency, toLocalDateKey} from './formatters';
import {trackedFrom} from './insights';
import {daysBetween, periodRange} from './plan';

/** Categories this small are not worth an alert. */
const WORTH_ALERTING = 500;

export interface CategoryPace {
  category: Category;
  spent: number;
  count: number;
  /** All of last month. */
  last: number;
}

/** What each category has cost this month against all of last month, leaving out bills. */
export function categoryPace(
  expenses: Expense[],
  categories: Category[],
  settings: AppSettings,
  incomes: Income[],
  todayKey: string,
): CategoryPace[] {
  const now = periodRange(0, settings, incomes, todayKey);
  const before = periodRange(-1, settings, incomes, todayKey);
  if (!trackedFrom(expenses, before.from)) return [];
  const paces = new Map(
    categories.map((category) => [category.id, {category, spent: 0, count: 0, last: 0}]),
  );
  for (const e of expenses) {
    const pace = paces.get(e.categoryId);
    if (!pace || e.recurringRuleId) continue;
    const day = toLocalDateKey(e.timestamp);
    if (day >= now.from && day < now.to) {
      pace.spent += e.amount;
      pace.count += 1;
    } else if (day >= before.from && day < before.to) {
      pace.last += e.amount;
    }
  }
  return [...paces.values()].filter((p) => p.last >= WORTH_ALERTING);
}

/** One expense that matches last month's, such as rent, says nothing. */
const isOver = (p: CategoryPace) => p.count > 1 && p.spent > p.last;

export interface HeadsUp {
  key: string;
  text: string;
  detail: string;
  categoryId?: string;
  payee?: string;
}

export function findHeadsUps(
  expenses: Expense[],
  categories: Category[],
  rules: RecurringRule[],
  settings: AppSettings,
  incomes: Income[],
  todayKey: string,
): HeadsUp[] {
  if (settings.headsUps === false) return [];
  const money = (n: number) => formatCurrency(n, settings);
  const {from, to} = periodRange(0, settings, incomes, todayKey);
  const daysLeft = daysBetween(todayKey, to);
  const over = categoryPace(expenses, categories, settings, incomes, todayKey)
    .filter(isOver)
    .map((p) => ({
      key: `category_${p.category.id}`,
      text: `${p.category.name} is past last month's total`,
      detail: `${money(p.spent)} against ${money(p.last)}, ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go`,
      categoryId: p.category.id,
    }));
  const dearer = rules.flatMap((rule) => {
    if (rule.varies) return [];
    const [latest, earlier] = expenses
      .filter((e) => e.recurringRuleId === rule.id)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    if (!latest || !earlier || latest.amount <= earlier.amount) return [];
    if (toLocalDateKey(latest.timestamp) < from) return [];
    return [
      {
        key: `bill_${rule.id}`,
        text: `${rule.title} went up by ${money(latest.amount - earlier.amount)}`,
        detail: `${money(earlier.amount)} to ${money(latest.amount)}`,
        payee: (latest.note || rule.title).trim().toLowerCase(),
      },
    ];
  });
  return [...dearer, ...over];
}

/** Text for the first alert that adding an expense sets off. */
export function newHeadsUp(before: HeadsUp[], after: HeadsUp[]): string | null {
  return after.find((a) => !before.some((b) => b.key === a.key))?.text ?? null;
}
