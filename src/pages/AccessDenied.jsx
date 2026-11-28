import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { homePathFor } from "../lib/labels";
import { Button } from "../components/ui/controls";

const LINK = "stock stock--primary inline-flex h-9 items-center rounded-ctl px-4 text-body font-semibold";

// Shown inside the app shell when a route is not in the user's screens.
export default function AccessDenied() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const home = homePathFor(user);
  const hasHome = home !== "/access-denied";

  return (
    <section className="mx-auto mt-10 max-w-md rounded-panel border border-line bg-panel p-6">
      <h1 className="text-title font-semibold text-ink">You do not have access to this page</h1>
      <p className="mt-2 text-body text-ink-2">
        Your role{user?.role_label ? ` (${user.role_label})` : ""} does not include this screen. The menu above lists the screens you can open.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {hasHome ? (
          <Link to={home} className={LINK}>Go to your workspace</Link>
        ) : (
          <Button variant="primary" onClick={() => { signOut(); navigate("/sign-in", { replace: true }); }}>Sign out</Button>
        )}
      </div>
      {!hasHome && <p className="mt-3 text-cell text-mute">No screens have been granted to this account. Ask an Administrator to check your role.</p>}
    </section>
  );
}
