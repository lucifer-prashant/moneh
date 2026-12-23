import {useEffect, useRef} from 'react';

/** What Android's back button should close, newest last. */
const stack: Array<() => void> = [];

export function useBackHandler(onBack: () => void, active = true): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const handler = () => latest.current();
    stack.push(handler);
    return () => {
      stack.splice(stack.indexOf(handler), 1);
    };
  }, [active]);
}

/** Runs the newest handler. Returns false when there is nothing left to close. */
export function goBack(): boolean {
  const handler = stack[stack.length - 1];
  handler?.();
  return handler !== undefined;
}
