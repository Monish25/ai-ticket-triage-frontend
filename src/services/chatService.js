import api, { AUTH_EXPIRED_EVENT, getApiErrorMessage, getFieldErrors } from "./api";
import { getAccessToken } from "../lib/authClient";
import { readEventStream } from "../lib/sse";

// ChatRequest.message: 1 to 2,000 characters.
export const MESSAGE_MAX = 2000;

// The backend counts characters as Python does, by code point, so an emoji counts once, not twice.
export function messageLength(text) {
  return [...text].length;
}

export function tooLongMessage(length) {
  return `Keep the question to ${MESSAGE_MAX.toLocaleString("en-IN")} characters or fewer. This one has ${length.toLocaleString("en-IN")}.`;
}

// The sentence to show when the question cannot be sent as it is, or null when it can.
export function checkMessage(text) {
  const length = messageLength(text.trim());
  if (length === 0) return "Type a question first.";
  if (length > MESSAGE_MAX) return tooLongMessage(length);
  return null;
}

// The backend refused the question before the answer started (401, 403, 422, 503), or the server
// could not be reached. Nothing reached the model, so the same question can simply be sent again.
export class ChatRequestError extends Error {
  constructor(message, { status = null, fieldErrors = {} } = {}) {
    super(message);
    this.name = "ChatRequestError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

// POST /chat/stream. Calls onOpen() once the backend has accepted the question, then
// onEvent(event, data) for each event (thread, thinking, tool_call, search, search_refused,
// token, done, error) as it arrives. Rejects with ChatRequestError when the question is refused,
// with an AbortError when `signal` fires, and with a TypeError if the connection drops part way.
export async function streamChat({ message, threadId, signal, onOpen, onEvent }) {
  const token = await getAccessToken();
  const headers = { "Content-Type": "application/json", Accept: "text/event-stream" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const body = JSON.stringify(threadId ? { message, thread_id: threadId } : { message });

  let response;
  try {
    // fetch, not axios: the answer has to be read as it streams in.
    response = await fetch(`${api.defaults.baseURL}/chat/stream`, { method: "POST", headers, body, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ChatRequestError(getApiErrorMessage(error));
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    // Same rule as the axios interceptor: a refused token means the session is over.
    if (response.status === 401 && token) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    // Shaped like an axios error, so the wording rules in api.js apply here too.
    const refused = { response: { status: response.status, data } };
    throw new ChatRequestError(getApiErrorMessage(refused), {
      status: response.status,
      fieldErrors: getFieldErrors(refused),
    });
  }

  onOpen?.();
  await readEventStream(response.body, ({ event, data }) => {
    let payload;
    try {
      payload = JSON.parse(data);
    } catch {
      return; // Every event's data is JSON; anything else is not ours to show.
    }
    if (payload && typeof payload === "object") onEvent(event, payload);
  });
}
