import React from 'react';
import {Category, Expense, Payee} from '../types/expense';
import {findPayee, goesTo} from '../utils/payees';
import {CategoryIcon, quietButton, Sheet} from './ui';

/** One shop that is filed two ways: pick one, or say that they are different. */
export const DuplicatesSheet: React.FC<{
  /** Look like one shop or person, but are filed differently. */
  group: Payee[];
  payees: Payee[];
  expenses: Expense[];
  categories: Category[];
  onJoin: (categoryId: string) => void;
  onKeepApart: () => void;
  onClose: () => void;
}> = ({group, payees, expenses, categories, onJoin, onKeepApart, onClose}) => (
  <Sheet title="Same shop?" onClose={onClose}>
    <p className="pb-4 text-base text-slate-300">Pick the category to use for all of them.</p>
    <ul className="space-y-2">
      {group.map((p) => {
        const category = categories.find((c) => c.id === p.categoryId);
        const count = expenses.filter((e) => findPayee(payees, e.payeeKey ?? '') === p).length;
        return (
          <li key={p.key}>
            <button
              type="button"
              onClick={() => onJoin(goesTo(p))}
              className="flex min-h-[64px] w-full items-center gap-3 rounded-xl bg-[#14181F] px-4 text-left active:bg-[#1E242D]"
            >
              <CategoryIcon category={category} />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium">
                  {p.ask ? 'Ask every time' : (category?.name ?? 'Uncategorized')}
                </span>
                <span className="block truncate text-[13px] text-slate-400">
                  {p.name} · {count} {count === 1 ? 'payment' : 'payments'}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
    <button type="button" onClick={onKeepApart} className={`${quietButton} mt-4 w-full`}>
      Not the same, keep separate
    </button>
  </Sheet>
);
