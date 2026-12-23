import React, {useState} from 'react';
import {Category, Payee} from '../types/expense';
import {CategoryPicker, Field, fieldClass, primaryButton, Sheet, Toggle} from './ui';

export const PayeeSheet: React.FC<{
  payee: Payee;
  categories: Category[];
  onSave: (payee: Payee) => void;
  onForget: () => void;
  onClose: () => void;
}> = ({payee, categories, onSave, onForget, onClose}) => {
  const [name, setName] = useState(payee.name);
  const [categoryId, setCategoryId] = useState(payee.categoryId);
  const [ask, setAsk] = useState(payee.ask);
  return (
    <Sheet title={payee.name || 'Payee'} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({...payee, name: name.trim() || payee.name, categoryId, ask});
        }}
      >
        <Field label="Name">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <Toggle label="Ask every time" checked={ask} onChange={setAsk} />
        {!ask && (
          <div>
            <span className="mb-1.5 block text-sm text-slate-400">Category</span>
            <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} />
          </div>
        )}
        <div className="space-y-2">
          <button type="submit" className={primaryButton}>
            Save
          </button>
          <button
            type="button"
            onClick={onForget}
            className="min-h-[48px] w-full text-base font-medium text-rose-400"
          >
            Forget
          </button>
        </div>
      </form>
    </Sheet>
  );
};
