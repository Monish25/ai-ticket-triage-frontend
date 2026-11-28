import { lazy } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { homePathFor } from "./lib/labels";
import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./components/AppShell";
import SignIn from "./pages/auth/SignIn";
import NotSetUp from "./pages/auth/NotSetUp";
import AccessDenied from "./pages/AccessDenied";
import NotFound from "./pages/NotFound/NotFound";

const Dashboard = lazy(() => import("./pages/home/Dashboard"));
const Assistant = lazy(() => import("./pages/assistant/Assistant"));
const ReviewQueue = lazy(() => import("./pages/queue/ReviewQueue"));
const MyTickets = lazy(() => import("./pages/queue/MyTickets"));
const TicketDetail = lazy(() => import("./pages/tickets/TicketDetail"));
const TeamBoard = lazy(() => import("./pages/team/TeamBoard"));
const UserAccounts = lazy(() => import("./pages/users/UserAccounts"));
const AuditLog = lazy(() => import("./pages/audit/AuditLog"));
const Scans = lazy(() => import("./pages/scans/Scans"));

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div role="status" aria-label="Loading" className="min-h-dvh bg-paper" />;
  if (!user) return <Navigate to="/sign-in" replace />;
  return <Navigate to={homePathFor(user)} replace />;
}

// Support Agents get their own layout at /queue; everyone else gets the review queue.
function QueueRoute() {
  const { user } = useAuth();
  return user.role === "support_agent" ? <MyTickets /> : <ReviewQueue />;
}

// Keyed by ticket ID so moving between tickets always starts from a clean state.
function TicketRoute() {
  const { hubspotId } = useParams();
  return <TicketDetail key={hubspotId} />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/sign-in" element={<SignIn />} />
      <Route path="/not-set-up" element={<NotSetUp />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route element={<ProtectedRoute screen="dashboard" />}>
            <Route path="/home" element={<Dashboard />} />
          </Route>
          <Route element={<ProtectedRoute screen="review_queue" />}>
            <Route path="/queue" element={<QueueRoute />} />
          </Route>
          <Route element={<ProtectedRoute screen="ticket_detail" />}>
            <Route path="/tickets/:hubspotId" element={<TicketRoute />} />
          </Route>
          <Route element={<ProtectedRoute screen="team_board" />}>
            <Route path="/team" element={<TeamBoard />} />
          </Route>
          <Route element={<ProtectedRoute screen="user_accounts" />}>
            <Route path="/users" element={<UserAccounts />} />
          </Route>
          {/* The backend's "scan" screen (Team Lead and Administrator): live progress and past scans. */}
          <Route element={<ProtectedRoute screen="scan" />}>
            <Route path="/scans" element={<Scans />} />
          </Route>
          <Route element={<ProtectedRoute screen="audit_log" />}>
            <Route path="/audit" element={<AuditLog />} />
          </Route>
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/access-denied" element={<AccessDenied />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
