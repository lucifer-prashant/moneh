import {createContext, Dispatch, SetStateAction, useContext, useState} from 'react';

/** What a screen looked like when you left it, so going back shows it that way again. */
export const ScreenContext = createContext<Record<string, unknown>>({});

/** useState that comes back when you return to the screen. */
export function useScreenState<T>(
  name: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const kept = useContext(ScreenContext);
  const [value, setValue] = useState<T>(name in kept ? (kept[name] as T) : initial);
  kept[name] = value;
  return [value, setValue];
}
