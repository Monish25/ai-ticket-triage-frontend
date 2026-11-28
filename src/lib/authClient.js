import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

// Neon Auth: the only way to sign in. The URL is the backend's
// NEON_AUTH_BASE_URL (it ends in /neondb/auth).
export const NEON_AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL || "";

export const authClient = NEON_AUTH_URL
  ? createAuthClient(NEON_AUTH_URL, { adapter: BetterAuthReactAdapter() })
  : null;

// The JWT our backend checks. Neon puts it in the session as `session.token` and the library
// caches the session until the JWT is about to expire, then fetches a fresh one, so this is
// cheap to call before every request. Null when nobody is signed in.
export async function getAccessToken() {
  if (!authClient) return null;
  try {
    const { data } = await authClient.getSession();
    return data?.session?.token ?? null;
  } catch {
    return null;
  }
}
