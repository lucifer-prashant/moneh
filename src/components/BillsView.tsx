import React, {useState} from 'react';
import {Plus} from 'lucide-react';
import {AppSettings, Category, Expense, PaymentMethod, RecurringRule} from '../types/expense';
import {formatCurrency} from '../utils/formatters';
import {billDay, monthLabel, shiftMonth} from '../utils/months';
import {expectedAmount} from '../utils/plan';
import {
  CategoryIcon,
  CategoryPicker,
  CategoryRow,
  Field,
  fieldClass,
  PaymentPicker,
  PickRow,
  primaryButton,
  quietButton,
  Sheet,
  Toggle,
} from './ui';

interface BillsViewProps {
  expenses: Expense[];
  rules: RecurringRule[];
  dueRules: RecurringRule[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  settings: AppSettings;
  todayKey: string;
  onSaveRule: (rule: RecurringRule) => void;
  onDeleteRule: (id: string) => void;
  onMarkPaid: (rule: RecurringRule, amount: number) => void;
  onSkip: (id: string) => void;
}

export const BillsView: React.FC<BillsViewProps> = ({
  expenses,
  rules,
  dueRules,
  categories,
  paymentMethods,
  settings,
  todayKey,
  onSaveRule,
  onDeleteRule,
  onMarkPaid,
  onSkip,
}) => {
  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null);
  const [paying, setPaying] = useState<RecurringRule | null>(null);
  const monthKey = todayKey.slice(0, 7);
  const money = (n: number) => formatCurrency(n, settings);
  const others = rules
    .filter((r) => !dueRules.includes(r))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.dayOfMonth - b.dayOfMonth);

  const nextDate = (rule: RecurringRule) => {
    if (!rule.active) return 'Paused';
    const key =
      rule.lastProcessedMonth && rule.lastProcessedMonth >= monthKey
        ? shiftMonth(rule.lastProcessedMonth, 1)
        : monthKey;
    return `${rule.autoLog ? 'Added on' : 'Next on'} ${billDay(rule.dayOfMonth, key)} ${monthLabel(key)}`;
  };

  const row = (rule: RecurringRule, detail: string) => (
    <button
      type="button"
      onClick={() => setEditing(rule)}
      className="flex min-h-[64px] w-full items-center gap-3 text-left"
    >
      <CategoryIcon category={categories.find((c) => c.id === rule.categoryId)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base text-slate-100">{rule.title}</span>
        <span className="block text-[13px] text-slate-500">{detail}</span>
      </span>
      <span className={`num text-lg ${rule.active ? 'text-white' : 'text-slate-500'}`}>
        {rule.varies && '~'}
        {money(expectedAmount(rule, expenses))}
      </span>
    </button>
  );

  return (
    <div className="px-4 pt-2 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Bills</h1>
          {rules.length > 0 && (
            <p className="text-sm text-slate-400">
              {money(
                rules
                  .filter((r) => r.active)
                  .reduce((sum, r) => sum + expectedAmount(r, expenses), 0),
              )}{' '}
              a month
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className={`${quietButton} inline-flex items-center gap-1.5`}
        >
          <Plus className="h-4 w-4 text-emerald-400" />
          Add bill
        </button>
      </div>

      {rules.length === 0 && (
        <p className="py-16 text-center text-base text-slate-400">No bills yet.</p>
      )}

      {dueRules.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-amber-300">Due now</h2>
          <ul>
            {dueRules.map((rule) => (
              <li key={rule.id} className="pb-3">
                {row(rule, `Due ${billDay(rule.dayOfMonth, monthKey)} ${monthLabel(monthKey)}`)}
                <div className="flex gap-2 pl-[52px]">
                  <button
                    type="button"
                    onClick={() => (rule.varies ? setPaying(rule) : onMarkPaid(rule, rule.amount))}
                    className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 text-sm font-semibold text-black"
                  >
                    Paid
                  </button>
                  <button type="button" onClick={() => onSkip(rule.id)} className={quietButton}>
                    Skip this month
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-slate-400">Not due yet</h2>
          <ul>
            {others.map((rule) => (
              <li key={rule.id}>{row(rule, nextDate(rule))}</li>
            ))}
          </ul>
        </section>
      )}

      {paying && (
        <PaySheet
          rule={paying}
          expected={expectedAmount(paying, expenses)}
          settings={settings}
          onPaid={(amount) => {
            onMarkPaid(paying, amount);
            setPaying(null);
          }}
          onClose={() => setPaying(null)}
        />
      )}

      {editing && (
        <BillSheet
          rule={editing === 'new' ? null : editing}
          categories={categories}
          paymentMethods={paymentMethods}
          settings={settings}
          todayKey={todayKey}
          onSave={(rule) => {
            onSaveRule(rule);
            setEditing(null);
          }}
          onDelete={(id) => {
            onDeleteRule(id);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

const PaySheet: React.FC<{
  rule: RecurringRule;
  expected: number;
  settings: AppSettings;
  onPaid: (amount: number) => void;
  onClose: () => void;
}> = ({rule, expected, settings, onPaid, onClose}) => {
  const [amount, setAmount] = useState(String(expected));
  const parsed = parseFloat(amount);
  return (
    <Sheet title={`${rule.title} paid`} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed > 0) onPaid(parsed);
        }}
      >
        <Field label={`Amount (${settings.currencySymbol})`}>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`${fieldClass} num text-2xl font-semibold`}
          />
        </Field>
        <button type="submit" disabled={!(parsed > 0)} className={primaryButton}>
          Save
        </button>
      </form>
    </Sheet>
  );
};

const BillSheet: React.FC<{
  rule: RecurringRule | null;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  settings: AppSettings;
  todayKey: string;
  onSave: (rule: RecurringRule) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}> = ({rule, categories, paymentMethods, settings, todayKey, onSave, onDelete, onClose}) => {
  const [title, setTitle] = useState(rule?.title ?? '');
  const [amount, setAmount] = useState(rule ? String(rule.amount) : '');
  const [day, setDay] = useState(String(rule?.dayOfMonth ?? Number(todayKey.slice(8))));
  const [categoryId, setCategoryId] = useState(
    rule?.categoryId ??
      (categories.find((c) => c.id === 'cat_utilities' && !c.archived) ?? categories[0])?.id ??
      '',
  );
  const [paymentMethodId, setPaymentMethodId] = useState(
    rule?.paymentMethodId ?? settings.defaultPaymentMethodId,
  );
  const [autoLog, setAutoLog] = useState(rule?.autoLog ?? false);
  const [varies, setVaries] = useState(rule?.varies ?? false);
  const [openRow, setOpenRow] = useState<'category' | 'payment' | null>(null);
  const [active, setActive] = useState(rule?.active ?? true);

  const parsedAmount = parseFloat(amount);
  const parsedDay = Number(day);
  const valid =
    title.trim() !== '' &&
    parsedAmount > 0 &&
    Number.isInteger(parsedDay) &&
    parsedDay >= 1 &&
    parsedDay <= 31;

  return (
    <Sheet title={rule ? 'Edit bill' : 'New bill'} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          const monthKey = todayKey.slice(0, 7);
          // A new bill whose day has passed was most likely paid already, so start next month.
          const alreadyPassed = billDay(parsedDay, monthKey) < Number(todayKey.slice(8));
          onSave({
            ...rule,
            id: rule?.id ?? `rec_${Date.now()}`,
            title: title.trim(),
            amount: parsedAmount,
            dayOfMonth: parsedDay,
            categoryId,
            paymentMethodId,
            autoLog: autoLog && !varies,
            varies,
            active,
            lastProcessedMonth: rule
              ? rule.lastProcessedMonth
              : alreadyPassed
                ? monthKey
                : undefined,
          });
        }}
      >
        <Field label="Name">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Rent"
            className={fieldClass}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={varies ? 'Usual amount' : 'Amount'}>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Day of month">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className={fieldClass}
            />
          </Field>
        </div>
        <div className="divide-y divide-white/10">
          <PickRow
            label="Category"
            value={<CategoryRow category={categories.find((c) => c.id === categoryId)} />}
            open={openRow === 'category'}
            onToggle={() => setOpenRow(openRow === 'category' ? null : 'category')}
          >
            <CategoryPicker
              categories={categories}
              value={categoryId}
              onChange={(id) => {
                setCategoryId(id);
                setOpenRow(null);
              }}
            />
          </PickRow>
          <PickRow
            label="Paid with"
            value={paymentMethods.find((p) => p.id === paymentMethodId)?.name ?? 'Unknown'}
            open={openRow === 'payment'}
            onToggle={() => setOpenRow(openRow === 'payment' ? null : 'payment')}
          >
            <PaymentPicker
              paymentMethods={paymentMethods}
              value={paymentMethodId}
              onChange={(id) => {
                setPaymentMethodId(id);
                setOpenRow(null);
              }}
            />
          </PickRow>
        </div>
        <div>
          <Toggle label="Amount changes each time" checked={varies} onChange={setVaries} />
          {!varies && <Toggle label="Log automatically" checked={autoLog} onChange={setAutoLog} />}
        </div>
        {rule && <Toggle label="Active" checked={active} onChange={setActive} />}
        <div className="space-y-2">
          <button type="submit" disabled={!valid} className={primaryButton}>
            Save bill
          </button>
          {rule && (
            <button
              type="button"
              onClick={() => onDelete(rule.id)}
              className="min-h-[48px] w-full text-base font-medium text-rose-400"
            >
              Delete bill
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
};
