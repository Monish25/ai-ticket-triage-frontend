import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button, IconButton } from "./controls";
import { cx } from "../../lib/cx";

const SIZES = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
const DRAWER_SIZES = { md: "max-w-md", lg: "max-w-xl" };

// Native <dialog>: focus is trapped and Escape works for free. `dismissible={false}` blocks both while work is running.
// `bodyRef` reaches the scrolling body, for panels that keep the newest content in view.
function DialogShell({ onClose, title, description, children, footer, size, dismissible, drawer, bodyRef }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    // showModal() focuses the first button (the close X); a field marked data-autofocus, such
    // as the one box a dialog is for, takes the focus instead.
    el?.querySelector("[data-autofocus]")?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => { e.preventDefault(); if (dismissible) onClose(); }}
      onClick={(e) => { if (dismissible && e.target === ref.current) onClose(); }}
      className={cx(
        "bg-panel p-0 shadow-pop",
        drawer
          ? cx("drawer-enter m-0 ml-auto h-dvh max-h-dvh w-full rounded-none border-l border-line", DRAWER_SIZES[size])
          : cx("dialog-enter m-auto w-[calc(100%-2rem)] rounded-panel border border-line", SIZES[size]),
      )}
    >
      <div className={cx("flex flex-col", drawer ? "h-full" : "max-h-[calc(100dvh-4rem)]")}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <h2 id="dialog-title" className="text-section font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-cell text-mute">{description}</p>}
          </div>
          {dismissible && <IconButton label="Close" icon={X} onClick={onClose} />}
        </div>
        <div ref={bodyRef} className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-paper px-5 py-3">{footer}</div>}
      </div>
    </dialog>
  );
}

export function Dialog({ open, ...props }) {
  if (!open) return null;
  return <DialogShell size="md" dismissible {...props} />;
}

export function SidePanel({ open, ...props }) {
  if (!open) return null;
  return <DialogShell size="md" drawer dismissible {...props} />;
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", tone = "primary", busy = false, onConfirm, onCancel, children }) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      {message && <p className="text-body text-ink-2">{message}</p>}
      {children}
    </Dialog>
  );
}
