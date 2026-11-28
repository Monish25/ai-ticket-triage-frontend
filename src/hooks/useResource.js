import { useCallback, useEffect, useRef, useState } from "react";
import { getApiErrorMessage } from "../services/api";

// Loads data through a service call, with loading, error, reload and cancellation on unmount.
// `fetcher(signal)` must return a promise. Pass `enabled: false` to hold the request.
// `loading` is true until the first result. Later refetches keep the old data on screen; pass no `silent`
// to `reload()` to show the loading state again. Callers key a screen by route id to start clean per record.
export default function useResource(fetcher, deps = [], { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const fetcherRef = useRef(fetcher);
  const controllerRef = useRef(null);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // Runs one request; only sets state after the request settles.
  const run = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const result = await fetcherRef.current(controller.signal);
      if (controller.signal.aborted) return null;
      setData(result);
      setError(null);
      return result;
    } catch (err) {
      if (controller.signal.aborted || err?.code === "ERR_CANCELED") return null;
      setError({ message: getApiErrorMessage(err), status: err?.response?.status || null });
      return null;
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  const reload = useCallback(({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    return run();
  }, [run]);

  useEffect(() => {
    if (!enabled) return undefined;
    run();
    return () => controllerRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, run, ...deps]);

  return { data, error, loading, reload, setData };
}
