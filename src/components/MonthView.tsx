import React, {useMemo, useState} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {AppSettings, Category, Expense, Income, PaymentMethod} from '../types/expense';
import {formatCurrency, formatDateFriendly, formatDay} from '../utils/formatters';
import {monthLabel, summarize} from '../utils/months';
import {addDays, periodRange, Plan} from '../utils/plan';
import {CategoryIcon, quietButton} from './ui';

interface MonthViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  settings: AppSettings;
  incomes: Income[];
  plan: Plan | null;
  todayKey: string;
  onOpenHistory: (range: {from: string; to: string; categoryId?: string; paymentMethodId?: string}) => void;
  onOpenPlan: () => void;
  onSetSalary: () => void;
}

export const MonthView: React.FC<MonthViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  settings,
  incomes,
  plan,
  todayKey,
  onOpenHistory,
  onOpenPlan,
  onSetSalary,
}) => {
  const [offset, setOffset] = useState(0);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const isCurrent = offset === 0;

  const range = useMemo(
    () => periodRange(offset, settings, incomes, todayKey),
    [offset, settings, incomes, todayKey]
  );
  const month = useMemo(
    () =>
      summarize(
        expenses,
        categories,
        range,
        periodRange(offset - 1, settings, incomes, todayKey),
        todayKey
      ),
    [expenses, categories, range, offset, settings, incomes, todayKey]
  );
  const lastDay = addDays(range.to, -1);
  const label = settings.salary
    ? `${formatDay(range.from)} to ${formatDay(lastDay)}`
    : monthLabel(range.from.slice(0, 7));
  const money = (n: number) => formatCurrency(n, settings);
  const peak = Math.max(...month.days.map((d) => d.total), 1);
  const picked = month.days.find((d) => d.dateKey === pickedDay);
  const wholePeriod = {from: range.from, to: lastDay};
  const used = plan && plan.income > 0 ? Math.min(1, Math.max(0, 1 - plan.left / plan.income)) : 0;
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
        <h1 className="text-lg font-semibold">{label}</h1>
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
            {isCurrent ? 'at this point last month' : 'the month before'}
          </p>
        )}
      </section>

      {isCurrent && plan && (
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
              {money(Math.abs(plan.left))} {plan.left < 0 ? 'over' : `left until ${formatDay(plan.until)}`}
            </span>
            {plan.billsTotal > 0 && <span>{money(plan.billsTotal)} kept for bills</span>}
          </span>
        </button>
      )}
      {isCurrent && !plan && (
        <div className="mt-5 text-center">
          <button type="button" onClick={onSetSalary} className={quietButton}>
            Set your salary
          </button>
        </div>
      )}

      {month.count === 0 ? (
        <p className="py-14 text-center text-base text-slate-400">
          Nothing spent.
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
              <span>{formatDay(range.from)}</span>
              <span>{formatDay(lastDay)}</span>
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
                      onClick={() => onOpenHistory({...wholePeriod, categoryId: id})}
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
                    onClick={() => onOpenHistory({...wholePeriod, paymentMethodId: id})}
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
