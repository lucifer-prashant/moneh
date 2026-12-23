import React, {useState} from 'react';
import {AppSettings, Category, Payee, UnsortedPayment} from '../types/expense';
import {
  findPayee,
  isAlike,
  isUnusual,
  nameOf,
  samePayee,
  shopName,
  tidyName,
} from '../utils/payees';
import {
  formatCurrency,
  formatDateFriendly,
  formatTimeShort,
  toLocalDateKey,
} from '../utils/formatters';
import {DynamicIcon} from './IconPicker';
import {Field, fieldClass, Sheet, Toggle} from './ui';

interface SortSheetProps {
  payments: UnsortedPayment[];
  payees: Payee[];
  categories: Category[];
  settings: AppSettings;
  onSort: (
    id: string,
    choice: {categoryId: string; amount?: number; name?: string; remember: boolean},
  ) => void;
  onDismiss: (ids: string[]) => void;
  onClose: () => void;
}

export const SortSheet: React.FC<SortSheetProps> = ({payments, onClose, ...rest}) => {
  const payment = nextToSort(payments);
  const title = payments.length === 1 ? 'To sort' : `${payments.length} to sort`;
  return (
    <Sheet title={title} onClose={onClose}>
      {payment ? (
        <SortOne
          key={payment.id}
          payment={payment}
          others={payments.filter((p) => p.id !== payment.id && samePayee(p.key, payment.key))}
          {...rest}
        />
      ) : (
        <p className="py-10 text-center text-base text-slate-400">All sorted.</p>
      )}
    </Sheet>
  );
};

const NEW_MS = 2 * 24 * 60 * 60 * 1000;

/** The newest one, or once those are done, one from whoever has the most waiting. */
function nextToSort(payments: UnsortedPayment[]): UnsortedPayment | undefined {
  const newest = [...payments].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  if (newest[0] && Date.now() - new Date(newest[0].timestamp).getTime() < NEW_MS) return newest[0];
  const waiting = new Map<string, number>();
  const who = (p: UnsortedPayment) => shopName(nameOf(p.key)) || p.key;
  for (const p of payments) waiting.set(who(p), (waiting.get(who(p)) ?? 0) + (p.key ? 1 : 0));
  return newest.sort((a, b) => (waiting.get(who(b)) ?? 0) - (waiting.get(who(a)) ?? 0))[0];
}

const SortOne: React.FC<
  Omit<SortSheetProps, 'payments' | 'onClose'> & {
    payment: UnsortedPayment;
    /** Waiting from the same payee. */
    others: UnsortedPayment[];
  }
> = ({payment, others, payees, categories, settings, onSort, onDismiss}) => {
  const known = findPayee(payees, payment.key) ?? payees.find((p) => isAlike(p, payment.key));
  const [name, setName] = useState(known?.name || tidyName(payment.payee));
  const [remember, setRemember] = useState(!known?.ask);
  const [amount, setAmount] = useState('');
  const [needsAmount, setNeedsAmount] = useState(false);

  const choose = (categoryId: string) => {
    const typed = parseFloat(amount);
    if (payment.amount === null && !(typed > 0)) {
      setNeedsAmount(true);
      return;
    }
    onSort(payment.id, {
      categoryId,
      amount: payment.amount ?? typed,
      name,
      remember: remember && payment.key !== '',
    });
  };

  return (
    <div className="space-y-5">
      <div>
        {payment.amount === null ? (
          <Field label="Amount">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setNeedsAmount(false);
              }}
              className={`${fieldClass} num text-2xl font-semibold ${needsAmount ? 'ring-2 ring-amber-400' : ''}`}
            />
          </Field>
        ) : (
          <div className="num text-5xl font-semibold">
            {formatCurrency(payment.amount, settings)}
          </div>
        )}
        <p className="mt-1.5 text-sm text-slate-400">
          {payment.card ? 'Card' : 'UPI'} · {formatDateFriendly(toLocalDateKey(payment.timestamp))},{' '}
          {formatTimeShort(payment.timestamp)}
          {payment.payee &&
            known &&
            known.name !== tidyName(payment.payee) &&
            ` · ${tidyName(payment.payee)}`}
          {known &&
            payment.amount !== null &&
            isUnusual(known, payment.amount) &&
            ' · more than usual'}
        </p>
      </div>
      <Field label="Paid to">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={fieldClass}
        />
      </Field>
      {payment.key !== '' && (
        <Toggle
          label={
            others.length > 0
              ? `Same for ${others.length} more, and next time`
              : 'Remember for next time'
          }
          checked={remember}
          onChange={setRemember}
        />
      )}
      <div className="grid grid-cols-3 gap-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => choose(c.id)}
            className={`flex h-16 flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 text-[13px] font-medium active:bg-emerald-500 active:text-black ${
              known?.categoryId === c.id ? 'bg-[#1A2029] ring-2 ring-emerald-500' : 'bg-[#1A2029]'
            }`}
          >
            <span style={{color: c.colorHex}}>
              <DynamicIcon name={c.iconKey} className="h-5 w-5" />
            </span>
            <span className="w-full truncate text-center">{c.name}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onDismiss([payment, ...(remember ? others : [])].map((p) => p.id))}
        className="min-h-[48px] w-full text-base font-medium text-slate-400"
      >
        {remember && others.length > 0
          ? `Not my expenses (${others.length + 1})`
          : 'Not my expense'}
      </button>
    </div>
  );
};
