import { createContext, useContext } from "react";

export const ToastContext = createContext(null);

// Returns { success, error, info }: each takes a message and shows a short toast.
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
