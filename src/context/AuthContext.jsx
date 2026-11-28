import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_EXPIRED_EVENT } from "../services/api";
import { authService } from "../services/authService";
import { getAccessToken } from "../lib/authClient";

const AuthContext = createContext(null);

// The Neon Auth session says who is signed in; GET /me says what they may do.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const signOut = useCallback(async () => {
    setUser(null);
    setSessionExpired(false);
    await authService.signOut();
  }, []);

  const refreshUser = useCallback(async () => {
    const profile = await authService.getCurrentUser();
    setUser(profile);
    return profile;
  }, []);

  // Signs in with Neon Auth, then asks GET /me who this is. If our backend refuses the person
  // (no account here, or inactive), the Neon session is ended again so nothing is left half signed in.
  const signInWithPassword = useCallback(async (email, password) => {
    await authService.signIn(email, password);
    setSessionExpired(false);
    try {
      return await refreshUser();
    } catch (error) {
      await authService.signOut();
      throw error;
    }
  }, [refreshUser]);

  // Restore the session once, on first load: Neon keeps it across reloads.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!(await getAccessToken())) return;
        const profile = await authService.getCurrentUser();
        if (active) setUser(profile);
      } catch {
        if (active) await authService.signOut();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  // A 401 during use (the backend no longer accepts the session) signs out and explains why.
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setSessionExpired(true);
      authService.signOut();
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  const value = useMemo(() => ({
    user, loading, sessionExpired, signInWithPassword, signOut, refreshUser,
  }), [user, loading, sessionExpired, signInWithPassword, signOut, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
