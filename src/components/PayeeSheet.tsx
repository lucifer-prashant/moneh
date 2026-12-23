import React, {useState} from 'react';
import {Category, Payee} from '../types/expense';
import {keysOf, nameOf, tidyName} from '../utils/payees';
import {
  CategoryPicker,
  Field,
  fieldClass,
  PickRow,
  primaryButton,
  quietButton,
  Sheet,
  Toggle,
} from './ui';

export const PayeeSheet: React.FC<{
  payee: Payee;
  categories: Category[];
  onSave: (payee: Payee) => void;
  onSeparate: (key: string) => void;
  onForget: () => void;
  onClose: () => void;
}> = ({payee, categories, onSave, onSeparate, onForget, onClose}) => {
  const [name, setName] = useState(payee.name);
  const [categoryId, setCategoryId] = useState(payee.categoryId);
  const [ask, setAsk] = useState(payee.ask);
  const [showIds, setShowIds] = useState(false);
  const keys = keysOf(payee);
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
        {keys.length > 1 && (
          <PickRow
            label="Includes"
            value={`${keys.length} UPI IDs or names`}
            open={showIds}
            onToggle={() => setShowIds(!showIds)}
          >
            <ul>
              {keys.map((key) => (
                <li key={key} className="flex min-h-[52px] items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-base">
                      {tidyName(nameOf(key)) || payee.name}
                    </span>
                    <span className="block truncate text-[13px] text-slate-500">
                      {key.split('|')[1] || 'Card or no UPI ID'}
                    </span>
                  </span>
                  <button type="button" onClick={() => onSeparate(key)} className={quietButton}>
                    Separate
                  </button>
                </li>
              ))}
            </ul>
          </PickRow>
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
