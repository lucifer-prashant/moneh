import React, {useState} from 'react';
import {Category, Expense, PaymentMethod} from '../types/expense';
import {toDatetimeLocalInput} from '../utils/formatters';
import {CategoryPicker, Field, fieldClass, PaymentPicker, primaryButton, Sheet, TagPicker} from './ui';

interface ExpenseSheetProps {
  expense: Expense;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  onSave: (patch: Partial<Expense>) => void;
  onDelete: () => void;
  onClose: () => void;
}

export const ExpenseSheet: React.FC<ExpenseSheetProps> = ({
  expense,
  categories,
  paymentMethods,
  tags,
  onSave,
  onDelete,
  onClose,
}) => {
  const [amount, setAmount] = useState(String(expense.amount));
  const [note, setNote] = useState(expense.note);
  const [categoryId, setCategoryId] = useState(expense.categoryId);
  const [paymentMethodId, setPaymentMethodId] = useState(expense.paymentMethodId);
  const [time, setTime] = useState(toDatetimeLocalInput(expense.timestamp));
  const [selectedTags, setSelectedTags] = useState(expense.tags);

  const parsed = parseFloat(amount);
  const valid = parsed > 0 && time !== '';

  return (
    <Sheet title="Edit expense" onClose={onClose}>
      <form
        className="space-y-5"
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
        <Field label="Amount">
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
        <Field label="Note">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm text-slate-400">Category</span>
          <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} />
        </div>
        <div>
          <span className="mb-1.5 block text-sm text-slate-400">Paid with</span>
          <PaymentPicker
            paymentMethods={paymentMethods}
            value={paymentMethodId}
            onChange={setPaymentMethodId}
          />
        </div>
        <Field label="Date and time">
          <input
            type="datetime-local"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm text-slate-400">Tags</span>
          <TagPicker tags={tags} value={selectedTags} onChange={setSelectedTags} />
        </div>
        <div className="space-y-2">
          <button type="submit" disabled={!valid} className={primaryButton}>
            Save changes
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="min-h-[48px] w-full text-base font-medium text-rose-400"
          >
            Delete expense
          </button>
        </div>
      </form>
    </Sheet>
  );
};
