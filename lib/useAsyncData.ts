'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Keyed async data hook (React-docs "fetch in effect" pattern done without
 * synchronous setState in the effect):
 *
 * - The fetcher runs in an effect keyed by `key`; results are tagged with the
 *   key they belong to.
 * - While the stored key differs from the current key, `isLoading` is true
 *   (derived during render) — no setState call is needed to enter loading.
 * - Stale responses for superseded keys are dropped via AbortController.
 * - `reload()` bumps an internal nonce included in the effective key.
 *
 * Include every input the fetcher depends on (query params, dataVersion…)
 * in `key`, or pass the values through the fetcher closure — the closure is
 * refreshed every render before the fetch effect runs (declaration order).
 */
export interface AsyncDataState<T> {
  data: T | null;
  error: string | null;
  isLoading: boolean;
  reload: () => void;
}

export function useAsyncData<T>(
  key: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
): AsyncDataState<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({
    key: '__initial__',
    data: null,
    error: null,
  });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const effectiveKey = `${key}#${nonce}`;

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    fetcherRef
      .current(controller.signal)
      .then((data) => {
        if (!cancelled) setState({ key: effectiveKey, data, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setState({
          key: effectiveKey,
          data: null,
          error: err instanceof Error ? err.message : 'Request failed. Please retry.',
        });
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [effectiveKey]);

  const isCurrent = state.key === effectiveKey;
  return {
    data: isCurrent ? state.data : null,
    error: isCurrent ? state.error : null,
    isLoading: !isCurrent,
    reload: () => setNonce((n) => n + 1),
  };
}
