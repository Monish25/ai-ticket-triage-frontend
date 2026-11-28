import api from "./api";
import { authClient } from "../lib/authClient";

// Sign-in goes to Neon Auth; our backend only checks the token it issues.
export const WRONG_DETAILS = "E-mail or password is wrong.";
export const TOO_MANY_ATTEMPTS = "Too many attempts. Wait a minute and try again.";

export class SignInError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "SignInError";
    this.status = status;
  }
}

// Neon answers a failed sign-in either as `{ error }` or by throwing; both carry `status`.
function toSignInError(error) {
  const status = error?.status ?? error?.error?.status;
  if (status === 429) return new SignInError(TOO_MANY_ATTEMPTS, status);
  if (status >= 400 && status < 500) return new SignInError(WRONG_DETAILS, status);
  if (!status) return new SignInError("Cannot reach the sign-in service. Check your connection and try again.");
  return new SignInError("The sign-in service had a problem. Please try again in a moment.", status);
}

export const authService = {
  configured: Boolean(authClient),

  signIn: async (email, password) => {
    if (!authClient) {
      throw new SignInError("Sign-in is not set up for this site yet. Ask the team to set VITE_NEON_AUTH_URL.");
    }
    let result;
    try {
      result = await authClient.signIn.email({ email, password });
    } catch (error) {
      throw toSignInError(error);
    }
    if (result?.error) throw toSignInError(result.error);
  },

  signOut: async () => {
    if (!authClient) return;
    try {
      await authClient.signOut();
    } catch {
      // Already signed out, or Neon cannot be reached: the app forgets the user either way.
    }
  },

  getCurrentUser: async () => (await api.get("/me")).data,
};
