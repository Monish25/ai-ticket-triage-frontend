import usePageTitle from "../hooks/usePageTitle";
import DeskMark from "./brand/DeskMark";

// Full-page status for dead ends: not set up, no access, not found. One layout, one voice.
export default function StatusPage({ title, children, actions }) {
  usePageTitle(title);
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-paper px-4">
      <div className="sheet w-full max-w-md p-6">
        <p className="flex items-center gap-2.5 text-section font-semibold text-ink">
          <DeskMark className="h-8 w-8" />
          NIT Calicut Help Desk
        </p>
        <h1 className="mt-4 text-title font-semibold text-ink">{title}</h1>
        <div className="mt-2 text-body text-ink-2">{children}</div>
        {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </main>
  );
}
