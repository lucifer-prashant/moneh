import React, {useMemo, useState} from 'react';
import {AppSettings, Category, Expense, Income} from '../types/expense';
import {formatCompact, formatCurrency, toLocalDateKey} from '../utils/formatters';
import {monthName, periodMonth, totalIn} from '../utils/insights';
import {monthLabel} from '../utils/months';
import {addDays, DateRange, daysBetween, periodRange} from '../utils/plan';
import {useScreenState} from '../utils/screenState';
import type {HistoryFilter} from './HistoryView';
import {ChartSection} from './charts';
import {CategoryIcon, Toggle} from './ui';

const MAX_MONTHS = 60;

/** Every month as a bar. Tap two to put them side by side. */
export const CompareMonths: React.FC<{
  /** Already narrowed by the filters. */
  expenses: Expense[];
  categories: Category[];
  settings: AppSettings;
  incomes: Income[];
  todayKey: string;
  onOpen: (patch: Partial<HistoryFilter>) => void;
}> = ({expenses, categories, settings, incomes, todayKey, onOpen}) => {
  const months = useMemo(() => {
    const first = expenses.reduce(
      (day, e) => (e.timestamp < day ? e.timestamp : day),
      new Date().toISOString(),
    );
    const firstDay = toLocalDateKey(first);
    const list: Array<{key: string; label: string; tick: string; range: DateRange; total: number}> =
      [];
    for (let offset = 0; offset > -MAX_MONTHS; offset--) {
      const range = periodRange(offset, settings, incomes, todayKey);
      // Always show at least two, so there is something to compare.
      if (range.to <= firstDay && list.length >= 2) break;
      const month = periodMonth(range);
      list.unshift({
        key: range.from,
        label: monthLabel(month),
        tick: monthName(month),
        range,
        total: totalIn(expenses, range),
      });
    }
    return list;
  }, [expenses, settings, incomes, todayKey]);

  const [picks, setPicks] = useScreenState<string[]>('comparePicks', []);
  const [sameDays, setSameDays] = useScreenState('sameDays', true);
  const chosen = months.filter((m) => picks.includes(m.key));
  const [a, b] = chosen.length === 2 ? chosen : months.slice(-2);

  const money = (n: number) => formatCurrency(n, settings);
  const peak = Math.max(...months.map((m) => m.total), 1);
  const running = todayKey < b.range.to;
  const elapsed = daysBetween(b.range.from, todayKey) + 1;
  const cut = (range: DateRange): DateRange => {
    if (!running || !sameDays) return range;
    const end = addDays(range.from, elapsed);
    return {from: range.from, to: end < range.to ? end : range.to};
  };
  const ranges = [cut(a.range), cut(b.range)];
  const totals = ranges.map((r) => totalIn(expenses, r));
  const change = totals[1] - totals[0];

  const rows = [...new Set(expenses.map((e) => e.categoryId))]
    .map((id) => {
      const own = expenses.filter((e) => e.categoryId === id);
      return {
        id,
        category: categories.find((c) => c.id === id),
        values: ranges.map((r) => totalIn(own, r)),
      };
    })
    .filter((r) => r.values[0] > 0 || r.values[1] > 0)
    .sort((x, y) => Math.max(...y.values) - Math.max(...x.values));
  const widest = Math.max(...rows.flatMap((r) => r.values), 1);

  const pick = (key: string) => {
    const now = picks.length === 2 ? picks : [a.key, b.key];
    // The one picked longest ago makes room for the new one.
    if (!now.includes(key)) setPicks([now[1], key]);
  };
  const colorOf = (key: string) =>
    key === b.key ? 'bg-emerald-500' : key === a.key ? 'bg-slate-300' : 'bg-[#2A323E]';
  const openMonth = (i: number, patch: Partial<HistoryFilter> = {}) =>
    onOpen({from: ranges[i].from, to: addDays(ranges[i].to, -1), ...patch});

  return (
    <>
      <ChartSection title="All months">
        <div
          className="no-scrollbar flex h-44 items-stretch gap-2 overflow-x-auto"
          ref={(box) => {
            if (box && picks.length === 0) box.scrollLeft = box.scrollWidth;
          }}
        >
          {months.map((m) => {
            const on = m.key === a.key || m.key === b.key;
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                aria-label={`${m.label}: ${money(m.total)}`}
                onClick={() => pick(m.key)}
                className="flex min-w-12 flex-1 flex-col items-center"
              >
                <span className="flex w-full flex-1 flex-col items-center justify-end border-b border-white/15">
                  <span className={`num mb-1 text-xs ${on ? 'text-white' : 'text-slate-400'}`}>
                    {formatCompact(m.total, settings)}
                  </span>
                  <span
                    className={`w-full max-w-12 rounded-t-[4px] ${colorOf(m.key)}`}
                    style={{height: m.total ? `max(3px, ${(m.total / peak) * 82}%)` : 0}}
                  />
                </span>
                <span
                  className={`mt-1 text-xs ${on ? 'font-semibold text-white' : 'text-slate-500'}`}
                >
                  {m.tick}
                </span>
              </button>
            );
          })}
        </div>
      </ChartSection>

      <div className="mt-6 grid grid-cols-2 gap-2">
        {[a, b].map((m, i) => (
          <button
            key={m.key}
            type="button"
            onClick={() => openMonth(i)}
            className="min-w-0 rounded-xl bg-[#0C0E12] px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-sm text-slate-300">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${colorOf(m.key)}`} />
              <span className="truncate">{m.label}</span>
            </span>
            <span
              className="num mt-1 block truncate text-2xl font-semibold"
              data-testid={`compare-${i}`}
            >
              {money(totals[i])}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-slate-300">
        {change === 0
          ? 'The same'
          : `${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} in ${b.label}`}
        {change !== 0 && totals[0] > 0 && ` (${Math.round((Math.abs(change) / totals[0]) * 100)}%)`}
      </p>
      {running && (
        <div className="mt-2">
          <Toggle
            label={`First ${elapsed} days of each`}
            checked={sameDays}
            onChange={setSameDays}
          />
        </div>
      )}

      {rows.length > 0 && (
        <ChartSection title="Categories">
          <ul>
            {rows.map(({id, category, values}) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => openMonth(values[1] > 0 ? 1 : 0, {categoryId: id})}
                  className="flex min-h-[72px] w-full items-center gap-3 text-left"
                >
                  <CategoryIcon category={category} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base">
                      {category?.name ?? 'Uncategorized'}
                    </span>
                    {values.map((v, i) => (
                      <span key={i} className="mt-1 flex items-center gap-2">
                        <span className="h-2 flex-1">
                          <span
                            className={`block h-full rounded-r-[4px] ${i === 0 ? 'bg-slate-300' : 'bg-emerald-500'}`}
                            style={{width: v ? `max(3px, ${(v / widest) * 100}%)` : 0}}
                          />
                        </span>
                        <span className="num w-20 text-right text-sm text-slate-200">
                          {money(v)}
                        </span>
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ChartSection>
      )}
    </>
  );
};
