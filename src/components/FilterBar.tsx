import React, {useState} from 'react';
import {RotateCcw, Search, SlidersHorizontal, X} from 'lucide-react';
import {DEFAULT_FILTER_STATE} from '../data/defaults';
import {
  Category,
  DatePreset,
  FilterState,
  PaymentMethod,
  SortOption,
  TimeOfDayFilter,
} from '../types/expense';
import {DynamicIcon} from './IconPicker';

interface FilterBarProps {
  filter: FilterState;
  onChange: (next: FilterState) => void;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  tags: string[];
  showSort?: boolean;
}

const DATE_PRESETS: Array<{id: DatePreset; label: string}> = [
  {id: 'today', label: 'Today'},
  {id: '7d', label: '7D'},
  {id: '30d', label: '30D'},
  {id: 'month', label: 'This Month'},
  {id: 'all', label: 'All'},
  {id: 'custom', label: 'Custom'},
];

const TIME_WINDOWS: Array<{id: TimeOfDayFilter; label: string}> = [
  {id: 'all', label: 'Any Time'},
  {id: 'morning', label: 'Morning'},
  {id: 'afternoon', label: 'Afternoon'},
  {id: 'evening', label: 'Evening'},
  {id: 'night', label: 'Night'},
];

const SORT_OPTIONS: Array<{id: SortOption; label: string}> = [
  {id: 'newest', label: 'Newest'},
  {id: 'oldest', label: 'Oldest'},
  {id: 'highest', label: 'Highest'},
  {id: 'lowest', label: 'Lowest'},
];

export const FilterBar: React.FC<FilterBarProps> = ({
  filter,
  onChange,
  categories,
  paymentMethods,
  tags,
  showSort = false,
}) => {
  const [expanded, setExpanded] = useState(false);

  const activeAdvancedCount =
    filter.categoryIds.length +
    filter.paymentMethodIds.length +
    filter.tags.length +
    (filter.timeOfDay !== 'all' ? 1 : 0) +
    (filter.minAmount !== '' ? 1 : 0) +
    (filter.maxAmount !== '' ? 1 : 0);

  const hasAnyFilter =
    activeAdvancedCount > 0 ||
    filter.searchQuery !== '' ||
    filter.datePreset !== DEFAULT_FILTER_STATE.datePreset;

  const toggleId = (arr: string[], id: string) =>
    arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

  return (
    <div className="space-y-3">
      {/* Row 1: Date Presets + Search + Filter Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="flex items-center gap-1 overflow-x-auto p-1 rounded-xl border border-white/8 bg-[#0C0E12] no-scrollbar">
          {DATE_PRESETS.map((p) => {
            const active = filter.datePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({...filter, datePreset: p.id})}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500 text-black font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filter.searchQuery}
              onChange={(e) => onChange({...filter, searchQuery: e.target.value})}
              placeholder="Search notes, categories, UPI, tags..."
              className="w-full min-h-[44px] rounded-xl border border-white/8 bg-[#0C0E12] pl-9 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
            {filter.searchQuery && (
              <button
                type="button"
                onClick={() => onChange({...filter, searchQuery: ''})}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              expanded || activeAdvancedCount > 0
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                : 'border-white/8 bg-[#0C0E12] text-slate-300 hover:border-white/20'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeAdvancedCount > 0 && (
              <span className="font-mono-tabular text-[11px] bg-emerald-500 text-black rounded-md px-1.5 py-0.5 font-semibold">
                {activeAdvancedCount}
              </span>
            )}
          </button>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_FILTER_STATE)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/8 bg-[#0C0E12] px-3 py-2 text-xs text-slate-400 hover:text-white transition whitespace-nowrap shrink-0"
              title="Reset all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Custom Date Pickers when Custom preset is active */}
      {filter.datePreset === 'custom' && (
        <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-white/8 bg-[#0C0E12] p-3">
          <label className="block">
            <span className="text-[11px] text-slate-400 block mb-1">Start Date</span>
            <input
              type="date"
              value={filter.customStart}
              onChange={(e) => onChange({...filter, customStart: e.target.value})}
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-black px-3 py-1.5 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-400 block mb-1">End Date</span>
            <input
              type="date"
              value={filter.customEnd}
              onChange={(e) => onChange({...filter, customEnd: e.target.value})}
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-black px-3 py-1.5 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </label>
        </div>
      )}

      {/* Expandable Multi-Filter Panel */}
      {expanded && (
        <div className="rounded-2xl border border-white/10 bg-[#0C0E12] p-4 space-y-4">
          {/* Categories */}
          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">Categories</div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const active = filter.categoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filter,
                        categoryIds: toggleId(filter.categoryIds, cat.id),
                      })
                    }
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition ${
                      active
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-white'
                        : 'border-white/8 bg-black/50 text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span style={{color: cat.colorHex}}>
                      <DynamicIcon name={cat.iconKey} className="w-3.5 h-3.5" />
                    </span>
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Methods */}
          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">Payment Methods</div>
            <div className="flex flex-wrap gap-1.5">
              {paymentMethods.map((pm) => {
                const active = filter.paymentMethodIds.includes(pm.id);
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filter,
                        paymentMethodIds: toggleId(filter.paymentMethodIds, pm.id),
                      })
                    }
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition ${
                      active
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-white'
                        : 'border-white/8 bg-black/50 text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <DynamicIcon name={pm.iconKey} className="w-3.5 h-3.5" />
                    <span>{pm.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          {tags.length > 0 && (
            <div>
              <div className="text-xs font-medium text-slate-400 mb-2">Tags</div>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const active = filter.tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        onChange({...filter, tags: toggleId(filter.tags, t)})
                      }
                      className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs transition ${
                        active
                          ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/8 bg-black/50 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Time of Day, Amount Bounds & Sort */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 border-t border-white/8">
            <div>
              <div className="text-xs font-medium text-slate-400 mb-1.5">Time of Day</div>
              <div className="flex flex-wrap gap-1">
                {TIME_WINDOWS.map((tw) => (
                  <button
                    key={tw.id}
                    type="button"
                    onClick={() => onChange({...filter, timeOfDay: tw.id})}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition ${
                      filter.timeOfDay === tw.id
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-white'
                        : 'border-white/8 bg-black/50 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tw.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-1.5">Amount Range</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  placeholder="Min"
                  value={filter.minAmount}
                  onChange={(e) => onChange({...filter, minAmount: e.target.value})}
                  className="min-h-[38px] rounded-xl border border-white/10 bg-black px-2.5 text-xs font-mono-tabular text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Max"
                  value={filter.maxAmount}
                  onChange={(e) => onChange({...filter, maxAmount: e.target.value})}
                  className="min-h-[38px] rounded-xl border border-white/10 bg-black px-2.5 text-xs font-mono-tabular text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {showSort && (
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1.5">Sort By</div>
                <div className="flex flex-wrap gap-1">
                  {SORT_OPTIONS.map((so) => (
                    <button
                      key={so.id}
                      type="button"
                      onClick={() => onChange({...filter, sortBy: so.id})}
                      className={`px-2.5 py-1.5 rounded-lg text-xs border transition ${
                        filter.sortBy === so.id
                          ? 'border-emerald-500/70 bg-emerald-500/15 text-white'
                          : 'border-white/8 bg-black/50 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {so.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
