import {useEffect, useRef} from 'react';

/** Open sheets, newest last. Android's back button closes these before it changes the screen. */
const stack: Array<() => void> = [];

export function useBackHandler(onBack: () => void): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    const handler = () => latest.current();
    stack.push(handler);
    return () => {
      stack.splice(stack.indexOf(handler), 1);
    };
  }, []);
}

/** Runs the newest handler. Returns false when there is nothing left to close. */
export function goBack(): boolean {
  const handler = stack[stack.length - 1];
  handler?.();
  return handler !== undefined;
}
