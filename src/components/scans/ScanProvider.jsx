import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import { getApiErrorMessage } from "../../services/api";
import { scanService } from "../../services/scanService";
import { can } from "../../lib/labels";
import { ScanContext } from "./scanContext";

const POLL_MS = 2000;

function plural(n, word) {
  return `${n} ${n === 1 ? word : `${word}s`}`;
}

// Follows the latest scan for the whole app. Polling runs only while a scan is running, so a
// scan keeps being watched after its panel closes or the person moves to another screen. A scan
// someone else started shows up when the tab is opened again.
export default function ScanProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const enabled = can(user, "view_tickets");
  const [scan, setScan] = useState(null);
  const [loaded, setLoaded] = useState(!enabled);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const watching = useRef(null);
  const listeners = useRef(new Set());

  const subscribe = useCallback((listener) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);

  const finished = useCallback((ended) => {
    if (ended.status === "done") {
      const drafted = ended.counts?.proposals_drafted ?? 0;
      toast.success(`Scan ${ended.id} finished: ${plural(drafted, "proposal")} drafted.`);
    } else {
      toast.error(ended.error || `Scan ${ended.id} failed.`);
    }
    listeners.current.forEach((listener) => listener(ended));
  }, [toast]);

  // State changes only in the promise's callbacks, never while the effect that calls it runs.
  const refresh = useCallback((signal) => scanService.latest(signal)
    .then((latest) => {
      if (signal?.aborted) return;
      if (latest?.status === "running") watching.current = latest.id;
      setScan(latest);
      setError("");
    })
    .catch((err) => { if (!signal?.aborted) setError(getApiErrorMessage(err)); })
    .finally(() => { if (!signal?.aborted) setLoaded(true); }), []);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    refresh(controller.signal);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refresh]);

  const runningId = scan?.status === "running" ? scan.id : null;
  useEffect(() => {
    if (runningId == null) return undefined;
    let stopped = false;
    const tick = async () => {
      try {
        const next = await scanService.get(runningId);
        if (stopped) return;
        setScan(next);
        if (next.status !== "running" && watching.current === runningId) {
          watching.current = null;
          finished(next);
        }
      } catch (err) {
        if (!stopped) setError(getApiErrorMessage(err));
      }
    };
    const timer = setInterval(tick, POLL_MS);
    return () => { stopped = true; clearInterval(timer); };
  }, [runningId, finished]);

  // Starting while one is already running (409) shows that scan's progress instead of failing.
  const start = useCallback(async () => {
    setStarting(true);
    setError("");
    try {
      const created = await scanService.start();
      watching.current = created.id;
      setScan(created);
      return { ok: true };
    } catch (err) {
      if (err.response?.status === 409) {
        try {
          const latest = await scanService.latest();
          if (latest?.status === "running") watching.current = latest.id;
          if (latest) setScan(latest);
        } catch {
          // The 409 message below is still the right thing to show.
        }
        return { ok: true, resumed: true, message: getApiErrorMessage(err) };
      }
      const message = getApiErrorMessage(err);
      setError(message);
      return { ok: false, message };
    } finally {
      setStarting(false);
    }
  }, []);

  const value = useMemo(
    () => ({ scan, loaded, starting, error, start, refresh, subscribe, running: scan?.status === "running" }),
    [scan, loaded, starting, error, start, refresh, subscribe],
  );
  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}
