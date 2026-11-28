import axios from "axios";
import { getAccessToken } from "../lib/authClient";

export const AUTH_EXPIRED_EVENT = "auth:expired";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

// Every call carries the Neon Auth JWT; the library renews it when it is about to expire.
api.interceptors.request.use(async (config) => {
  const token = await getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 on a call that carried a token means the session is no longer accepted: the app signs
// out and sends the user back to sign-in.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      if (import.meta.env.DEV) logRefusedToken(error);
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  },
);

// Development builds only: what kind of token the backend refused (never the token itself).
function logRefusedToken(error) {
  const sent = String(error.config.headers.Authorization).replace(/^Bearer /, "");
  let expiresAt = null;
  try {
    const payload = JSON.parse(atob(sent.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    expiresAt = new Date(payload.exp * 1000).toISOString();
  } catch {
    // Not a JWT: the parts count below already says so.
  }
  console.warn("[auth] backend refused the token", {
    parts: sent.split(".").length,
    length: sent.length,
    expiresAt,
    now: new Date().toISOString(),
    detail: error.response?.data?.detail,
  });
}

// One plain sentence for the user. The backend writes `detail` to be shown as it is.
export function getApiErrorMessage(error) {
  if (!error?.response) {
    if (error?.code === "ECONNABORTED") return "The server took too long to answer. Try again in a moment.";
    return "Cannot reach the server. Check that the backend is running and try again.";
  }
  const { status, data } = error.response;
  if (status === 422 && Array.isArray(data?.detail)) {
    return data.detail.map((item) => item.msg).join(" ");
  }
  return typeof data?.detail === "string" ? data.detail : `Request failed (${status}).`;
}

// 422 lists each failed field; the last item of `loc` is the field name.
export function getFieldErrors(error) {
  const detail = error?.response?.data?.detail;
  if (error?.response?.status !== 422 || !Array.isArray(detail)) return {};
  const out = {};
  for (const item of detail) {
    const field = item.loc?.[item.loc.length - 1];
    if (typeof field === "string" && !out[field]) out[field] = item.msg;
  }
  return out;
}

export function isAccountNotSetUp(error) {
  return error.response?.status === 403 &&
    String(error.response?.data?.detail || "").toLowerCase().includes("not been set up");
}

export default api;
