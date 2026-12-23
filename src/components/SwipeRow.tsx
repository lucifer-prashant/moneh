import React, {useEffect, useRef, useState} from 'react';
import {Trash2} from 'lucide-react';

const WIDTH = 88;
/** Movement before a touch counts as a swipe and not a tap. */
const SLOP = 10;
/** A thumb rolls more than that on a button, so be more patient there. */
const BUTTON_SLOP = 28;

interface Touch {
  x: number;
  y: number;
  from: number;
  onDelete: boolean;
  swiping: boolean;
}

/**
 * Swipe left to uncover Delete, then tap it twice. The row gets narrower instead of sliding off,
 * so you can still read what you are deleting.
 *
 * Taps are read from the touch itself. Android sends no click for the first tap after a swipe.
 */
export const SwipeRow: React.FC<{
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTap: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}> = ({name, open, onOpenChange, onTap, onDelete, children}) => {
  const touch = useRef<Touch | null>(null);
  const handledAt = useRef(0);
  const [drag, setDrag] = useState<number | null>(null);
  const [armed, setArmed] = useState(false);
  const shown = drag ?? (open ? WIDTH : 0);

  useEffect(() => {
    if (!open) setArmed(false);
  }, [open]);

  const pressDelete = () => (armed ? onDelete() : setArmed(true));
  const settle = drag === null ? 'transition-all duration-150 motion-reduce:transition-none' : '';

  const uncovered = (e: React.PointerEvent, t: Touch) =>
    Math.min(WIDTH, Math.max(0, t.from + t.x - e.clientX));

  return (
    <div
      className="relative overflow-hidden"
      style={{touchAction: 'pan-y'}}
      onPointerDown={(e) => {
        touch.current = {
          x: e.clientX,
          y: e.clientY,
          from: open ? WIDTH : 0,
          onDelete: (e.target as Element).closest('[data-delete]') !== null,
          swiping: false,
        };
      }}
      onPointerMove={(e) => {
        const t = touch.current;
        if (!t) return;
        if (!t.swiping) {
          const x = Math.abs(e.clientX - t.x);
          if (x < (t.onDelete ? BUTTON_SLOP : SLOP) || x < Math.abs(e.clientY - t.y)) return;
          t.swiping = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        setDrag(uncovered(e, t));
      }}
      onPointerUp={(e) => {
        const t = touch.current;
        touch.current = null;
        setDrag(null);
        if (!t) return;
        if (t.swiping) onOpenChange(uncovered(e, t) > (t.from === 0 ? WIDTH / 3 : (WIDTH * 2) / 3));
        else if (t.onDelete) pressDelete();
        else if (open) onOpenChange(false);
        else return;
        handledAt.current = Date.now();
      }}
      onPointerCancel={() => {
        touch.current = null;
        setDrag(null);
      }}
      onClickCapture={(e) => {
        // The touch was dealt with above. A keyboard press has no touch, and a detail of 0.
        if (e.detail === 0 || Date.now() - handledAt.current > 400) return;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <div className={settle} style={{marginRight: shown}} onClick={onTap}>
        {children}
      </div>
      {(shown > 0 || open) && (
        <button
          type="button"
          data-delete
          aria-label={armed ? `Tap again to delete ${name}` : `Delete ${name}`}
          onClick={(e) => e.detail === 0 && pressDelete()}
          className={`absolute inset-y-1 right-0 flex flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold text-white ${settle} ${
            armed ? 'bg-red-500 ring-2 ring-inset ring-white' : 'bg-red-700'
          }`}
          style={{
            width: WIDTH - 8,
            touchAction: 'none',
            transform: `translateX(${WIDTH - shown}px)`,
          }}
        >
          <Trash2 className="h-5 w-5" />
          {armed ? 'Sure?' : 'Delete'}
        </button>
      )}
    </div>
  );
};
