import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Skeleton } from "./ui/controls";

function LoadingScreen() {
  return (
    <main className="min-h-dvh bg-paper p-6" role="status" aria-label="Checking your session">
      <Skeleton className="mb-4 h-8 w-64" />
      <Skeleton className="h-64 w-full" />
    </main>
  );
}

// `screen` is a key from GET /me `screens`; the backend still checks every request.
export default function ProtectedRoute({ screen }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location }} />;
  if (screen && !user.screens?.includes(screen)) return <Navigate to="/access-denied" replace />;
  return <Outlet />;
}
