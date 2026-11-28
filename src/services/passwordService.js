import { authClient } from "../lib/authClient";

// Administrator only: gives a person a Neon Auth sign-in, or resets the
// password of the one they have. Runs on the Administrator's own Neon session; Neon allows it
// only when that sign-in has Neon's admin role (scripts/create_admin.py gives it).
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const NOT_ALLOWED =
  "Neon Auth refused this. Only an Administrator whose sign-in has Neon's admin role can set passwords; ask the team to run scripts/create_admin.py for your account.";

function toPasswordError(error) {
  const status = error?.status ?? error?.error?.status;
  if (status === 401 || status === 403) return new Error(NOT_ALLOWED);
  if (status === 429) return new Error("Too many requests to the sign-in service. Wait a minute and try again.");
  if (status >= 400 && status < 500 && error?.message) return new Error(`Neon Auth refused it: ${error.message}`);
  return new Error("Cannot reach the sign-in service. Try again in a moment.");
}

// Neon answers either `{ data, error }` or by throwing; both end up as one plain sentence.
async function call(request) {
  let result;
  try {
    result = await request();
  } catch (error) {
    throw toPasswordError(error);
  }
  if (result?.error) throw toPasswordError(result.error);
  return result?.data;
}

export const passwordService = {
  // Returns { created: true } when a new sign-in was made, { created: false } when an existing
  // password was replaced. A reset also ends the person's open sessions, because Neon does not
  // do that by itself; an Administrator resetting their own password keeps this session.
  setPassword: async ({ email, role, password, isSelf = false }) => {
    if (!authClient) throw new Error("Sign-in is not set up for this site yet (VITE_NEON_AUTH_URL).");
    const wanted = email.trim().toLowerCase();
    const neonRole = role === "administrator" ? "admin" : "user";

    const found = await call(() => authClient.admin.listUsers({
      query: { searchField: "email", searchOperator: "contains", searchValue: wanted, limit: 20 },
    }));
    const existing = (found?.users || []).find((u) => u.email?.toLowerCase() === wanted);

    if (!existing) {
      await call(() => authClient.admin.createUser({ email: wanted, password, name: wanted.split("@")[0], role: neonRole }));
      return { created: true };
    }
    await call(() => authClient.admin.setUserPassword({ userId: existing.id, newPassword: password }));
    if (!isSelf) await call(() => authClient.admin.revokeUserSessions({ userId: existing.id }));
    if (neonRole === "admin" && existing.role !== "admin") {
      await call(() => authClient.admin.setRole({ userId: existing.id, role: "admin" }));
    }
    return { created: false };
  },
};
