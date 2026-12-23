import React, {useEffect, useRef, useState} from 'react';
import {Trash2} from 'lucide-react';

const WIDTH = 96;
/** Movement before a touch counts as a swipe and not a tap. */
const SLOP = 8;

/** Swipe left to uncover Delete, then tap it twice. */
export const SwipeRow: React.FC<{
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTap: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}> = ({name, open, onOpenChange, onTap, onDelete, children}) => {
  const start = useRef<{x: number; y: number; from: number} | null>(null);
  const swiped = useRef(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [armed, setArmed] = useState(false);
  const shift = drag ?? (open ? -WIDTH : 0);

  useEffect(() => {
    if (!open) setArmed(false);
  }, [open]);

  const end = () => {
    if (drag !== null)
      onOpenChange(drag < (start.current?.from === 0 ? -WIDTH / 3 : (-WIDTH * 2) / 3));
    start.current = null;
    setDrag(null);
  };

  return (
    <div
      className="relative overflow-hidden"
      style={{touchAction: 'pan-y'}}
      onPointerDown={(e) => {
        start.current = {x: e.clientX, y: e.clientY, from: open ? -WIDTH : 0};
        swiped.current = false;
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from) return;
        const x = e.clientX - from.x;
        if (drag === null) {
          if (Math.abs(x) < SLOP || Math.abs(x) < Math.abs(e.clientY - from.y)) return;
          swiped.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        setDrag(Math.min(0, Math.max(-WIDTH, from.from + x)));
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(e) => {
        // The end of a swipe is not a tap.
        if (!swiped.current) return;
        swiped.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      {shift < 0 && (
        <button
          type="button"
          aria-label={armed ? `Tap again to delete ${name}` : `Delete ${name}`}
          onClick={() => (armed ? onDelete() : setArmed(true))}
          className={`absolute inset-y-1 right-0 flex flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold text-white ${
            armed ? 'bg-red-500 ring-2 ring-inset ring-white' : 'bg-red-700'
          }`}
          style={{width: WIDTH - 8, touchAction: 'manipulation'}}
        >
          <Trash2 className="h-5 w-5" />
          {armed ? 'Sure?' : 'Delete'}
        </button>
      )}
      <div
        className={`relative bg-black ${drag === null ? 'transition-transform duration-150 motion-reduce:transition-none' : ''}`}
        style={{transform: `translateX(${shift}px)`}}
        // A tap on an open row only closes it.
        onClick={() => (open ? onOpenChange(false) : onTap())}
      >
        {children}
      </div>
    </div>
  );
};
