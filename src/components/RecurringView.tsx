import React, {useMemo, useState} from 'react';
import {Check, Pencil, Plus, Repeat, Trash2, X} from 'lucide-react';
import {
  AppSettings,
  Category,
  PaymentMethod,
  RecurringRule,
} from '../types/expense';
import {formatCurrency, toLocalMonthKey} from '../utils/formatters';
import {DynamicIcon} from './IconPicker';

interface RecurringViewProps {
  rules: RecurringRule[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  settings: AppSettings;
  onSaveRule: (rule: RecurringRule) => void;
  onDeleteRule: (id: string) => void;
  onMarkPaid: (rule: RecurringRule) => void;
}

export const RecurringView: React.FC<RecurringViewProps> = ({
  rules,
  categories,
  paymentMethods,
  settings,
  onSaveRule,
  onDeleteRule,
  onMarkPaid,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods[0]?.id ?? '');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [autoLog, setAutoLog] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const pmMap = useMemo(
    () => new Map(paymentMethods.map((p) => [p.id, p])),
    [paymentMethods]
  );

  const currentMonthKey = toLocalMonthKey(new Date());
  const activeTotal = useMemo(
    () => rules.filter((r) => r.active).reduce((sum, r) => sum + r.amount, 0),
    [rules]
  );

  const openCreate = () => {
    setEditId(null);
    setTitle('');
    setAmount('');
    setCategoryId(categories[0]?.id ?? '');
    setPaymentMethodId(paymentMethods[0]?.id ?? '');
    setDayOfMonth('1');
    setAutoLog(false);
    setModalOpen(true);
  };

  const openEdit = (r: RecurringRule) => {
    setEditId(r.id);
    setTitle(r.title);
    setAmount(String(r.amount));
    setCategoryId(r.categoryId);
    setPaymentMethodId(r.paymentMethodId);
    setDayOfMonth(String(r.dayOfMonth));
    setAutoLog(r.autoLog);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    const day = Math.min(31, Math.max(1, parseInt(dayOfMonth, 10) || 1));
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;

    const existing = editId ? rules.find((r) => r.id === editId) : undefined;
    onSaveRule({
      id: editId ?? `rec_${Date.now()}`,
      title: title.trim(),
      amount: num,
      categoryId,
      paymentMethodId,
      dayOfMonth: day,
      autoLog,
      active: existing ? existing.active : true,
      lastProcessedMonth: existing?.lastProcessedMonth,
    });
    setModalOpen(false);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-5 pb-24 lg:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-50">Recurring Expenses</h1>
          <p className="text-xs font-mono-tabular text-slate-400 mt-0.5">
            {rules.filter((r) => r.active).length} active commitments ·{' '}
            {formatCurrency(activeTotal, settings)}/mo
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-black hover:bg-emerald-400 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Add Recurring</span>
        </button>
      </div>

      <div className="rounded-2xl border border-white/8 bg-[#0C0E12] divide-y divide-white/6 overflow-hidden">
        {rules.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No recurring expenses configured yet. Add Rent, Electricity, Internet, or SIPs.
          </div>
        ) : (
          rules.map((rule) => {
            const cat = catMap.get(rule.categoryId);
            const pm = pmMap.get(rule.paymentMethodId);
            const isPaidThisMonth = rule.lastProcessedMonth === currentMonthKey;

            return (
              <div
                key={rule.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !rule.active ? 'opacity-50' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${cat?.colorHex ?? '#10B981'}1F`,
                      color: cat?.colorHex ?? '#10B981',
                    }}
                  >
                    <DynamicIcon name={cat?.iconKey ?? 'repeat'} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-100 truncate">
                        {rule.title}
                      </span>
                      {isPaidThisMonth && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <Check className="w-3 h-3" /> Paid this month
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400">
                      <span className="font-mono-tabular font-medium text-slate-200">
                        {formatCurrency(rule.amount, settings)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{cat?.name ?? 'Category'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pm?.name ?? 'Payment'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Day {rule.dayOfMonth}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rule.autoLog ? 'Auto-logs' : 'Manual tap'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {rule.active && !isPaidThisMonth && (
                    <button
                      type="button"
                      onClick={() => onMarkPaid(rule)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-500 text-black text-xs font-semibold hover:bg-emerald-400 transition"
                    >
                      Log Paid
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSaveRule({...rule, active: !rule.active})}
                    className="min-h-[38px] px-3 rounded-xl border border-white/10 bg-black/50 text-xs text-slate-300 hover:text-white transition"
                  >
                    {rule.active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(rule)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-white/10 bg-black/50 text-slate-300 hover:text-white transition"
                    aria-label={`Edit ${rule.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRule(rule.id)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-white/10 bg-black/50 text-rose-400 hover:bg-rose-500/15 transition"
                    aria-label={`Delete ${rule.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Recurring Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#0C0E12] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-50">
                  {editId ? 'Edit Recurring Expense' : 'New Recurring Expense'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block">
              <span className="text-xs text-slate-400 block mb-1">Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Rent, Electricity, Fiber Internet, SIP"
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">
                  Amount ({settings.currencySymbol})
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-sm font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Day of Month (1–31)</span>
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-3 text-sm font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Category</span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Payment Method</span>
                <select
                  value={paymentMethodId}
                  onChange={(e) => setPaymentMethodId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-white/10 bg-black px-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {paymentMethods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/50 p-3 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-200">
                  Auto-log automatically on due day
                </div>
                <div className="text-[11px] text-slate-500">
                  Off = prompts you on Insights for 1-tap confirmation
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoLog}
                onChange={(e) => setAutoLog(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-emerald-500 text-black text-sm font-semibold hover:bg-emerald-400 transition"
            >
              Save Recurring Rule
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
