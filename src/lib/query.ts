import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tiny data cache. Screens read with useQuery(key, loader); after a change,
 * invalidate('bills') reloads every mounted query whose key starts with 'bills'.
 */
type Listener = () => void;
const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<Listener>>();

export function invalidate(...prefixes: string[]) {
  for (const key of [...listeners.keys()]) {
    if (prefixes.some((p) => key === p || key.startsWith(p + ':'))) {
      cache.delete(key);
      listeners.get(key)?.forEach((l) => l());
    }
  }
}

export function clearCache() { cache.clear(); }

export function useQuery<T>(key: string | null, loader: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(() => (key ? (cache.get(key) as T | undefined) : undefined));
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState<boolean>(!!key && !cache.has(key));
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const run = useRef(0);

  const load = useCallback(async () => {
    if (!key) return;
    const id = ++run.current;
    setLoading(true);
    try {
      const value = await loaderRef.current();
      if (id !== run.current) return;
      cache.set(key, value);
      setData(value);
      setError(null);
    } catch (e: any) {
      if (id !== run.current) return;
      setError(e instanceof Error ? e : new Error(String(e?.message ?? e)));
    } finally {
      if (id === run.current) setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    if (!key) { setData(undefined); setLoading(false); return; }
    if (cache.has(key)) setData(cache.get(key) as T);
    load();
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(load);
    return () => { set!.delete(load); };
  }, [key, load]);

  return { data, error, loading: loading && data === undefined, refreshing: loading && data !== undefined, reload: load };
}
