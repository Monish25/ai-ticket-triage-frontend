import { useCallback, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { ToastContext } from "./toastContext";

const TONES = {
  success: { icon: CircleCheck, cls: "border-success/40 text-success" },
  error: { icon: CircleAlert, cls: "border-danger/40 text-danger" },
  info: { icon: Info, cls: "border-primary/40 text-primary" },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const remove = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  // A toast first plays its exit (index.css .toast-out, 160ms), then leaves the list.
  const dismiss = useCallback((id) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => remove(id), 170);
  }, [remove]);

  const push = useCallback((tone, message) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-3), { id, tone, message }]);
    // Errors stay longer: people need time to read a backend sentence.
    setTimeout(() => dismiss(id), tone === "error" ? 9000 : 5000);
  }, [dismiss]);

  const api = useMemo(() => ({
    success: (m) => push("success", m),
    error: (m) => push("error", m),
    info: (m) => push("info", m),
  }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-4 right-4 z-[60] ml-auto flex max-w-sm flex-col gap-2">
        {toasts.map((t) => {
          const { icon: Icon, cls } = TONES[t.tone];
          return (
            <div
              key={t.id}
              role={t.tone === "error" ? "alert" : "status"}
              className={`${t.leaving ? "toast-out" : "toast-in"} pointer-events-auto flex items-start gap-2.5 rounded-ctl border bg-panel p-3 text-body shadow-pop ${cls}`}
            >
              <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p className="flex-1 text-ink">{t.message}</p>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="rounded p-0.5 text-mute hover:text-ink">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
