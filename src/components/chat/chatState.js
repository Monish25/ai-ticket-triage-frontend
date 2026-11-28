// The assistant's turn as the stream builds it. While it streams, `steps` grows in the same shapes
// as the backend's ChatReplyOut.steps (thinking, tool_call, search, search_refused), plus "text"
// steps for the answer as it is written. `done` then replaces them with the backend's own steps
// and answer, so what is left on screen is exactly what POST /chat would have returned.

// The backend's own sentence for a failure it did not describe (app/services/chat.py).
export const SOMETHING_WRONG = "Something went wrong while answering. Please try again.";
export const CUT_OFF = "The answer stopped before it finished. Please ask again.";
export const CONNECTION_LOST = "The connection to the server was lost before the answer finished. Please ask again.";

export function newReply(id) {
  return { id, role: "assistant", status: "connecting", steps: [], answer: null, usage: null, error: null };
}

// Still waiting for the backend: no done, error or stop yet.
export function isOpen(turn) {
  return turn.status === "connecting" || turn.status === "streaming";
}

// A thinking block runs on until the next tool_call or token, and so does the answer text:
// both add to the last step while it is of their kind, and start a new one otherwise.
function appendText(steps, type, text) {
  if (!text) return steps;
  const last = steps[steps.length - 1];
  if (last?.type === type) return [...steps.slice(0, -1), { ...last, text: last.text + text }];
  return [...steps, { type, text }];
}

export function applyStreamEvent(turn, event, data) {
  if (!isOpen(turn)) return turn;
  const next = turn.status === "connecting" ? { ...turn, status: "streaming" } : turn;
  switch (event) {
    case "thinking":
      return { ...next, steps: appendText(next.steps, "thinking", data.text) };
    case "token":
      return { ...next, steps: appendText(next.steps, "text", data.text) };
    case "tool_call":
      return { ...next, steps: [...next.steps, { type: "tool_call", id: data.id, tool: data.tool, args: data.args }] };
    case "search":
    case "search_refused":
      return { ...next, steps: [...next.steps, { ...data, type: event }] };
    case "done":
      return {
        ...next,
        status: "done",
        steps: Array.isArray(data.steps) ? data.steps : [],
        answer: typeof data.answer === "string" ? data.answer : "",
        usage: data.usage ?? null,
      };
    case "error":
      return { ...next, status: "error", error: data.detail || SOMETHING_WRONG };
    default:
      // "thread" carries only the ID (the hook keeps it); an unknown event is ignored.
      return next;
  }
}

// What to draw, in order. A tool call and the search it ran share one line, at the call's place,
// so the line changes from "Searching HubSpot..." to "Searched HubSpot" without moving.
export function timelineOf(steps) {
  const results = new Map();
  for (const step of steps) {
    if ((step.type === "search" || step.type === "search_refused") && step.tool_call_id) {
      results.set(step.tool_call_id, step);
    }
  }
  const callIds = new Set(steps.filter((s) => s.type === "tool_call").map((s) => s.id));
  const items = [];
  steps.forEach((step, index) => {
    if (step.type === "tool_call") {
      items.push({ kind: "call", key: `call-${step.id ?? index}`, call: step, result: results.get(step.id) ?? null });
    } else if (step.type === "search" || step.type === "search_refused") {
      if (!callIds.has(step.tool_call_id)) items.push({ kind: "call", key: `result-${index}`, call: null, result: step });
    } else if (step.type === "thinking") {
      items.push({ kind: "thinking", key: `thinking-${index}`, index, text: step.text || "" });
    } else if (step.type === "text") {
      items.push({ kind: "text", key: `text-${index}`, text: step.text || "" });
    }
  });
  return items;
}

// GPT-6 Luna starts each part of its thinking with a bold heading; the newest one names the block.
export function thinkingTitle(text) {
  const headings = [...String(text).matchAll(/^\s*\*\*(.+?)\*\*\s*$/gm)];
  return headings.length ? headings[headings.length - 1][1].trim() : null;
}

// The look-ups in the help desk's own records (backend app_data.py) carry `source: "app"`; the
// rest are HubSpot searches. Each counts what it found in its own unit.
const UNITS = { search_proposals: ["proposal", "proposals"], team_overview: ["member", "members"] };

export const isAppLookup = (step) => step?.source === "app" || step?.tool in UNITS;

export function ticketCount(total, tool) {
  if (total === null || total === undefined) return null;
  const [one, many] = UNITS[tool] || ["ticket", "tickets"];
  return `${Number(total).toLocaleString("en-IN")} ${total === 1 ? one : many}`;
}

export const TOOL_LABELS = {
  search_tickets: "Search tickets",
  get_ticket: "Read one ticket",
  count_tickets: "Count tickets",
  search_proposals: "Look up proposals",
  team_overview: "Look up the team",
};

// One line for how an answer was reached, from the steps the backend reported:
// "Thought it over, then searched HubSpot twice and checked the help desk records once".
export function activitySummary(steps) {
  const done = steps.filter((s) => s.type === "search");
  const searches = done.filter((s) => !isAppLookup(s)).length;
  const lookups = done.filter(isAppLookup).length;
  const refused = steps.filter((s) => s.type === "search_refused").length;
  const thought = steps.some((s) => s.type === "thinking");
  if (searches === 0 && lookups === 0 && refused === 0) {
    return thought ? "Thought it over, without searching HubSpot" : "Answered without searching HubSpot";
  }
  const times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
  const parts = [];
  if (searches > 0) parts.push(`searched HubSpot ${times(searches)}`);
  if (lookups > 0) parts.push(`checked the help desk records ${times(lookups)}`);
  let line = parts.join(" and ");
  if (thought && line) line = `thought it over, then ${line}`;
  if (refused > 0) line = [line, `${refused === 1 ? "one search was" : `${refused} searches were`} not sent`].filter(Boolean).join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
