import React, {useState} from 'react';
import {ChevronRight} from 'lucide-react';

export const ChartSection: React.FC<{
  title: string;
  /** What is picked in the chart. Tapping it opens the expenses behind it. */
  picked?: {label: string; value: string; onOpen: () => void} | null;
  children: React.ReactNode;
}> = ({title, picked, children}) => (
  <section className="mt-9">
    <div className="flex min-h-[44px] items-center justify-between gap-3">
      <h2 className="shrink-0 text-base font-semibold">{title}</h2>
      {picked && (
        <button
          type="button"
          onClick={picked.onOpen}
          className="flex min-h-[44px] min-w-0 items-center gap-1 text-sm text-slate-300"
        >
          <span className="truncate">{picked.label}</span>
          <span className="num font-semibold text-white">{picked.value}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
      )}
    </div>
    {children}
  </section>
);

const Peak: React.FC<{label: string}> = ({label}) => (
  <div className="num border-b border-dashed border-white/10 pb-0.5 text-right text-xs text-slate-500">
    {label}
  </div>
);

export interface Bar {
  key: string;
  /** Read out by screen readers. */
  name: string;
  total: number;
  /** Shown under the bar. */
  tick?: string;
}

/** One bar per day, weekday or month. Tapping a bar picks it. */
export const BarChart: React.FC<{
  bars: Bar[];
  picked: string | null;
  onPick: (key: string | null) => void;
  format: (n: number) => string;
  /** Labels for the two ends, for when there are too many bars to label each. */
  ends?: [string, string];
}> = ({bars, picked, onPick, format, ends}) => {
  const peak = Math.max(...bars.map((b) => b.total), 1);
  return (
    <div>
      <Peak label={format(peak)} />
      <div className="flex h-28 items-stretch border-b border-white/15">
        {bars.map((b) => (
          <button
            key={b.key}
            type="button"
            aria-pressed={b.key === picked}
            aria-label={`${b.name}: ${format(b.total)}`}
            onClick={() => onPick(b.key === picked ? null : b.key)}
            className="flex min-w-0 flex-1 flex-col items-center justify-end px-px"
          >
            <span
              className={`w-full max-w-9 rounded-t-[4px] ${
                picked && b.key !== picked ? 'bg-emerald-500/35' : 'bg-emerald-500'
              }`}
              style={{height: b.total ? `max(3px, ${(b.total / peak) * 100}%)` : 0}}
            />
          </button>
        ))}
      </div>
      {ends ? (
        <div className="num mt-1 flex justify-between text-xs text-slate-500">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      ) : (
        <div className="mt-1 flex text-xs">
          {bars.map((b) => (
            <span
              key={b.key}
              className={`flex-1 text-center ${b.key === picked ? 'text-white' : 'text-slate-500'}`}
            >
              {b.tick}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

/** Running totals: this period as a solid line, the one before as a dashed one. */
export const PaceChart: React.FC<{
  current: number[];
  previous: number[];
  /** Days on the axis. */
  length: number;
  picked: number | null;
  onPick: (day: number) => void;
  format: (n: number) => string;
  ends: [string, string];
}> = ({current, previous, length, picked, onPick, format, ends}) => {
  const [dragging, setDragging] = useState(false);
  const last = Math.max(1, length - 1);
  const peak = Math.max(...current, ...previous, 1);
  const x = (day: number) => (Math.min(day, last) / last) * 100;
  const y = (total: number) => 100 - (total / peak) * 100;
  const line = (values: number[]) => values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    onPick(Math.min(current.length - 1, Math.round(share * last)));
  };
  const marked = picked ?? current.length - 1;

  return (
    <div>
      <Peak label={format(peak)} />
      <div
        role="img"
        aria-label={`${format(current[current.length - 1] ?? 0)} so far, against ${format(
          previous[Math.min(current.length, previous.length) - 1] ?? 0,
        )} by the same day before`}
        className="relative h-32 border-b border-white/15"
        style={{touchAction: 'pan-y'}}
        onPointerDown={(e) => {
          setDragging(true);
          pick(e);
        }}
        onPointerMove={(e) => dragging && pick(e)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <polyline
            points={line(previous)}
            stroke="#64748B"
            strokeDasharray="4 5"
            vectorEffect="non-scaling-stroke"
          />
          <polyline points={line(current)} stroke="#10B981" vectorEffect="non-scaling-stroke" />
        </svg>
        {picked !== null && (
          <span className="absolute inset-y-0 w-px bg-white/30" style={{left: `${x(picked)}%`}} />
        )}
        <span
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500 ring-2 ring-black"
          style={{left: `${x(marked)}%`, top: `${y(current[marked] ?? 0)}%`}}
        />
      </div>
      <div className="num mt-1 flex justify-between text-xs text-slate-500">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </div>
    </div>
  );
};

/** A row with a bar for its share of the total. */
export const ShareRow: React.FC<{
  icon?: React.ReactNode;
  name: string;
  value: string;
  share: number;
  color?: string;
  detail: React.ReactNode;
  onOpen: () => void;
}> = ({icon, name, value, share, color, detail, onOpen}) => (
  <li>
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-[64px] w-full items-center gap-3 text-left"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-base text-slate-100">{name}</span>
          <span className="num text-base text-white">{value}</span>
        </span>
        <span className="mt-1.5 block h-1.5 rounded-full bg-[#1A2029]">
          <span
            className="block h-full rounded-full bg-emerald-500"
            style={{width: `${share * 100}%`, backgroundColor: color}}
          />
        </span>
        <span className="mt-1 flex justify-between gap-3 text-[13px] text-slate-400">{detail}</span>
      </span>
    </button>
  </li>
);
