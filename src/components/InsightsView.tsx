import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Plus,
  Repeat,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {
  AppSettings,
  Category,
  Expense,
  FilterState,
  PaymentMethod,
  RecurringRule,
} from '../types/expense';
import {
  computeBudgets,
  computeCalendarHeatmap,
  computeCategoryBreakdown,
  computeDailySummary,
  computeDayHourMatrix,
  computePaymentMethodBreakdown,
  computeTrendSeries,
  filterExpenses,
} from '../utils/analytics';
import {formatCompactCurrency, formatCurrency} from '../utils/formatters';
import {FilterBar} from './FilterBar';
import {DynamicIcon} from './IconPicker';

interface InsightsViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  recurringRules: RecurringRule[];
  dueRecurringRules: RecurringRule[];
  settings: AppSettings;
  filter: FilterState;
  onFilterChange: (next: FilterState) => void;
  onMarkRecurringPaid: (rule: RecurringRule) => void;
  onSkipRecurring: (ruleId: string) => void;
  onOpenQuickEntry: () => void;
  onOpenBudgetSettings: () => void;
  onOpenLedgerForDay: (dateKey: string) => void;
  onLoadSampleData: () => void;
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  tags,
  dueRecurringRules,
  settings,
  filter,
  onFilterChange,
  onMarkRecurringPaid,
  onSkipRecurring,
  onOpenQuickEntry,
  onOpenBudgetSettings,
  onOpenLedgerForDay,
  onLoadSampleData,
}) => {
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [selectedHeatCell, setSelectedHeatCell] = useState<{
    dateKey: string;
    label: string;
    amount: number;
    count: number;
  } | null>(null);

  const filtered = useMemo(
    () => filterExpenses(expenses, filter, categories, paymentMethods),
    [expenses, filter, categories, paymentMethods]
  );

  const totalFiltered = useMemo(
    () => filtered.reduce((sum, e) => sum + e.amount, 0),
    [filtered]
  );

  const dailySummary = useMemo(
    () => computeDailySummary(expenses, filtered),
    [expenses, filtered]
  );

  const budgets = useMemo(
    () => computeBudgets(expenses, categories, settings.monthlyBudget),
    [expenses, categories, settings.monthlyBudget]
  );

  const trendPoints = useMemo(
    () =>
      computeTrendSeries(
        filtered,
        filter.datePreset,
        filter.customStart,
        filter.customEnd
      ),
    [filtered, filter.datePreset, filter.customStart, filter.customEnd]
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(filtered, categories),
    [filtered, categories]
  );

  const paymentBreakdown = useMemo(
    () => computePaymentMethodBreakdown(filtered, paymentMethods),
    [filtered, paymentMethods]
  );

  const calendarHeatmap = useMemo(
    () => computeCalendarHeatmap(filtered.length > 0 ? filtered : expenses, 12),
    [filtered, expenses]
  );

  const dayHourMatrix = useMemo(() => computeDayHourMatrix(filtered), [filtered]);

  // Empty State when no expenses exist at all
  if (expenses.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="rounded-3xl border border-white/10 bg-[#0C0E12] p-8 sm:p-10">
          <h2 className="text-2xl font-semibold text-slate-50">No expenses logged yet</h2>
          <p className="mt-2 text-sm text-slate-400 max-w-md mx-auto">
            Log your first expense using Quick Entry or load a sample Indian spending month to explore trends, budgets, payment splits, and heatmaps.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenQuickEntry}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Log First Expense</span>
            </button>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#14181F] px-5 py-2.5 text-sm font-medium text-slate-200 hover:border-white/30 transition"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Load Sample Month</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const maxTrendVal = Math.max(...trendPoints.map((p) => p.amount), 1);
  const inspectedTrend =
    hoveredTrendIdx !== null ? trendPoints[hoveredTrendIdx] : trendPoints[trendPoints.length - 1];

  const toggleCategoryFilter = (catId: string) => {
    const exists = filter.categoryIds.includes(catId);
    onFilterChange({
      ...filter,
      categoryIds: exists
        ? filter.categoryIds.filter((id) => id !== catId)
        : [...filter.categoryIds, catId],
    });
  };

  const togglePaymentFilter = (pmId: string) => {
    const exists = filter.paymentMethodIds.includes(pmId);
    onFilterChange({
      ...filter,
      paymentMethodIds: exists
        ? filter.paymentMethodIds.filter((id) => id !== pmId)
        : [...filter.paymentMethodIds, pmId],
    });
  };

  // Donut SVG geometry
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativePercent = 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 pb-24 lg:pb-10">
      {/* Due Recurring Expenses Prompt */}
      {dueRecurringRules.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/25 bg-[#0C0E12] p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-slate-100">
                Recurring Bills Due This Month ({dueRecurringRules.length})
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {dueRecurringRules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {rule.title}
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-400">
                    {formatCurrency(rule.amount, settings)} · Day {rule.dayOfMonth}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMarkRecurringPaid(rule)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500 text-black text-xs font-semibold hover:bg-emerald-400 transition"
                  >
                    Log Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => onSkipRecurring(rule.id)}
                    className="min-h-[34px] px-2 rounded-lg border border-white/10 text-xs text-slate-400 hover:text-white transition"
                  >
                    Skip
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Budget Threshold Alerts (80% & 100%) */}
      {budgets.alerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {budgets.alerts.map((alert) => {
            const isExceeded = alert.status === 'exceeded';
            return (
              <div
                key={alert.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                  isExceeded
                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {alert.label} · {isExceeded ? 'Over Budget' : '80% Warning'}
                    </div>
                    <div className="text-xs opacity-85 font-mono-tabular">
                      {formatCurrency(alert.spent, settings)} of{' '}
                      {formatCurrency(alert.limit, settings)}
                    </div>
                  </div>
                </div>
                <span className="font-mono-tabular text-sm font-bold shrink-0">
                  {alert.percent}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Bar */}
      <FilterBar
        filter={filter}
        onChange={onFilterChange}
        categories={categories}
        paymentMethods={paymentMethods}
        tags={tags}
      />

      {/* Daily Spending Summary (5 explicit metrics) */}
      <section aria-label="Daily spending summary">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-200">Daily Spending Summary</h2>
          <span className="text-xs font-mono-tabular text-slate-400">
            Filtered Total: {formatCurrency(totalFiltered, settings)} · {filtered.length} entries
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Today */}
          <div className="rounded-2xl border border-white/8 bg-[#0C0E12] p-4">
            <div className="text-xs text-slate-400">Today&apos;s Total</div>
            <div className="mt-1.5 text-2xl font-mono-tabular font-semibold text-white">
              {formatCurrency(dailySummary.todayTotal, settings)}
            </div>
          </div>

          {/* Yesterday */}
          <div className="rounded-2xl border border-white/8 bg-[#0C0E12] p-4">
            <div className="text-xs text-slate-400">Yesterday&apos;s Total</div>
            <div className="mt-1.5 text-2xl font-mono-tabular font-semibold text-slate-200">
              {formatCurrency(dailySummary.yesterdayTotal, settings)}
            </div>
          </div>

          {/* Difference vs Previous Day */}
          <div className="rounded-2xl border border-white/8 bg-[#0C0E12] p-4">
            <div className="text-xs text-slate-400">vs. Previous Day</div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span
                className={`text-xl font-mono-tabular font-semibold ${
                  dailySummary.deltaVsYesterday > 0
                    ? 'text-rose-400'
                    : dailySummary.deltaVsYesterday < 0
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                {dailySummary.deltaVsYesterday > 0 ? '+' : ''}
                {formatCurrency(dailySummary.deltaVsYesterday, settings)}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
              {dailySummary.deltaVsYesterday > 0 ? (
                <>
                  <ArrowUpRight className="w-3 h-3 text-rose-400" />
                  <span>
                    Higher
                    {dailySummary.deltaPercent !== null ? ` (${dailySummary.deltaPercent}%)` : ''}
                  </span>
                </>
              ) : dailySummary.deltaVsYesterday < 0 ? (
                <>
                  <ArrowDownRight className="w-3 h-3 text-emerald-400" />
                  <span>
                    Lower
                    {dailySummary.deltaPercent !== null
                      ? ` (${Math.abs(dailySummary.deltaPercent)}%)`
                      : ''}
                  </span>
                </>
              ) : (
                <span>Same as yesterday</span>
              )}
            </div>
          </div>

          {/* Average Daily Expenditure */}
          <div className="rounded-2xl border border-white/8 bg-[#0C0E12] p-4">
            <div className="text-xs text-slate-400">Avg Daily Spend</div>
            <div className="mt-1.5 text-2xl font-mono-tabular font-semibold text-slate-100">
              {formatCurrency(dailySummary.avgDaily, settings)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Across {dailySummary.activeDaysCount} active day
              {dailySummary.activeDaysCount === 1 ? '' : 's'}
            </div>
          </div>

          {/* Highest Spending Day */}
          <div className="col-span-2 lg:col-span-1 rounded-2xl border border-white/8 bg-[#0C0E12] p-4">
            <div className="text-xs text-slate-400">Highest Spending Day</div>
            {dailySummary.highestDay ? (
              <>
                <div className="mt-1.5 text-2xl font-mono-tabular font-semibold text-amber-300">
                  {formatCurrency(dailySummary.highestDay.amount, settings)}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLedgerForDay(dailySummary.highestDay!.dateKey)}
                  className="mt-1 text-[11px] text-slate-400 hover:text-emerald-400 transition underline-offset-2 hover:underline"
                >
                  {dailySummary.highestDay.label}
                </button>
              </>
            ) : (
              <div className="mt-1.5 text-sm text-slate-500">No entries in range</div>
            )}
          </div>
        </div>
      </section>

      {/* Monthly Budget Tracker (Overall + Category Limits) */}
      <section className="rounded-2xl border border-white/8 bg-[#0C0E12] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Monthly Budget Tracker</h2>
            <p className="text-xs text-slate-400">
              Current month ({budgets.monthKey}) consumption with 80% and 100% alerts
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBudgetSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:border-white/25 transition min-h-[36px]"
          >
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            <span>Edit Budgets</span>
          </button>
        </div>

        {budgets.overallLimit && budgets.overallLimit > 0 ? (
          <div className="pb-4 border-b border-white/8">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-200">Overall Monthly Budget</span>
                {budgets.overallStatus === 'warning' && (
                  <span className="text-amber-400 font-medium">· 80% Warning</span>
                )}
                {budgets.overallStatus === 'exceeded' && (
                  <span className="text-rose-400 font-medium">· Over Budget</span>
                )}
                {budgets.overallStatus === 'normal' && (
                  <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> On Track
                  </span>
                )}
              </div>
              <span className="font-mono-tabular text-slate-200">
                {formatCurrency(budgets.overallSpent, settings)} /{' '}
                {formatCurrency(budgets.overallLimit, settings)} ({budgets.overallPercent}%)
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-white/8 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  budgets.overallStatus === 'exceeded'
                    ? 'bg-rose-500'
                    : budgets.overallStatus === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{width: `${Math.min(budgets.overallPercent, 100)}%`}}
              />
            </div>
          </div>
        ) : (
          <div className="pb-4 border-b border-white/8 text-xs text-slate-400">
            No overall monthly budget set. Tap Edit Budgets to configure a target.
          </div>
        )}

        {budgets.categoryBudgets.length > 0 && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {budgets.categoryBudgets.map((cb) => (
              <div
                key={cb.category.id}
                className="rounded-xl border border-white/8 bg-black/40 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span style={{color: cb.category.colorHex}}>
                      <DynamicIcon name={cb.category.iconKey} className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-medium text-slate-200 truncate">
                      {cb.category.name}
                    </span>
                  </div>
                  <span
                    className={`font-mono-tabular font-semibold shrink-0 ${
                      cb.status === 'exceeded'
                        ? 'text-rose-400'
                        : cb.status === 'warning'
                        ? 'text-amber-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {cb.percent}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(cb.percent, 100)}%`,
                      backgroundColor:
                        cb.status === 'exceeded'
                          ? '#F43F5E'
                          : cb.status === 'warning'
                          ? '#F59E0B'
                          : cb.category.colorHex,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                  <span>
                    {formatCompactCurrency(cb.spent, settings)} /{' '}
                    {formatCompactCurrency(cb.limit, settings)}
                  </span>
                  <span>
                    {cb.status === 'exceeded'
                      ? 'Over Budget'
                      : cb.status === 'warning'
                      ? '80% Warning'
                      : `${formatCompactCurrency(cb.limit - cb.spent, settings)} left`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main Analytics Grid: Trend + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Spending Trend Chart */}
        <div className="lg:col-span-7 rounded-2xl border border-white/8 bg-[#0C0E12] p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Spending Trend</h2>
              <p className="text-xs text-slate-400">
                Tap or hover bars to inspect exact daily spend
              </p>
            </div>
            {inspectedTrend && (
              <div className="text-right">
                <div className="text-sm font-mono-tabular font-semibold text-emerald-400">
                  {formatCurrency(inspectedTrend.amount, settings)}
                </div>
                <div className="text-[11px] text-slate-400">
                  {inspectedTrend.label} · {inspectedTrend.count} txn
                  {inspectedTrend.count === 1 ? '' : 's'}
                </div>
              </div>
            )}
          </div>

          {trendPoints.length > 0 ? (
            <div className="w-full pt-2">
              <div className="h-48 flex items-end gap-1 sm:gap-1.5">
                {trendPoints.map((pt, idx) => {
                  const pct = Math.max((pt.amount / maxTrendVal) * 100, pt.amount > 0 ? 6 : 2);
                  const isActive = hoveredTrendIdx === idx;
                  return (
                    <button
                      key={pt.key}
                      type="button"
                      onMouseEnter={() => setHoveredTrendIdx(idx)}
                      onFocus={() => setHoveredTrendIdx(idx)}
                      onClick={() => setHoveredTrendIdx(idx)}
                      aria-label={`${pt.label}: ${formatCurrency(pt.amount, settings)}`}
                      className="flex-1 h-full flex flex-col justify-end items-center group"
                    >
                      <div
                        className={`w-full rounded-t-md transition-all duration-150 ${
                          pt.amount === 0
                            ? 'bg-white/6'
                            : isActive
                            ? 'bg-emerald-400'
                            : 'bg-emerald-500/75 group-hover:bg-emerald-400'
                        }`}
                        style={{height: `${pct}%`}}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] font-mono-tabular text-slate-500">
                <span>{trendPoints[0]?.label}</span>
                {trendPoints.length > 2 && (
                  <span>{trendPoints[Math.floor(trendPoints.length / 2)]?.label}</span>
                )}
                <span>{trendPoints[trendPoints.length - 1]?.label}</span>
              </div>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-xs text-slate-500">
              No matching transactions for this range
            </div>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="lg:col-span-5 rounded-2xl border border-white/8 bg-[#0C0E12] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Category Breakdown</h2>
              <p className="text-xs text-slate-400">Tap any category to filter</p>
            </div>
          </div>

          {categoryBreakdown.length > 0 ? (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
              <div className="relative w-32 h-32 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="14"
                  />
                  {categoryBreakdown.map((item) => {
                    const segLen = (item.percent / 100) * donutCircumference;
                    const offset = (cumulativePercent / 100) * donutCircumference;
                    cumulativePercent += item.percent;
                    return (
                      <circle
                        key={item.category.id}
                        cx="60"
                        cy="60"
                        r={donutRadius}
                        fill="none"
                        stroke={item.category.colorHex}
                        strokeWidth="14"
                        strokeDasharray={`${segLen} ${donutCircumference}`}
                        strokeDashoffset={-offset}
                        className="cursor-pointer transition-opacity hover:opacity-80"
                        onClick={() => toggleCategoryFilter(item.category.id)}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-[10px] text-slate-400">Total</span>
                  <span className="text-xs font-mono-tabular font-semibold text-white">
                    {formatCompactCurrency(totalFiltered, settings)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 max-h-52 overflow-y-auto pr-1">
                {categoryBreakdown.map((item) => {
                  const isFiltered = filter.categoryIds.includes(item.category.id);
                  return (
                    <button
                      key={item.category.id}
                      type="button"
                      onClick={() => toggleCategoryFilter(item.category.id)}
                      className={`w-full text-left rounded-xl px-2.5 py-1.5 border transition ${
                        isFiltered
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-transparent hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{backgroundColor: item.category.colorHex}}
                          />
                          <span className="text-slate-200 truncate">{item.category.name}</span>
                        </div>
                        <span className="font-mono-tabular text-slate-300 shrink-0">
                          {formatCurrency(item.amount, settings)} · {Math.round(item.percent)}%
                        </span>
                      </div>
                      <div className="mt-1 h-1 w-full rounded-full bg-white/8 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${item.percent}%`,
                            backgroundColor: item.category.colorHex,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-40 flex items-center justify-center text-xs text-slate-500">
              No category data in current filter
            </div>
          )}
        </div>
      </div>

      {/* Payment Method Breakdown + Spending Heatmaps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Payment Method Split */}
        <div className="lg:col-span-4 rounded-2xl border border-white/8 bg-[#0C0E12] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Payment Methods</h2>
          <p className="text-xs text-slate-400 mb-4">
            Tap a rail (UPI, Cash, Cards, Bank) to filter
          </p>

          {paymentBreakdown.length > 0 ? (
            <div className="space-y-3">
              {paymentBreakdown.map((item) => {
                const isFiltered = filter.paymentMethodIds.includes(item.method.id);
                return (
                  <button
                    key={item.method.id}
                    type="button"
                    onClick={() => togglePaymentFilter(item.method.id)}
                    className={`w-full text-left rounded-xl p-2.5 border transition ${
                      isFiltered
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-white/6 bg-black/40 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <DynamicIcon
                          name={item.method.iconKey}
                          className="w-3.5 h-3.5 text-emerald-400"
                        />
                        <span className="font-medium text-slate-200">{item.method.name}</span>
                        <span className="text-slate-500">· {item.count}</span>
                      </div>
                      <span className="font-mono-tabular text-slate-200">
                        {formatCurrency(item.amount, settings)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{width: `${item.percent}%`}}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="h-36 flex items-center justify-center text-xs text-slate-500">
              No payment data
            </div>
          )}
        </div>

        {/* Calendar Heatmap + Day x Hour Matrix */}
        <div className="lg:col-span-8 rounded-2xl border border-white/8 bg-[#0C0E12] p-5 space-y-6">
          {/* 12-Week Calendar Heatmap */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  12-Week Spending Heatmap
                </h2>
                <p className="text-xs text-slate-400">
                  Tap any day cell to inspect spend and open that day&apos;s entries
                </p>
              </div>
              {selectedHeatCell && (
                <button
                  type="button"
                  onClick={() => onOpenLedgerForDay(selectedHeatCell.dateKey)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-mono-tabular text-emerald-300 hover:bg-emerald-500/20 transition"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {selectedHeatCell.label}: {formatCurrency(selectedHeatCell.amount, settings)} (
                    {selectedHeatCell.count})
                  </span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="grid grid-flow-col grid-rows-7 gap-1.5 min-w-[460px]">
                {calendarHeatmap.cells.map((cell) => {
                  const ratio =
                    calendarHeatmap.maxAmount > 0 ? cell.amount / calendarHeatmap.maxAmount : 0;
                  let bgClass = 'bg-white/5 border-white/5';
                  if (cell.isFuture) bgClass = 'bg-transparent border-white/5 opacity-30';
                  else if (cell.amount > 0 && ratio < 0.25)
                    bgClass = 'bg-emerald-950 border-emerald-800/50';
                  else if (ratio >= 0.25 && ratio < 0.55)
                    bgClass = 'bg-emerald-700/70 border-emerald-600/50';
                  else if (ratio >= 0.55 && ratio < 0.8)
                    bgClass = 'bg-emerald-500/85 border-emerald-400/50';
                  else if (ratio >= 0.8) bgClass = 'bg-emerald-400 border-emerald-300';

                  const isSelected = selectedHeatCell?.dateKey === cell.dateKey;
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      disabled={cell.isFuture}
                      onClick={() => setSelectedHeatCell(cell)}
                      title={`${cell.label}: ${formatCurrency(cell.amount, settings)}`}
                      className={`h-4 w-4 sm:h-5 sm:w-5 rounded-[4px] border transition ${bgClass} ${
                        isSelected ? 'ring-2 ring-white' : ''
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Day-of-Week x Time-of-Day Pattern Matrix */}
          <div className="pt-4 border-t border-white/8">
            <h3 className="text-xs font-semibold text-slate-200 mb-2.5">
              Time-of-Day Spending Rhythm
            </h3>
            <div className="overflow-x-auto">
              <div className="min-w-[380px] space-y-1.5">
                <div className="grid grid-cols-5 gap-1.5 text-[11px] text-slate-500">
                  <div />
                  {dayHourMatrix.blocks.map((b) => (
                    <div key={b.id} className="text-center">
                      {b.label}
                    </div>
                  ))}
                </div>
                {dayHourMatrix.days.map((dayLabel, dIdx) => (
                  <div key={dayLabel} className="grid grid-cols-5 gap-1.5 items-center">
                    <div className="text-[11px] font-medium text-slate-400">{dayLabel}</div>
                    {dayHourMatrix.blocks.map((b, bIdx) => {
                      const val = dayHourMatrix.grid[dIdx][bIdx];
                      const intensity =
                        dayHourMatrix.maxVal > 0 ? val / dayHourMatrix.maxVal : 0;
                      return (
                        <div
                          key={b.id}
                          title={`${dayLabel} ${b.label}: ${formatCurrency(val, settings)}`}
                          className="h-7 rounded-lg border border-white/5 flex items-center justify-center text-[10px] font-mono-tabular"
                          style={{
                            backgroundColor:
                              val === 0
                                ? 'rgba(255,255,255,0.03)'
                                : `rgba(16, 185, 129, ${0.18 + intensity * 0.72})`,
                            color: intensity > 0.55 ? '#000000' : '#E2E8F0',
                          }}
                        >
                          {val > 0 ? formatCompactCurrency(val, settings) : '—'}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
