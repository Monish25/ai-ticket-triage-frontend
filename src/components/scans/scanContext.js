import { createContext, useContext, useEffect, useRef } from "react";

// The latest scan, held by the app shell (ScanProvider) so a running scan is followed on every
// screen, polled once, and announced once when it ends.
export const ScanContext = createContext(null);

export function useScans() {
  const scans = useContext(ScanContext);
  if (!scans) throw new Error("useScans must be used inside ScanProvider");
  return scans;
}

// Calls `callback(scan)` each time a scan this tab was following ends (done or failed).
export function useScanFinished(callback) {
  const { subscribe } = useScans();
  const ref = useRef(callback);
  useEffect(() => {
    ref.current = callback;
  });
  useEffect(() => subscribe((scan) => ref.current?.(scan)), [subscribe]);
}
