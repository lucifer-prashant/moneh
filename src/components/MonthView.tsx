import React, {useMemo, useState} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {AppSettings, Category, Expense, PaymentMethod} from '../types/expense';
import {formatCurrency, formatDateFriendly} from '../utils/formatters';
import {monthLabel, shiftMonth, summarizeMonth} from '../utils/months';
import {CategoryIcon, quietButton} from './ui';

interface MonthViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  settings: AppSettings;
  todayKey: string;
  onOpenHistory: (range: {from: string; to: string; categoryId?: string; paymentMethodId?: string}) => void;
  onSetBudget: () => void;
}

export const MonthView: React.FC<MonthViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  settings,
  todayKey,
  onOpenHistory,
  onSetBudget,
}) => {
  const currentMonth = todayKey.slice(0, 7);
  const [offset, setOffset] = useState(0);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const monthKey = shiftMonth(currentMonth, offset);
  const isCurrent = offset === 0;

  const month = useMemo(
    () => summarizeMonth(expenses, categories, monthKey, todayKey),
    [expenses, categories, monthKey, todayKey]
  );
  const money = (n: number) => formatCurrency(n, settings);
  const peak = Math.max(...month.days.map((d) => d.total), 1);
  const picked = month.days.find((d) => d.dateKey === pickedDay);
  const range = {from: month.days[0].dateKey, to: month.days[month.days.length - 1].dateKey};

  const budget = settings.monthlyBudget;
  const left = budget ? budget - month.total : 0;
  const used = budget ? month.total / budget : 0;
  const barColor = used >= 1 ? 'bg-rose-400' : used >= 0.8 ? 'bg-amber-400' : 'bg-emerald-500';
  const change = month.total - month.previousTotal;

  const move = (by: number) => {
    setOffset((o) => o + by);
    setPickedDay(null);
  };

  return (
    <div className="px-4 pt-2 pb-8">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => move(-1)}
          className="flex h-12 w-12 items-center justify-center text-slate-300"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <h1 className="text-lg font-semibold">{monthLabel(monthKey)}</h1>
        <button
          type="button"
          aria-label="Next month"
          disabled={isCurrent}
          onClick={() => move(1)}
          className="flex h-12 w-12 items-center justify-center text-slate-300 disabled:opacity-25"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      <section className="pt-4 text-center">
        <div className="num text-6xl font-semibold leading-none" data-testid="month-total">
          {money(month.total)}
        </div>
        {month.previousTotal > 0 && (
          <p className="mt-3 text-sm text-slate-400">
            {change === 0
              ? 'Same as '
              : `${money(Math.abs(change))} ${change < 0 ? 'less' : 'more'} than `}
            {isCurrent ? 'at this point last month' : monthLabel(shiftMonth(monthKey, -1))}
          </p>
        )}
      </section>

      {budget ? (
        <section className="mt-6">
          <div
            role="img"
            aria-label={`${Math.round(used * 100)}% of the ${money(budget)} budget used`}
            className="h-3 overflow-hidden rounded-full bg-[#1A2029]"
          >
            <div
              className={`h-full rounded-full ${barColor}`}
              style={{width: `${Math.min(used, 1) * 100}%`}}
            />
          </div>
          <div className="mt-2 flex justify-between text-sm text-slate-400">
            <span className={left < 0 ? 'text-rose-300' : ''}>
              {money(Math.abs(left))} {left < 0 ? 'over budget' : 'left'}
            </span>
            {isCurrent && left > 0 ? (
              <span>
                {money(Math.floor(left / month.daysLeft))} a day for {month.daysLeft}{' '}
                {month.daysLeft === 1 ? 'day' : 'days'}
              </span>
            ) : (
              <span>of {money(budget)}</span>
            )}
          </div>
        </section>
      ) : (
        <div className="mt-5 text-center">
          <button type="button" onClick={onSetBudget} className={quietButton}>
            Set a monthly budget
          </button>
        </div>
      )}

      {month.count === 0 ? (
        <p className="py-14 text-center text-base text-slate-400">
          Nothing spent in {monthLabel(monthKey)}.
        </p>
      ) : (
        <>
          <section className="mt-9">
            <div className="flex min-h-[40px] items-center justify-between">
              <h2 className="text-base font-semibold">Day by day</h2>
              {picked && (
                <button
                  type="button"
                  onClick={() => onOpenHistory({from: picked.dateKey, to: picked.dateKey})}
                  className="min-h-[40px] text-sm text-slate-300"
                >
                  {formatDateFriendly(picked.dateKey)}{' '}
                  <span className="num font-semibold text-white">{money(picked.total)}</span>
                </button>
              )}
            </div>
            <div className="mt-2 flex h-28 items-stretch border-b border-white/15">
              {month.days.map((d) => (
                <button
                  key={d.dateKey}
                  type="button"
                  aria-label={`${formatDateFriendly(d.dateKey)}: ${money(d.total)}`}
                  title={`${formatDateFriendly(d.dateKey)}: ${money(d.total)}`}
                  onClick={() => setPickedDay(d.dateKey === pickedDay ? null : d.dateKey)}
                  className="flex min-w-0 flex-1 flex-col justify-end px-px"
                >
                  <span
                    className={`w-full rounded-t-[4px] ${
                      pickedDay && d.dateKey !== pickedDay ? 'bg-emerald-500/35' : 'bg-emerald-500'
                    }`}
                    style={{height: d.total ? `max(3px, ${(d.total / peak) * 100}%)` : 0}}
                  />
                </button>
              ))}
            </div>
            <div className="num mt-1 flex justify-between text-xs text-slate-500">
              <span>1</span>
              <span>{Math.ceil(month.days.length / 2)}</span>
              <span>{month.days.length}</span>
            </div>
          </section>

          <section className="mt-8">
            <h2 className="text-base font-semibold">Where it went</h2>
            <ul className="mt-2">
              {month.categories.map(({id, category, total}) => {
                const limit = category?.monthlyLimit;
                const over = limit ? total - limit : 0;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onOpenHistory({...range, categoryId: id})}
                      className="flex min-h-[64px] w-full items-center gap-3 text-left"
                    >
                      <CategoryIcon category={category} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-base text-slate-100">
                            {category?.name ?? 'Uncategorized'}
                          </span>
                          <span className="num text-base text-white">{money(total)}</span>
                        </span>
                        <span className="mt-1.5 block h-1.5 rounded-full bg-[#1A2029]">
                          <span
                            className="block h-full rounded-full bg-emerald-500"
                            style={{width: `${(total / month.total) * 100}%`}}
                          />
                        </span>
                        <span className="mt-1 flex justify-between text-[13px] text-slate-500">
                          <span>{Math.round((total / month.total) * 100)}% of spending</span>
                          {!!limit && (
                            <span
                              className={
                                over > 0
                                  ? 'text-rose-300'
                                  : total >= limit * 0.8
                                    ? 'text-amber-300'
                                    : ''
                              }
                            >
                              {money(Math.abs(over))} {over > 0 ? 'over limit' : 'left'}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-base font-semibold">How you paid</h2>
            <ul className="mt-1">
              {month.payments.map(({id, total}) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onOpenHistory({...range, paymentMethodId: id})}
                    className="flex min-h-[48px] w-full items-center justify-between text-base text-slate-300"
                  >
                    <span>{paymentMethods.find((p) => p.id === id)?.name ?? 'Unknown'}</span>
                    <span className="num text-white">{money(total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};
