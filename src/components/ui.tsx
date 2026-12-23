import React from 'react';
import {ChevronDown, X} from 'lucide-react';
import {Category, PaymentMethod} from '../types/expense';
import {useBackHandler} from '../utils/backStack';
import {DynamicIcon} from './IconPicker';

export const fieldClass =
  'w-full min-h-[48px] rounded-xl bg-[#14181F] px-4 text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500';
export const primaryButton =
  'w-full min-h-[52px] rounded-xl bg-emerald-500 text-base font-semibold text-black active:bg-emerald-400 disabled:opacity-40';
export const quietButton =
  'min-h-[44px] rounded-xl bg-[#14181F] px-4 text-sm font-medium text-slate-100 active:bg-[#1E242D]';

export const Sheet: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({title, onClose, children}) => {
  useBackHandler(onClose);
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Close ${title}`}
        onClick={onClose}
        className="absolute inset-0 bg-black/75"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet-in relative mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl bg-[#0C0E12]"
      >
        <div className="flex items-center justify-between pl-5 pr-2 pt-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-12 w-12 items-center justify-center text-slate-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pt-2">
          {children}
          <div className="h-5" />
          <div className="pb-safe" />
        </div>
      </div>
    </div>
  );
};

export const Field: React.FC<{label: string; children: React.ReactNode}> = ({label, children}) => (
  <label className="block">
    <span className="mb-1.5 block text-sm text-slate-400">{label}</span>
    {children}
  </label>
);

export const Chip: React.FC<{
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({active, onClick, children}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-sm font-medium ${
      active ? 'bg-white text-black' : 'bg-[#14181F] text-slate-300'
    }`}
  >
    {children}
  </button>
);

export const Toggle: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({label, checked, onChange}) => (
  <label className="flex min-h-[52px] items-center justify-between gap-4">
    <span className="text-base text-slate-100">{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-6 w-6 shrink-0 accent-emerald-500"
    />
  </label>
);

export const CategoryIcon: React.FC<{category: Category | undefined; small?: boolean}> = ({
  category,
  small,
}) => {
  const color = category?.colorHex ?? '#94A3B8';
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full ${small ? 'h-7 w-7' : 'h-10 w-10'}`}
      style={{backgroundColor: `${color}22`, color}}
    >
      <DynamicIcon name={category?.iconKey ?? 'tag'} className={small ? 'h-4 w-4' : 'h-5 w-5'} />
    </span>
  );
};

export const CategoryRow: React.FC<{category: Category | undefined}> = ({category}) => (
  <span className="flex min-w-0 items-center gap-2">
    <CategoryIcon category={category} small />
    <span className="truncate">{category?.name ?? 'Uncategorized'}</span>
  </span>
);

/** One line with the current choice. The other choices show only while it is open. */
export const PickRow: React.FC<{
  label: string;
  value: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({label, value, open, onToggle, children}) => (
  <div>
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex min-h-[56px] w-full items-center justify-between gap-4 text-left text-base"
    >
      <span className="shrink-0 text-slate-400">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 truncate">{value}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 ${open ? 'rotate-180' : ''}`} />
      </span>
    </button>
    {open && <div className="pb-4">{children}</div>}
  </div>
);

/** Keeps the current choice listed even after it was hidden in Settings. */
function withCurrent<T extends {id: string; archived: boolean}>(items: T[], id: string): T[] {
  return items.filter((item) => !item.archived || item.id === id);
}

export const CategoryPicker: React.FC<{
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
}> = ({categories, value, onChange}) => (
  <div className="flex flex-wrap gap-2">
    {withCurrent(categories, value).map((c) => (
      <Chip key={c.id} active={c.id === value} onClick={() => onChange(c.id)}>
        <DynamicIcon name={c.iconKey} className="h-4 w-4" />
        {c.name}
      </Chip>
    ))}
  </div>
);

export const PaymentPicker: React.FC<{
  paymentMethods: PaymentMethod[];
  value: string;
  onChange: (id: string) => void;
}> = ({paymentMethods, value, onChange}) => (
  <div className="flex flex-wrap gap-2">
    {withCurrent(paymentMethods, value).map((p) => (
      <Chip key={p.id} active={p.id === value} onClick={() => onChange(p.id)}>
        {p.name}
      </Chip>
    ))}
  </div>
);

export const TagPicker: React.FC<{
  tags: string[];
  value: string[];
  onChange: (tags: string[]) => void;
}> = ({tags, value, onChange}) => (
  <div className="flex flex-wrap gap-2">
    {[...new Set([...tags, ...value])].map((t) => (
      <Chip
        key={t}
        active={value.includes(t)}
        onClick={() => onChange(value.includes(t) ? value.filter((v) => v !== t) : [...value, t])}
      >
        {t}
      </Chip>
    ))}
  </div>
);
