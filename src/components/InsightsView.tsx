import React, {useMemo, useState} from 'react';
import {Bell, ChevronLeft, ChevronRight, ChevronUp, SlidersHorizontal, X} from 'lucide-react';
import {
  AppSettings,
  Category,
  Expense,
  Income,
  Payee,
  PaymentMethod,
  UnsortedPayment,
} from '../types/expense';
import {
  formatCompact,
  formatCurrency,
  formatDateFriendly,
  formatDay,
  toLocalDateKey,
  WEEKDAYS,
} from '../utils/formatters';
import {
  applyFilter,
  InsightFilter,
  makeInsights,
  monthName,
  NO_INSIGHT_FILTER,
  payeeName,
  periodMonth,
  Slice,
  Span,
  spanRange,
  totalIn,
  trackedFrom,
} from '../utils/insights';
import type {HeadsUp} from '../utils/headsUp';
import {monthLabel} from '../utils/months';
import {addDays, DateRange, daysBetween, periodRange, Plan} from '../utils/plan';
import {useScreenState} from '../utils/screenState';
import {BarChart, ChartSection, PaceChart, ShareRow} from './charts';
import {CompareMonths} from './CompareMonths';
import type {HistoryFilter} from './HistoryView';
import {
  CategoryIcon,
  CategoryPicker,
  CategoryRow,
  Chip,
  Field,
  fieldClass,
  PaymentPicker,
  PickRow,
  primaryButton,
  quietButton,
  Sheet,
} from './ui';

const SPANS: Array<{span: Span; label: string}> = [
  {span: 1, label: 'Month'},
  {span: 6, label: '6 months'},
  {span: 12, label: 'Year'},
];
const NO_DATES = {from: '', to: ''};
const TREND_MONTHS = 6;
const TOP = 5;

