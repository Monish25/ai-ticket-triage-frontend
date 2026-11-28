import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cx } from "../../lib/cx";

// Scrolls inside its own box so the page never scrolls sideways. Header stays pinned while rows scroll.
// `bare` drops the panel's own frame, for a table that sits inside another panel.
export function TableWrap({ children, className, label, bare = false }) {
  return (
    <div className={cx("relative overflow-auto bg-panel", bare ? "" : "rounded-panel border border-line shadow-panel", className)} role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

export function Table({ children, className, caption }) {
  return (
    <table className={cx("data-table w-full text-left text-cell", className)}>
      {caption && <caption className="sr-only">{caption}</caption>}
      {children}
    </table>
  );
}

// Column heads in the body face, sentence case, over a firmer rule. The head row is sticky (index.css .data-table).
const HEAD = "whitespace-nowrap border-b border-line-strong bg-rail px-2.5 py-2.5 text-cell font-semibold text-ink-2";

// `sort` is "asc" | "desc" | null on the active column; pass `onSort` to make the header a button.
export function Th({ children, sort, onSort, className, ...props }) {
  const ariaSort = sort === "asc" ? "ascending" : sort === "desc" ? "descending" : onSort ? "none" : undefined;
  return (
    <th scope="col" aria-sort={ariaSort} className={cx(HEAD, className)} {...props}>
      {onSort ? (
        <button type="button" onClick={onSort} className={cx("-mx-1 -my-1.5 inline-flex h-8 items-center gap-1 rounded-md px-1 font-semibold hover:bg-paper-3 hover:text-ink", sort && "text-ink")}>
          {children}
          {sort === "asc" ? <ArrowUp size={12} aria-hidden="true" /> : sort === "desc" ? <ArrowDown size={12} aria-hidden="true" /> : <ChevronsUpDown size={12} className="text-mute" aria-hidden="true" />}
        </button>
      ) : children}
    </th>
  );
}

export function Td({ children, className, ...props }) {
  return <td className={cx("border-b border-line px-2.5 py-2.5 align-top text-ink", className)} {...props}>{children}</td>;
}
