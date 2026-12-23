import React, {useState} from 'react';
import {AppSettings, Payday, Salary} from '../types/expense';
import {formatCurrency, formatDay} from '../utils/formatters';
import {Plan} from '../utils/plan';
import {Chip, Field, fieldClass, primaryButton, Sheet} from './ui';

const MoneyInput: React.FC<{value: string; onChange: (value: string) => void; placeholder?: string}> = ({
  value,
  onChange,
  placeholder,
}) => (
  <input
    type="number"
    inputMode="numeric"
    min="0"
    step="any"
    value={value}
    placeholder={placeholder}
    onChange={(e) => onChange(e.target.value)}
    className={`${fieldClass} num text-xl font-semibold`}
  />
);

/** Sets the salary and payday, and how much there is to last until then. */
export const SalarySetupSheet: React.FC<{
  settings: AppSettings;
  needsOpening: boolean;
  onSave: (salary: Salary, opening: number | null) => void;
  onRemove: () => void;
  onClose: () => void;
}> = ({settings, needsOpening, onSave, onRemove, onClose}) => {
  const {salary} = settings;
  const [amount, setAmount] = useState(salary ? String(salary.amount) : '');
  const [savings, setSavings] = useState(salary?.savings ? String(salary.savings) : '');
  const [payday, setPayday] = useState<Payday>(salary?.payday ?? 'second-last-working-day');
  const [day, setDay] = useState(typeof payday === 'number' ? String(payday) : '1');
  const [opening, setOpening] = useState('');

  const onDay = typeof payday === 'number';
  const parsedDay = Number(day);
  const valid =
    parseFloat(amount) > 0 &&
    (!onDay || (Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 31)) &&
    (!needsOpening || parseFloat(opening) >= 0);

  return (
    <Sheet title="Salary" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          onSave(
            {
              amount: parseFloat(amount),
              payday: onDay ? parsedDay : payday,
              savings: parseFloat(savings) || 0,
            },
            needsOpening ? parseFloat(opening) : null
          );
        }}
      >
        <Field label={`Monthly salary (${settings.currencySymbol})`}>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm text-slate-400">Payday</span>
          <div className="flex flex-wrap gap-2">
            <Chip
              active={payday === 'second-last-working-day'}
              onClick={() => setPayday('second-last-working-day')}
            >
              2nd last working day
            </Chip>
            <Chip active={payday === 'last-working-day'} onClick={() => setPayday('last-working-day')}>
              Last working day
            </Chip>
            <Chip active={onDay} onClick={() => setPayday(parsedDay || 1)}>
              Fixed date
            </Chip>
          </div>
          {onDay && (
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              aria-label="Day of month"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className={`${fieldClass} mt-2`}
            />
          )}
        </div>
        <Field label={`Save each month (${settings.currencySymbol})`}>
          <MoneyInput value={savings} onChange={setSavings} placeholder="0" />
        </Field>
        {needsOpening && (
          <Field label={`Money you have until payday (${settings.currencySymbol})`}>
            <MoneyInput value={opening} onChange={setOpening} />
          </Field>
        )}
        <div className="space-y-2">
          <button type="submit" disabled={!valid} className={primaryButton}>
            Save
          </button>
          {salary && (
            <button
              type="button"
              onClick={onRemove}
              className="min-h-[48px] w-full text-base font-medium text-rose-400"
            >
              Remove salary
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
};

/** Payday: confirm the amount and start the new month. */
export const SalaryInSheet: React.FC<{
  settings: AppSettings;
  onConfirm: (amount: number) => void;
  onClose: () => void;
}> = ({settings, onConfirm, onClose}) => {
  const [amount, setAmount] = useState(String(settings.salary?.amount ?? ''));
  const parsed = parseFloat(amount);
  return (
    <Sheet title="Salary in?" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed > 0) onConfirm(parsed);
        }}
      >
        <Field label={`Amount received (${settings.currencySymbol})`}>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <button type="submit" disabled={!(parsed > 0)} className={primaryButton}>
          Start new month
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] w-full text-base font-medium text-slate-400"
        >
          Not yet
        </button>
      </form>
    </Sheet>
  );
};

/** How the safe-to-spend number was worked out. */
export const PlanSheet: React.FC<{settings: AppSettings; plan: Plan; onClose: () => void}> = ({
  settings,
  plan,
  onClose,
}) => {
  const money = (n: number) => formatCurrency(n, settings);
  const rows: Array<[string, number]> = [
    ['Money in', plan.income],
    ['Savings', -plan.savings],
    ['Spent', -plan.spent],
    ...plan.bills.map((b): [string, number] => [`${b.rule.title}, ${formatDay(b.dueDate)}`, -b.amount]),
  ];
  return (
    <Sheet title={`Until ${formatDay(plan.until)}`} onClose={onClose}>
      <dl>
        {rows
          .filter(([, amount], i) => i === 0 || amount !== 0)
          .map(([label, amount]) => (
            <div key={label} className="flex min-h-[44px] items-center justify-between text-base">
              <dt className="text-slate-300">{label}</dt>
              <dd className="num">{money(amount)}</dd>
            </div>
          ))}
        <div className="mt-1 flex min-h-[52px] items-center justify-between border-t border-white/15 text-lg font-semibold">
          <dt>Left</dt>
          <dd className={`num ${plan.left < 0 ? 'text-rose-300' : ''}`}>{money(plan.left)}</dd>
        </div>
        <div className="flex min-h-[44px] items-center justify-between text-base text-slate-300">
          <dt>Days to go</dt>
          <dd className="num">{plan.daysLeft}</dd>
        </div>
      </dl>
    </Sheet>
  );
};
