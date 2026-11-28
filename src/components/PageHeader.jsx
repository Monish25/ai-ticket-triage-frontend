import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-1 text-cell text-mute">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={13} aria-hidden="true" />}
            {item.to ? <Link to={item.to} className="font-medium hover:text-primary hover:underline">{item.label}</Link> : <span aria-current="page" className="tabular-nums">{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// Title row for every screen: one h1, optional context line, actions pinned right.
export default function PageHeader({ title, context, breadcrumbs, actions }) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        <h1 className="text-title font-semibold tracking-[-0.03em] text-ink">{title}</h1>
        {context && <div className="mt-1 text-cell text-ink-2">{context}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
