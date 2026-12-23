import React, {useState} from 'react';
import {ChevronRight, Trash2} from 'lucide-react';
import {AppSettings, Category, Expense, PaymentMethod} from '../types/expense';
import {
  formatCurrency,
  formatDateFriendly,
  formatTimeShort,
  toDatetimeLocalInput,
  toLocalDateKey,
} from '../utils/formatters';
import {
  CategoryPicker,
  CategoryRow,
  fieldClass,
  PaymentPicker,
  PickRow,
  primaryButton,
  Sheet,
  TagPicker,
} from './ui';

interface ExpenseSheetProps {
  expense: Expense;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  settings: AppSettings;
  onSave: (patch: Partial<Expense>) => void;
  onSplit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const ExpenseSheet: React.FC<ExpenseSheetProps> = ({
  expense,
  categories,
  paymentMethods,
  tags,
  settings,
  onSave,
  onSplit,
  onDelete,
  onClose,
}) => {
  const [amount, setAmount] = useState(String(expense.amount));
  const [note, setNote] = useState(expense.note);
  const [categoryId, setCategoryId] = useState(expense.categoryId);
  const [paymentMethodId, setPaymentMethodId] = useState(expense.paymentMethodId);
  const [time, setTime] = useState(toDatetimeLocalInput(expense.timestamp));
  const [selectedTags, setSelectedTags] = useState(expense.tags);
  const [open, setOpen] = useState<'category' | 'payment' | 'tags' | null>(null);

  const parsed = parseFloat(amount);
  const valid = parsed > 0 && time !== '';
  const toggle = (row: typeof open) => setOpen(open === row ? null : row);
  const when = time ? new Date(time).toISOString() : expense.timestamp;

  return (
    <Sheet title="Edit expense" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          const timeChanged = time !== toDatetimeLocalInput(expense.timestamp);
          onSave({
            amount: parsed,
            note: note.trim(),
            categoryId,
            paymentMethodId,
            tags: selectedTags,
            timestamp: timeChanged ? new Date(time).toISOString() : expense.timestamp,
          });
        }}
      >
        <label className="flex items-baseline justify-center gap-1 pb-4">
          <span className="num text-2xl text-slate-400">{settings.currencySymbol}</span>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            aria-label="Amount"
            value={amount}
            readOnly={!!expense.split}
            onClick={() => expense.split && onSplit()}
            onChange={(e) => setAmount(e.target.value)}
            style={{width: `${Math.max(1, amount.length) + 0.5}ch`}}
            className="num max-w-[80%] rounded-lg bg-transparent text-5xl font-semibold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </label>
        <input
          type="text"
          aria-label="Note"
          placeholder="Add a note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={fieldClass}
        />
        <div className="mt-3 divide-y divide-white/10">
          <PickRow
            label="Category"
            value={<CategoryRow category={categories.find((c) => c.id === categoryId)} />}
            open={open === 'category'}
            onToggle={() => toggle('category')}
          >
            <CategoryPicker
              categories={categories}
              value={categoryId}
              onChange={(id) => {
                setCategoryId(id);
                setOpen(null);
              }}
            />
          </PickRow>
          <PickRow
            label="Paid with"
            value={paymentMethods.find((p) => p.id === paymentMethodId)?.name ?? 'Unknown'}
            open={open === 'payment'}
            onToggle={() => toggle('payment')}
          >
            <PaymentPicker
              paymentMethods={paymentMethods}
              value={paymentMethodId}
              onChange={(id) => {
                setPaymentMethodId(id);
                setOpen(null);
              }}
            />
          </PickRow>
          <label className="relative flex min-h-[56px] items-center justify-between gap-4 text-base">
            <span className="text-slate-400">Date</span>
            <span>
              {formatDateFriendly(toLocalDateKey(when))}, {formatTimeShort(when)}
            </span>
            {/* The phone's own picker opens from anywhere on the row. */}
            <input
              type="datetime-local"
              aria-label="Date and time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              className="absolute inset-0 h-full w-full opacity-0"
            />
          </label>
          {(tags.length > 0 || selectedTags.length > 0) && (
            <PickRow
              label="Tags"
              value={selectedTags.join(', ') || 'None'}
              open={open === 'tags'}
              onToggle={() => toggle('tags')}
            >
              <TagPicker tags={tags} value={selectedTags} onChange={setSelectedTags} />
            </PickRow>
          )}
        </div>
        <button
          type="button"
          onClick={onSplit}
          className="flex min-h-[56px] w-full items-center justify-between gap-4 border-t border-white/10 text-left text-base"
        >
          <span className="text-slate-400">Split</span>
          <span className="flex items-center gap-2">
            {expense.split
              ? `Part of ${formatCurrency(expense.split.amount, settings)}`
              : 'My share, or into parts'}
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </span>
        </button>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            aria-label="Delete expense"
            onClick={onDelete}
            className="flex h-[52px] w-14 shrink-0 items-center justify-center rounded-xl bg-[#14181F] text-rose-400"
          >
            <Trash2 className="h-5 w-5" />
          </button>
          <button type="submit" disabled={!valid} className={primaryButton}>
            Save changes
          </button>
        </div>
      </form>
    </Sheet>
  );
};
