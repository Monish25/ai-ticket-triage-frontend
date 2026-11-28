import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { homePathFor } from "../../lib/labels";
import StatusPage from "../../components/StatusPage";

const LINK = "stock stock--primary inline-flex h-9 items-center rounded-ctl px-4 text-body font-semibold";

export default function NotFound() {
  const { user } = useAuth();
  return (
    <StatusPage
      title="Page not found"
      actions={<Link to={user ? homePathFor(user) : "/sign-in"} className={LINK}>{user ? "Go to your workspace" : "Go to sign-in"}</Link>}
    >
      There is nothing at this address. Check the link, or return to the help desk.
    </StatusPage>
  );
}
