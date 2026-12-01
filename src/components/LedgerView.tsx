import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2, X} from 'lucide-react';
import {
  AppSettings,
  Category,
  Expense,
  FilterState,
  PaymentMethod,
} from '../types/expense';
import {filterExpenses} from '../utils/analytics';
import {
  exportExpensesToCsv,
  formatCurrency,
  formatDateFriendly,
  formatTimeShort,
  toDatetimeLocalInput,
  toLocalDateKey,
} from '../utils/formatters';
import {FilterBar} from './FilterBar';
import {DynamicIcon} from './IconPicker';

interface LedgerViewProps {
  expenses: Expense[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  settings: AppSettings;
  filter: FilterState;
  onFilterChange: (next: FilterState) => void;
  onUpdateExpense: (id: string, patch: Partial<Expense>) => void;
  onDeleteExpense: (id: string) => void;
  onOpenQuickEntry: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  expenses,
  categories,
  paymentMethods,
  tags,
  settings,
  filter,
  onFilterChange,
  onUpdateExpense,
  onDeleteExpense,
  onOpenQuickEntry,
}) => {
  const [editing, setEditing] = useState<Expense | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editCatId, setEditCatId] = useState('');
  const [editPmId, setEditPmId] = useState('');
  const [editTimestamp, setEditTimestamp] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editNote, setEditNote] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const pmMap = useMemo(
    () => new Map(paymentMethods.map((p) => [p.id, p])),
    [paymentMethods]
  );

  const filtered = useMemo(
    () => filterExpenses(expenses, filter, categories, paymentMethods),
    [expenses, filter, categories, paymentMethods]
  );

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, {dateKey: string; total: number; items: Expense[]}>();
    for (const exp of filtered) {
      const dk = toLocalDateKey(exp.timestamp);
      const existing = groups.get(dk) ?? {dateKey: dk, total: 0, items: []};
      existing.total += exp.amount;
      existing.items.push(exp);
      groups.set(dk, existing);
    }
    return Array.from(groups.values());
  }, [filtered]);

  const totalFiltered = useMemo(
    () => filtered.reduce((s, e) => s + e.amount, 0),
    [filtered]
  );

  const openEditor = (exp: Expense) => {
    setEditing(exp);
    setEditAmount(String(exp.amount));
    setEditCatId(exp.categoryId);
    setEditPmId(exp.paymentMethodId);
    setEditTimestamp(toDatetimeLocalInput(exp.timestamp));
    setEditTags(exp.tags);
    setEditNote(exp.note);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const amt = parseFloat(editAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    onUpdateExpense(editing.id, {
      amount: amt,
      categoryId: editCatId,
      paymentMethodId: editPmId,
      timestamp: new Date(editTimestamp).toISOString(),
      tags: editTags,
      note: editNote.trim(),
    });
    setEditing(null);
  };

  const handleExportCsv = () => {
    const csv = exportExpensesToCsv(filtered, categories, paymentMethods);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slatetap-expenses-${toLocalDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5 pb-24 lg:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-50">Expense Ledger</h1>
          <p className="text-xs font-mono-tabular text-slate-400 mt-0.5">
            {filtered.length} entries · {formatCurrency(totalFiltered, settings)} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0C0E12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-white/25 disabled:opacity-40 transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickEntry}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400 transition whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Quick Add</span>
          </button>
        </div>
      </div>

      <FilterBar
        filter={filter}
        onChange={onFilterChange}
        categories={categories}
        paymentMethods={paymentMethods}
        tags={tags}
        showSort={true}
      />

      {groupedByDay.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-[#0C0E12] p-8 text-center">
          <p className="text-sm text-slate-300">No expenses match your current filters.</p>
          <p className="text-xs text-slate-500 mt-1">
            Adjust your date range or search query, or log a new expense.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDay.map((group) => (
            <section key={group.dateKey} className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="font-semibold text-slate-300">
                  {formatDateFriendly(group.dateKey)}
                </span>
                <span className="font-mono-tabular text-slate-400">
                  {formatCurrency(group.total, settings)}
                </span>
              </div>
              <div className="rounded-2xl border border-white/8 bg-[#0C0E12] divide-y divide-white/6 overflow-hidden">
                {group.items.map((exp) => {
                  const cat = catMap.get(exp.categoryId);
                  const pm = pmMap.get(exp.paymentMethodId);
                  const title = exp.note || cat?.name || 'Expense';
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => openEditor(exp)}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.03] active:bg-white/[0.05] transition min-h-[60px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${cat?.colorHex ?? '#64748B'}1F`,
                            color: cat?.colorHex ?? '#94A3B8',
                          }}
                        >
                          <DynamicIcon
                            name={cat?.iconKey ?? 'tag'}
                            className="w-4 h-4"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-100 truncate">
                            {title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400">
                            <span>{cat?.name ?? 'Uncategorized'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{pm?.name ?? 'Other'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {formatTimeShort(exp.timestamp)}
                            </span>
                            {exp.tags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-400/90">
                                  {exp.tags.join(', ')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-sm font-semibold text-slate-100 shrink-0">
                        {formatCurrency(exp.amount, settings)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Edit Expense Sheet / Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#0C0E12] p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="w-10 h-1 bg-white/15 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-50">Edit Expense</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">
                  Amount ({settings.currencySymbol})
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/10 bg-black px-3 text-sm font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Date &amp; Time</span>
                <input
                  type="datetime-local"
                  required
                  value={editTimestamp}
                  onChange={(e) => setEditTimestamp(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-white/10 bg-black px-3 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            <div>
              <span className="text-xs text-slate-400 block mb-1.5">Category</span>
              <div className="grid grid-cols-3 gap-1.5">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setEditCatId(c.id)}
                    className={`min-h-[38px] flex items-center gap-1.5 rounded-xl border px-2.5 text-xs truncate ${
                      editCatId === c.id
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-white'
                        : 'border-white/8 bg-black/50 text-slate-300'
                    }`}
                  >
                    <span style={{color: c.colorHex}}>
                      <DynamicIcon name={c.iconKey} className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-xs text-slate-400 block mb-1.5">Payment Method</span>
              <div className="flex flex-wrap gap-1.5">
                {paymentMethods.map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setEditPmId(pm.id)}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs ${
                      editPmId === pm.id
                        ? 'bg-white text-black border-white font-medium'
                        : 'border-white/8 bg-black/50 text-slate-300'
                    }`}
                  >
                    <DynamicIcon name={pm.iconKey} className="w-3.5 h-3.5" />
                    <span>{pm.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {tags.length > 0 && (
              <div>
                <span className="text-xs text-slate-400 block mb-1.5">Tags</span>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const active = editTags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setEditTags((prev) =>
                            prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs ${
                          active
                            ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                            : 'border-white/8 bg-black/50 text-slate-400'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="block">
              <span className="text-xs text-slate-400 block mb-1">Note</span>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Merchant or description"
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </label>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteExpense(editing.id);
                  setEditing(null);
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 text-black text-sm font-semibold hover:bg-emerald-400 transition"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