interface InsightsViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  payees: Payee[];
  settings: AppSettings;
  incomes: Income[];
  plan: Plan | null;
  headsUps: HeadsUp[];
  onHideHeadsUps: (keys: string[]) => void;
  unsorted: UnsortedPayment[];
  onSort: () => void;
  todayKey: string;
  onOpenHistory: (patch: Partial<HistoryFilter>) => void;
  onOpenPlan: () => void;
  onSetSalary: () => void;
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  payees,
  settings,
  incomes,
  plan,
  headsUps,
  onHideHeadsUps,
  unsorted,
  onSort,
  todayKey,
  onOpenHistory,
  onOpenPlan,
  onSetSalary,
}) => {
  const [span, setSpan] = useScreenState<Span>('span', 1);
  const [offset, setOffset] = useScreenState('offset', 0);
  const [comparing, setComparing] = useScreenState('comparing', false);
  const [dates, setDates] = useScreenState('dates', NO_DATES);
  const [filter, setFilter] = useScreenState<InsightFilter>('filter', NO_INSIGHT_FILTER);
  const [openRow, setOpenRow] = useState<'category' | 'payee' | 'payment' | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [pickedPace, setPickedPace] = useScreenState<number | null>('pickedPace', null);
  const [pickedBar, setPickedBar] = useScreenState<string | null>('pickedBar', null);
  const [pickedWeekday, setPickedWeekday] = useScreenState<string | null>('pickedWeekday', null);
  const [pickedMonth, setPickedMonth] = useScreenState<string | null>('pickedMonth', null);
  const [allPayees, setAllPayees] = useScreenState('allPayees', false);

  const custom: DateRange | null =
    dates.from && dates.to && dates.from <= dates.to
      ? {from: dates.from, to: addDays(dates.to, 1)}
      : null;
  const isCurrent = offset === 0;
  const filtered = useMemo(() => applyFilter(expenses, filter, payees), [expenses, filter, payees]);
  const range = useMemo(
    () => custom ?? spanRange(span, offset, settings, incomes, todayKey),
    [custom?.from, custom?.to, span, offset, settings, incomes, todayKey],
  );
  const previous = useMemo(
    () =>
      custom
        ? {from: addDays(custom.from, -daysBetween(custom.from, custom.to)), to: custom.from}
        : spanRange(span, offset - 1, settings, incomes, todayKey),
    [custom?.from, custom?.to, span, offset, settings, incomes, todayKey],
  );
  const comparable = useMemo(() => trackedFrom(expenses, previous.from), [expenses, previous]);
  const data = useMemo(
    () =>
      makeInsights({
        expenses: comparable
          ? filtered
          : filtered.filter((e) => toLocalDateKey(e.timestamp) >= range.from),
        categories,
        payees,
        range,
        previous,
        todayKey,
      }),
    [filtered, comparable, categories, payees, range, previous, todayKey],
  );
  const monthCount = span === 1 ? TREND_MONTHS : span;
  // The last few months, or every month of a longer period.
  const months = useMemo(
    () =>
      Array.from({length: monthCount}, (_, i) => {
        const month = periodRange(
          offset * span - (monthCount - 1 - i),
          settings,
          incomes,
          todayKey,
        );
        return {key: month.from, month, total: totalIn(filtered, month)};
      }),
    [filtered, span, monthCount, offset, settings, incomes, todayKey],
  );
  const firstDay = useMemo(
    () =>
      expenses.reduce(
        (first, e) => (e.timestamp < first ? e.timestamp : first),
        new Date().toISOString(),
      ),
    [expenses],
  );

  const money = (n: number) => formatCurrency(n, settings);
  const compact = (n: number) => formatCompact(n, settings);
  const lastDay = addDays(range.to, -1);
  const byMonth = !settings.salary;
  const label =
    custom || span === 1
      ? byMonth && !custom
        ? monthLabel(range.from.slice(0, 7))
        : `${formatDay(range.from)} to ${formatDay(lastDay)}`
      : `${monthName(periodMonth(range))} to ${monthName(periodMonth(periodRange(offset * span, settings, incomes, todayKey)))}`;
  const before = custom
    ? 'the same time before'
    : span === 1
      ? 'last month'
      : span === 12
        ? 'last year'
        : `the ${span} months before`;
  const change = data.total - data.previousTotal;
  const used = plan && plan.income > 0 ? Math.min(1, Math.max(0, 1 - plan.left / plan.income)) : 0;
  const isFiltered =
    filter.categoryId !== '' ||
    filter.paymentMethodId !== '' ||
    filter.payee !== '' ||
    custom !== null;

  const showPlan = isCurrent && span === 1 && !isFiltered;
  const alerts = showPlan && !comparing ? headsUps : [];
  const alertKeys = alerts.map((h) => `${range.from} ${h.key}`);
  // Folded away until there is a new one.
  const alertsOpen = alertKeys.some((key) => !settings.hiddenHeadsUps?.includes(key));

  const clearPicks = () => {
    setPickedPace(null);
    setPickedBar(null);
    setPickedWeekday(null);
    setPickedMonth(null);
    setAllPayees(false);
  };
  const move = (by: number) => {
    setOffset((o) => o + by);
    clearPicks();
  };
  const changeFilter = (patch: Partial<InsightFilter>) => {
    setFilter((f) => ({...f, ...patch}));
    clearPicks();
  };
  const changeDates = (next: typeof NO_DATES) => {
    setDates(next);
    clearPicks();
  };
  const open = (patch: Partial<HistoryFilter>) =>
    onOpenHistory({...filter, from: range.from, to: lastDay, ...patch});

  const payeeLabel = (id: string) => {
    const paid = expenses.find((e) => payeeName(e, payees).toLowerCase() === id);
    return paid ? payeeName(paid, payees) : id;
  };
  const against = ({total, previous}: Slice) =>
    previous === 0
      ? ''
      : total === previous
        ? 'No change'
        : `${money(Math.abs(total - previous))} ${total > previous ? 'more' : 'less'}`;
  const share = (n: number) => (data.total > 0 ? n / data.total : 0);

  const pace = pickedPace === null ? null : Math.min(pickedPace, data.running.length - 1);
  const day = data.days.find((d) => d.dateKey === pickedBar);
  const month = months.find((m) => m.key === pickedMonth);
  const shownPayees = allPayees ? data.payees : data.payees.slice(0, TOP);

  return (
    <div className="px-4 pt-2 pb-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Insights</h1>
        <div className="flex gap-2">
          {alerts.length > 0 && !alertsOpen && (
            <button
              type="button"
              aria-label="Show alerts"
              onClick={() => onHideHeadsUps([])}
              className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-[#14181F] px-3 text-sm font-semibold text-amber-300"
            >
              <Bell className="h-5 w-5" />
              {alerts.length}
            </button>
          )}
          <button
            type="button"
            aria-label="Filter"
            onClick={() => setShowFilter(true)}
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              isFiltered ? 'bg-emerald-500 text-black' : 'bg-[#14181F] text-slate-200'
            }`}
          >
            <SlidersHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        role="group"
        aria-label="Period"
        className="mt-3 grid grid-cols-4 rounded-xl bg-[#14181F] p-1"
      >
        {SPANS.map((s) => (
          <button
            key={s.span}
            type="button"
            aria-pressed={!comparing && s.span === span}
            onClick={() => {
              setComparing(false);
              setDates(NO_DATES);
              setSpan(s.span);
              setOffset(0);
              clearPicks();
            }}
            className={`min-h-[40px] rounded-lg text-sm font-medium ${
              !comparing && s.span === span ? 'bg-[#2A323E] text-white' : 'text-slate-400'
            }`}
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={comparing}
          onClick={() => {
            setComparing(true);
            setDates(NO_DATES);
          }}
          className={`min-h-[40px] rounded-lg text-sm font-medium ${
            comparing ? 'bg-[#2A323E] text-white' : 'text-slate-400'
          }`}
        >
          Compare
        </button>
      </div>

      {isFiltered && (
        <div className="mt-3 flex flex-wrap gap-2">
          {custom && (
            <FilterTag
              label={`${formatDay(dates.from)} to ${formatDay(dates.to)}`}
              onClear={() => setDates(NO_DATES)}
            />
          )}
          {filter.categoryId && (
            <FilterTag
              label={categories.find((c) => c.id === filter.categoryId)?.name ?? 'Uncategorized'}
              onClear={() => changeFilter({categoryId: ''})}
            />
          )}
          {filter.payee && (
            <FilterTag label={payeeLabel(filter.payee)} onClear={() => changeFilter({payee: ''})} />
          )}
          {filter.paymentMethodId && (
            <FilterTag
              label={paymentMethods.find((p) => p.id === filter.paymentMethodId)?.name ?? 'Unknown'}
              onClear={() => changeFilter({paymentMethodId: ''})}
            />
          )}
        </div>
      )}

      {unsorted.length > 0 && (
        <button
          type="button"
          onClick={onSort}
          className="mt-3 flex min-h-[48px] w-full items-center justify-between rounded-xl bg-amber-300 px-4 text-sm font-semibold text-black"
        >
          Not counted: {unsorted.length} to sort,{' '}
          {money(unsorted.reduce((sum, u) => sum + (u.amount ?? 0), 0))}
          <ChevronRight className="h-4 w-4 shrink-0" />
        </button>
      )}

      {comparing ? (
        <CompareMonths
          expenses={filtered}
          categories={categories}
          settings={settings}
          incomes={incomes}
          todayKey={todayKey}
          onOpen={(patch) => onOpenHistory({...filter, ...patch})}
        />
      ) : (
        <>
          <div className="mt-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous period"
              disabled={custom !== null || range.from <= toLocalDateKey(firstDay)}
              onClick={() => move(-1)}
              className="-ml-3 flex h-12 w-12 items-center justify-center text-slate-300 disabled:opacity-25"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <span className="text-sm text-slate-300">{label}</span>
            <button
              type="button"
              aria-label="Next period"
              disabled={isCurrent || custom !== null}
              onClick={() => move(1)}
              className="-mr-3 flex h-12 w-12 items-center justify-center text-slate-300 disabled:opacity-25"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          <section className="text-center">
            <button
              type="button"
              onClick={() => open({})}
              className="num text-6xl font-semibold leading-none"
              data-testid="month-total"
            >
              {money(data.total)}
            </button>
            {data.previousTotal > 0 && (
              <p className="mt-3 text-sm text-slate-400">
                {change === 0
                  ? 'Same as '
                  : `${money(Math.abs(change))} ${change < 0 ? 'less' : 'more'} than `}
                {before}
                {isCurrent && !custom && ' by this day'}
              </p>
            )}
          </section>

          {alertsOpen && (
            <div className="mt-4 rounded-xl bg-amber-300/10">
              <button
                type="button"
                aria-label="Hide alerts"
                onClick={() => onHideHeadsUps(alertKeys)}
                className="flex min-h-[44px] w-full items-center justify-between px-4 text-sm text-slate-300"
              >
                {alerts.length === 1 ? '1 alert' : `${alerts.length} alerts`}
                <ChevronUp className="h-5 w-5 text-amber-300" />
              </button>
              {alerts.map((h) => (
                <button
                  key={h.key}
                  type="button"
                  onClick={() =>
                    open(
                      h.categoryId
                        ? {categoryId: h.categoryId}
                        : {payee: h.payee ?? '', from: '', to: ''},
                    )
                  }
                  className="block w-full px-4 pb-3 text-left"
                >
                  <span className="block text-sm font-semibold text-amber-300">{h.text}</span>
                  <span className="block text-[13px] text-slate-300">{h.detail}</span>
                </button>
              ))}
            </div>
          )}

          {showPlan && plan && (
            <button type="button" onClick={onOpenPlan} className="mt-6 block w-full text-left">
              <span
                role="img"
                aria-label={`${Math.round(used * 100)}% of your money is spent or set aside`}
                className="block h-3 overflow-hidden rounded-full bg-[#1A2029]"
              >
                <span
                  className={`block h-full rounded-full ${plan.left < 0 ? 'bg-rose-400' : 'bg-emerald-500'}`}
                  style={{width: `${used * 100}%`}}
                />
              </span>
              <span className="mt-2 flex justify-between text-sm text-slate-400">
                <span className={plan.left < 0 ? 'text-rose-300' : ''}>
                  {money(Math.abs(plan.left))}{' '}
                  {plan.left < 0 ? 'over' : `left until ${formatDay(plan.until)}`}
                </span>
                {plan.billsTotal > 0 && <span>{money(plan.billsTotal)} kept for bills</span>}
              </span>
            </button>
          )}
          {showPlan && !plan && (
            <div className="mt-5 text-center">
              <button type="button" onClick={onSetSalary} className={quietButton}>
                Set your salary
              </button>
            </div>
          )}

          {data.count === 0 ? (
            <p className="py-14 text-center text-base text-slate-400">Nothing spent.</p>
          ) : (
            <>
              <dl className="mt-7 grid grid-cols-3 gap-2 text-center">
                <Stat label="Per day" value={money(Math.round(data.perDay))} />
                <Stat label="Expenses" value={String(data.count)} onOpen={() => open({})} />
                {data.biggest && (
                  <Stat
                    label="Biggest"
                    value={money(data.biggest.amount)}
                    onOpen={() => {
                      const date = toLocalDateKey(data.biggest!.timestamp);
                      open({from: date, to: date});
                    }}
                  />
                )}
              </dl>

              <ChartSection
                title="Running total"
                picked={
                  pace === null
                    ? null
                    : {
                        label: `By ${formatDay(addDays(range.from, pace))}`,
                        value: money(data.running[pace]),
                        onOpen: () => open({to: addDays(range.from, pace)}),
                      }
                }
              >
                <PaceChart
                  current={data.running}
                  previous={data.previousTotal > 0 ? data.previousRunning : []}
                  length={Math.max(
                    data.days.length,
                    data.previousTotal > 0 ? data.previousRunning.length : 0,
                  )}
                  picked={pace}
                  onPick={setPickedPace}
                  format={compact}
                  ends={[formatDay(range.from), formatDay(lastDay)]}
                />
                {data.previousTotal > 0 && (
                  <div className="mt-2 flex gap-5 text-[13px] text-slate-300">
                    <span className="flex items-center gap-2">
                      <span className="w-5 border-t-2 border-emerald-500" />
                      This {span === 1 ? 'month' : 'period'}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="w-5 border-t-2 border-dashed border-slate-500" />
                      Before
                      {pace !== null && data.previousRunning.length > 0 && (
                        <span className="num text-white">
                          {money(
                            data.previousRunning[Math.min(pace, data.previousRunning.length - 1)],
                          )}
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </ChartSection>

              {(custom ? data.days.length <= 62 : span === 1) && (
                <ChartSection
                  title="Day by day"
                  picked={
                    day && {
                      label: formatDateFriendly(day.dateKey),
                      value: money(day.total),
                      onOpen: () => open({from: day.dateKey, to: day.dateKey}),
                    }
                  }
                >
                  <BarChart
                    bars={data.days.map((d) => ({
                      key: d.dateKey,
                      name: formatDateFriendly(d.dateKey),
                      total: d.total,
                    }))}
                    picked={pickedBar}
                    onPick={setPickedBar}
                    format={compact}
                    ends={[formatDay(range.from), formatDay(lastDay)]}
                  />
                </ChartSection>
              )}

              {data.categories.length > 0 && !filter.categoryId && (
                <ChartSection title="Categories">
                  <ul>
                    {data.categories.map((c) => {
                      const limit = span === 1 && !isFiltered ? c.category?.monthlyLimit : null;
                      const over = limit ? c.total - limit : 0;
                      return (
                        <ShareRow
                          key={c.id}
                          icon={<CategoryIcon category={c.category} />}
                          name={c.category?.name ?? 'Uncategorized'}
                          value={money(c.total)}
                          share={share(c.total)}
                          color={c.category?.colorHex}
                          onOpen={() => open({categoryId: c.id})}
                          detail={
                            <>
                              <span>{Math.round(share(c.total) * 100)}%</span>
                              {limit ? (
                                <span
                                  className={
                                    over > 0
                                      ? 'text-rose-300'
                                      : c.total >= limit * 0.8
                                        ? 'text-amber-300'
                                        : ''
                                  }
                                >
                                  {money(Math.abs(over))} {over > 0 ? 'over limit' : 'left'}
                                </span>
                              ) : (
                                <span>{against(c)}</span>
                              )}
                            </>
                          }
                        />
                      );
                    })}
                  </ul>
                </ChartSection>
              )}

              {!custom && (
                <ChartSection
                  title="By month"
                  picked={
                    month && {
                      label: monthLabel(periodMonth(month.month)),
                      value: money(month.total),
                      onOpen: () => open({from: month.month.from, to: addDays(month.month.to, -1)}),
                    }
                  }
                >
                  <BarChart
                    bars={months.map((m) => ({
                      key: m.key,
                      name: monthLabel(periodMonth(m.month)),
                      total: m.total,
                      tick: monthName(periodMonth(m.month)).slice(0, months.length > 6 ? 1 : 3),
                    }))}
                    picked={pickedMonth}
                    onPick={setPickedMonth}
                    format={compact}
                  />
                </ChartSection>
              )}

              {shownPayees.length > 0 && !filter.payee && (
                <ChartSection title="Paid to">
                  <ul>
                    {shownPayees.map((p) => (
                      <ShareRow
                        key={p.id}
                        name={p.name}
                        value={money(p.total)}
                        share={share(p.total)}
                        onOpen={() => open({payee: p.id})}
                        detail={
                          <>
                            <span>{Math.round(share(p.total) * 100)}%</span>
                            <span>{against(p)}</span>
                          </>
                        }
                      />
                    ))}
                  </ul>
                  {data.payees.length > TOP && !allPayees && (
                    <button
                      type="button"
                      onClick={() => setAllPayees(true)}
                      className={`${quietButton} mt-2 w-full`}
                    >
                      Show all {data.payees.length}
                    </button>
                  )}
                </ChartSection>
              )}

              <ChartSection
                title="Usual week"
                picked={
                  pickedWeekday === null
                    ? null
                    : {
                        label: `${WEEKDAYS[Number(pickedWeekday)]} average`,
                        value: money(Math.round(data.weekdays[Number(pickedWeekday)])),
                        onOpen: () => open({weekday: pickedWeekday}),
                      }
                }
              >
                <BarChart
                  bars={[1, 2, 3, 4, 5, 6, 0].map((d) => ({
                    key: String(d),
                    name: `${WEEKDAYS[d]} average`,
                    total: data.weekdays[d],
                    tick: WEEKDAYS[d].slice(0, 3),
                  }))}
                  picked={pickedWeekday}
                  onPick={setPickedWeekday}
                  format={compact}
                />
              </ChartSection>

              {!filter.paymentMethodId && (
                <ChartSection title="Paid with">
                  <ul>
                    {data.payments.map((p) => (
                      <ShareRow
                        key={p.id}
                        name={paymentMethods.find((m) => m.id === p.id)?.name ?? 'Unknown'}
                        value={money(p.total)}
                        share={share(p.total)}
                        onOpen={() => open({paymentMethodId: p.id})}
                        detail={
                          <>
                            <span>{Math.round(share(p.total) * 100)}%</span>
                            <span>{against(p)}</span>
                          </>
                        }
                      />
                    ))}
                  </ul>
                </ChartSection>
              )}
            </>
          )}
        </>
      )}

      {showFilter && (
        <Sheet title="Filter" onClose={() => setShowFilter(false)}>
          <div className="space-y-5">
            <div className="divide-y divide-white/10">
              <PickRow
                label="Category"
                value={
                  filter.categoryId ? (
                    <CategoryRow category={categories.find((c) => c.id === filter.categoryId)} />
                  ) : (
                    'Any'
                  )
                }
                open={openRow === 'category'}
                onToggle={() => setOpenRow(openRow === 'category' ? null : 'category')}
              >
                <CategoryPicker
                  categories={categories}
                  value={filter.categoryId}
                  onChange={(id) => {
                    changeFilter({categoryId: id === filter.categoryId ? '' : id});
                    setOpenRow(null);
                  }}
                />
              </PickRow>
              <PickRow
                label="Paid to"
                value={filter.payee ? payeeLabel(filter.payee) : 'Anyone'}
                open={openRow === 'payee'}
                onToggle={() => setOpenRow(openRow === 'payee' ? null : 'payee')}
              >
                <PayeeChoice
                  expenses={expenses}
                  payees={payees}
                  value={filter.payee}
                  onChange={(payee) => {
                    changeFilter({payee});
                    setOpenRow(null);
                  }}
                />
              </PickRow>
              <PickRow
                label="Paid with"
                value={paymentMethods.find((p) => p.id === filter.paymentMethodId)?.name ?? 'Any'}
                open={openRow === 'payment'}
                onToggle={() => setOpenRow(openRow === 'payment' ? null : 'payment')}
              >
                <PaymentPicker
                  paymentMethods={paymentMethods}
                  value={filter.paymentMethodId}
                  onChange={(id) => {
                    changeFilter({paymentMethodId: id === filter.paymentMethodId ? '' : id});
                    setOpenRow(null);
                  }}
                />
              </PickRow>
            </div>
            {!comparing && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="From">
                  <input
                    type="date"
                    max={dates.to || todayKey}
                    value={dates.from}
                    onChange={(e) => changeDates({from: e.target.value, to: dates.to || todayKey})}
                    className={fieldClass}
                  />
                </Field>
                <Field label="To">
                  <input
                    type="date"
                    min={dates.from}
                    max={todayKey}
                    value={dates.to}
                    onChange={(e) => changeDates({...dates, to: e.target.value})}
                    className={fieldClass}
                  />
                </Field>
              </div>
            )}
            <div className="space-y-2">
              <button type="button" onClick={() => setShowFilter(false)} className={primaryButton}>
                {comparing ? 'Show' : `Show ${money(data.total)}`}
              </button>
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    changeFilter(NO_INSIGHT_FILTER);
                    setDates(NO_DATES);
                  }}
                  className="min-h-[48px] w-full text-base font-medium text-slate-300"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
};

const FilterTag: React.FC<{label: string; onClear: () => void}> = ({label, onClear}) => (
  <button
    type="button"
    aria-label={`Remove ${label} filter`}
    onClick={onClear}
    className="inline-flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-medium text-black"
  >
    <span className="truncate">{label}</span>
    <X className="h-4 w-4 shrink-0" />
  </button>
);

const Stat: React.FC<{label: string; value: string; onOpen?: () => void}> = ({
  label,
  value,
  onOpen,
}) => (
  <div onClick={onOpen} className="min-w-0 rounded-xl bg-[#0C0E12] px-1 py-3">
    <dt className="text-xs text-slate-400">{label}</dt>
    <dd className="num mt-0.5 truncate text-lg font-semibold">{value}</dd>
  </div>
);

const PAYEE_CHOICES = 12;

const PayeeChoice: React.FC<{
  expenses: Expense[];
  payees: Payee[];
  value: string;
  onChange: (id: string) => void;
}> = ({expenses, payees, value, onChange}) => {
  const all = useMemo(() => rankPayees(expenses, payees), [expenses, payees]);
  const [text, setText] = useState('');
  const wanted = text.trim().toLowerCase();
  const shown = all.filter((p) => (wanted ? p.id.includes(wanted) : true)).slice(0, PAYEE_CHOICES);
  const current = all.find((p) => p.id === value);
  if (current && !shown.includes(current)) shown.unshift(current);
  if (all.length === 0) return <p className="text-sm text-slate-400">Nobody yet.</p>;
  return (
    <div>
      {all.length > PAYEE_CHOICES && (
        <input
          type="search"
          aria-label="Find a payee"
          placeholder="Search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="mb-2 min-h-[44px] w-full rounded-xl bg-[#14181F] px-4 text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {shown.map((p) => (
          <Chip
            key={p.id}
            active={p.id === value}
            onClick={() => onChange(p.id === value ? '' : p.id)}
          >
            <span className="max-w-[240px] truncate">{p.name}</span>
          </Chip>
        ))}
      </div>
    </div>
  );
};

function rankPayees(expenses: Expense[], payees: Payee[]) {
  const found = new Map<string, {id: string; name: string; count: number}>();
  for (const e of expenses) {
    const name = payeeName(e, payees);
    if (!name) continue;
    const id = name.toLowerCase();
    const seen = found.get(id);
    if (seen) seen.count += 1;
    else found.set(id, {id, name, count: 1});
  }
  return [...found.values()].sort((a, b) => b.count - a.count);
}
