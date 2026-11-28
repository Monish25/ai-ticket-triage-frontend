import { cloneElement, useId } from "react";
import { CircleAlert, Info, Loader2, RotateCw, TriangleAlert } from "lucide-react";
import { cx } from "../../lib/cx";

// Buttons (index.css .stock): a quiet card with a thin edge below. Hover warms the fill, a
// press drops it a pixel. No bounce.
const BASE = "stock inline-flex items-center justify-center gap-1.5 rounded-ctl font-semibold whitespace-nowrap";
const VARIANTS = {
  primary: "stock--primary",
  secondary: "",
  danger: "stock--danger",
  ghost: "stock--flat text-ink-2 hover:text-ink",
  ink: "stock--ink",
  approve: "stock--approve",
  // Something the AI does: the dashed blue mark the whole app uses for AI drafts.
  ai: "stock--ai",
  // Kept names for the review queue's bulk bar, which sits on an ink sheet.
  chrome: "stock--flat text-chrome-mute hover:text-ink",
  chromeAi: "stock--ai",
  chromePrimary: "stock--primary",
  chromeOutline: "stock--flat text-chrome-ink ring-1 ring-chrome-line hover:text-ink",
};
const SIZES = { sm: "h-8 px-3 text-cell", md: "h-9 px-4 text-body", lg: "h-11 px-5 text-body" };

export function Button({ variant = "secondary", size = "md", loading = false, icon: Icon, className, children, disabled, type = "button", ...props }) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={cx(BASE, VARIANTS[variant], SIZES[size], className)} {...props}>
      {loading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : Icon ? <Icon size={15} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

// `tone` gives a row's decision buttons their own weight: approve is a mint card, reject a plain one that warms on hover.
const ICON_TONES = {
  neutral: "stock--flat text-ink-2 hover:text-ink",
  approve: "stock--approve",
  reject: "stock--reject text-ink-2",
};

export function IconButton({ label, icon: Icon, tone = "neutral", className, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx("stock inline-flex h-8 w-8 items-center justify-center rounded-ctl", ICON_TONES[tone], className)} {...props}>
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}

const CONTROL =
  "rounded-ctl border border-muted bg-panel text-body text-ink transition-[border-color,background-color] duration-150 placeholder:text-mute hover:border-ink-2 disabled:cursor-not-allowed disabled:border-line-strong disabled:bg-rail disabled:text-mute aria-invalid:border-danger";

// Controls fill their container unless the caller sets a width class.
const fill = (className) => (/(^|\s)w-/.test(className || "") ? "" : "w-full");

export function TextInput({ className, ...props }) {
  return <input className={cx(CONTROL, fill(className), "h-9 px-3", className)} {...props} />;
}
export function Select({ className, children, ...props }) {
  return <select className={cx(CONTROL, fill(className), "h-9 px-2.5", className)} {...props}>{children}</select>;
}
export function Textarea({ className, ...props }) {
  return <textarea className={cx(CONTROL, fill(className), "min-h-20 px-3 py-2", className)} {...props} />;
}

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={cx("inline-flex items-center gap-2 text-body text-ink", className)}>
      <input type="checkbox" className="h-4 w-4" {...props} />
      {label}
    </label>
  );
}

// Wires a label, hint and error message to its single child control.
export function Field({ label, hint, error, required, children, className }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const described = [error ? errorId : hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-cell font-semibold text-ink-2">
        {label}
        {required && <span aria-hidden="true" className="text-danger"> *</span>}
      </label>
      {cloneElement(children, { id, "aria-invalid": error ? true : undefined, "aria-describedby": described, "aria-required": required || undefined })}
      {error ? <p id={errorId} className="text-meta text-danger">{error}</p> : hint ? <p id={hintId} className="text-meta text-mute">{hint}</p> : null}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cx("skeleton", className)} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 8, cols = 6 }) {
  return (
    <div className="space-y-2 p-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cx("h-6", c === 0 ? "w-2/5" : "flex-1")} />)}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-2 px-4 py-14 text-center">
      {/* A soft yellow disc behind the icon. */}
      {Icon && (
        <span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-medium-soft text-ink" aria-hidden="true">
          <Icon size={26} />
        </span>
      )}
      <h2 className="text-section font-semibold text-ink">{title}</h2>
      {children && <p className="text-body text-ink-2">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry, title = "Could not load this page" }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-ctl border border-danger/40 bg-danger-soft p-3 text-body text-ink">
      <CircleAlert size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
      <div className="flex-1">
        <p className="font-semibold text-danger">{title}</p>
        <p className="text-ink-2">{message}</p>
      </div>
      {onRetry && <Button size="sm" icon={RotateCw} onClick={onRetry}>Try again</Button>}
    </div>
  );
}

const NOTICE_TONES = {
  info: "border-primary/30 bg-primary-soft",
  warn: "border-warning/40 bg-warning-soft",
  danger: "border-danger/40 bg-danger-soft",
  ai: "border-dashed border-ai bg-ai-soft",
};
const NOTICE_ICON = { info: Info, warn: TriangleAlert, danger: CircleAlert, ai: Info };

export function Notice({ tone = "info", title, children, className }) {
  const Icon = NOTICE_ICON[tone];
  return (
    <div className={cx("flex items-start gap-2.5 rounded-ctl border p-3 text-body text-ink", NOTICE_TONES[tone], className)}>
      <Icon size={16} className="mt-1 shrink-0 text-ink-2" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-ink-2">{children}</div>
      </div>
    </div>
  );
}
