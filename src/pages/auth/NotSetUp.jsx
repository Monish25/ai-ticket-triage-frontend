import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import StatusPage from "../../components/StatusPage";
import { Button } from "../../components/ui/controls";

export default function NotSetUp() {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = () => {
    signOut();
    navigate("/sign-in", { replace: true });
  };

  return (
    <StatusPage
      title="Account not set up"
      actions={<Button variant="primary" icon={LogOut} onClick={handleSignOut}>Sign out</Button>}
    >
      Your account has not been set up by an Administrator. Ask the help desk Administrator to add you, then sign in again.
    </StatusPage>
  );
}
