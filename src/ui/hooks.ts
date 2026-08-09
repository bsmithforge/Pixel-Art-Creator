import { useCallback, useState } from "react";

/** useState persisted to localStorage as JSON. */
export function useLocalJson<T>(key: string, initial: T | (() => T)) {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) return JSON.parse(raw) as T;
    } catch {
      // fall through to initial
    }
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      setState((prev) => {
        const next = typeof v === "function" ? (v as (prev: T) => T)(prev) : v;
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // storage full/blocked — state still updates in memory
        }
        return next;
      });
    },
    [key],
  );

  return [state, set] as const;
}
