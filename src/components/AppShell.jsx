import { Suspense, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Loader2, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";
import { Button, Skeleton } from "./ui/controls";
import { cx } from "../lib/cx";
import { hasScreen } from "../lib/labels";
import ChatProvider from "./chat/ChatProvider";
import ScanProvider from "./scans/ScanProvider";
import { useScans } from "./scans/scanContext";
import { runningLine } from "./scans/scanSteps";
import DeskMark from "./brand/DeskMark";
import ErrorBoundary from "./ErrorBoundary";

// The browser tab's name for each in-app screen.
function titleFor(pathname, isAgent) {
  if (pathname.startsWith("/home")) return "Home";
  if (pathname.startsWith("/queue")) return isAgent ? "My tickets" : "Review queue";
  if (pathname.startsWith("/tickets/")) return `Ticket ${decodeURIComponent(pathname.split("/")[2] || "")}`;
  if (pathname.startsWith("/team")) return "Team board";
  if (pathname.startsWith("/users")) return "User accounts";
  if (pathname.startsWith("/audit")) return "Audit log";
  if (pathname.startsWith("/scans")) return "Scans";
  if (pathname.startsWith("/access-denied")) return "Access denied";
  if (pathname.startsWith("/assistant")) return "Assistant";
  return null;
}

// Menu entries come from the screens GET /me grants. Nothing is shown that the backend did not allow.
const NAV = [
  { screen: "dashboard", to: "/home", label: "Home" },
  { screen: "review_queue", to: "/queue", label: "Review queue" },
  { screen: "team_board", to: "/team", label: "Team board" },
  { screen: "scan", to: "/scans", label: "Scans" },
  { screen: "audit_log", to: "/audit", label: "Audit log" },
  { screen: "user_accounts", to: "/users", label: "User accounts" },
  // Every role may use the chat assistant. GET /me has no "chat" screen key
  // yet (backend app/security.py SCREENS); if one is added, gate this like the others.
  { screen: "assistant", to: "/assistant", label: "Assistant", always: true },
];

function PageFallback() {
  return (
    <div role="status" aria-label="Loading page" className="space-y-3">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

// Two letters from the email's name part: "suresh.menon@..." -> "SM".
function initials(email = "") {
  const parts = email.split("@")[0].split(/[._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase();
}

// The chosen tab sits on a soft yellow pill drawn as its own element, so the pill (not the
// label) slides to the next tab on navigation (index.css .nav-pill). The others stay plain.
const pill = ({ isActive }) =>
  cx(
    "relative isolate flex h-9 items-center rounded-full px-3.5 text-body font-semibold whitespace-nowrap transition-[background-color,color] duration-150",
    isActive ? "text-ink" : "text-ink-2 hover:bg-paper-2 hover:text-ink",
  );

// While a scan runs, a small live pill in the top bar on every screen. It links to the Scans
// screen for those who have it, and to the queue for everyone else.
function ScanIndicator({ user }) {
  const { scan, running } = useScans();
  if (!running) return null;
  return (
    <Link
      to={hasScreen(user, "scan") ? "/scans" : "/queue"}
      className="fade-in inline-flex h-9 items-center gap-2 rounded-full bg-primary-soft px-3.5 text-cell font-semibold text-primary ring-1 ring-inset ring-primary/30 transition-colors hover:bg-[color-mix(in_oklab,var(--color-primary-soft)_75%,var(--color-primary))]"
    >
      <Loader2 size={14} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span>Scan running</span>
      <span className="hidden font-medium tabular-nums text-ink-2 md:inline">{runningLine(scan)}</span>
    </Link>
  );
}

export default function AppShell() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const isAgent = user?.role === "support_agent";
  const menu = NAV.filter((item) => item.always || user?.screens?.includes(item.screen));
  const identity = user?.department_label ? `${user.role_label}, ${user.department_label}` : user?.role_label;
  const { pathname, search } = useLocation();
  // The assistant popped out into its own window (?window=1) drops the top bar.
  const popout = pathname.startsWith("/assistant") && new URLSearchParams(search).has("window");
  // The assistant fills exactly the window under the top bar, however tall the bar wraps, and
  // only its conversation scrolls. Every other screen grows and scrolls as a normal page.
  const fill = pathname.startsWith("/assistant");
  const pageTitle = titleFor(pathname, isAgent);
  usePageTitle(pageTitle);

  // After moving to another screen (not on the first load), focus goes to the page itself, so
  // keyboard and screen-reader users start at the new content; the live region below names it.
  const mainRef = useRef(null);
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = null;
    mainRef.current?.focus();
  }, [pathname]);

  const handleSignOut = () => {
    signOut();
    navigate("/sign-in", { replace: true });
  };

  // A plain click on a tab runs inside a View Transition, so the yellow pill slides across
  // (index.css .nav-pill). Modified clicks and browsers without the API navigate as usual.
  const slideTo = (event, to) => {
    if (!document.startViewTransition || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    document.startViewTransition(() => flushSync(() => navigate(to)));
  };

  return (
    <ChatProvider>
    <ScanProvider>
    <div className={cx("flex flex-col", fill ? "h-dvh" : "min-h-dvh")}>
      <a href="#main" className="stock stock--ink fixed left-3 top-3 z-50 inline-flex h-9 -translate-y-20 items-center rounded-ctl px-3 font-semibold focus:translate-y-0">
        Skip to content
      </a>
      {/* A white bar across the top of the desk. */}
      {!popout && (
      <header className="border-b border-rule bg-card shadow-[0_1px_0_var(--color-fringe),0_8px_20px_-16px_color-mix(in_oklab,var(--color-ink)_40%,transparent)]">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 lg:px-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link to="/" className="group flex items-center gap-2.5 rounded-ctl py-1">
              <DeskMark className="h-9 w-9" />
              <span className="leading-none">
                <span className="block text-section font-semibold tracking-[-0.02em] text-ink">Help Desk</span>
                <span className="mt-0.5 block text-meta text-mute">NIT Calicut</span>
              </span>
            </Link>
            <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
              {menu.map((item) => (
                <NavLink key={item.screen} to={item.to} className={pill} onClick={(event) => slideTo(event, item.to)}>
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span aria-hidden="true" className="nav-pill absolute inset-0 -z-10 rounded-full bg-medium-soft shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-accent-deep)_45%,transparent)]" />
                      )}
                      {item.screen === "review_queue" && isAgent ? "My tickets" : item.label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <ScanIndicator user={user} />
            <div className="flex items-center gap-2.5 border-l border-rule pl-3">
              <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-paper-3 text-cell font-semibold text-ink ring-1 ring-inset ring-rule">
                {initials(user?.email)}
              </span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[15rem] truncate text-cell font-semibold text-ink">{user?.email}</p>
                <p className="text-meta text-mute">{identity}</p>
              </div>
            </div>
            <Button size="sm" variant="ghost" icon={LogOut} onClick={handleSignOut}>Sign out</Button>
          </div>
        </div>
      </header>
      )}
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className={cx(
          "mx-auto w-full max-w-[1480px] flex-1 px-4 focus:outline-none lg:px-6",
          fill ? "flex min-h-0 flex-col pt-5" : "py-6",
        )}
      >
        {/* Screen readers hear the new screen's name when it changes; nothing shows on screen. */}
        <p aria-live="polite" className="sr-only">{pageTitle}</p>
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
    </ScanProvider>
    </ChatProvider>
  );
}
