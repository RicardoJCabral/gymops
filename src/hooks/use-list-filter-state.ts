import { useState } from 'react';

// Module-level store so filter state (search/status/sort) survives a screen
// unmounting and remounting during the same app session (e.g. navigating to
// a detail screen and back, or switching tabs), without needing a global
// context provider or persistence to disk.
const store: Record<string, unknown> = {};

// Lets a screen (e.g. the dashboard) preset another screen's list filter
// before navigating to it, so clicking a KPI can land on filtered records.
export function presetListFilter(key: string, patch: Record<string, unknown>) {
  store[key] = { ...(store[key] as Record<string, unknown> | undefined), ...patch };
}

export function useListFilterState<T extends Record<string, unknown>>(key: string, initial: T): [T, (patch: Partial<T>) => void, () => void] {
  // `store[key]` may hold only a partial patch (e.g. { status: 'overdue' }) written by
  // presetListFilter() before this screen ever mounted — always merge over `initial` so every
  // field (query/sort/direction/etc.) stays defined, instead of returning the partial object as-is.
  const [state, setState] = useState<T>(() => ({ ...initial, ...(store[key] as Partial<T> | undefined) }));
  function update(patch: Partial<T>) {
    setState((prev) => {
      const next = { ...prev, ...patch };
      store[key] = next;
      return next;
    });
  }
  function reset() {
    store[key] = initial;
    setState(initial);
  }
  return [state, update, reset];
}
