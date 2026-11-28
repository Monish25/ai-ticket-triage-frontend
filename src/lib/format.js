// Date, time and duration helpers. All backend timestamps are UTC; the team works in Asia/Kolkata.
export const TZ = "Asia/Kolkata";

const dateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: TZ, day: "2-digit", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const dateOnly = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
const timeOnly = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const weekdayShort = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short" });

export function formatDateTime(iso) {
  if (!iso) return "-";
  return `${dateTime.format(new Date(iso))} IST`;
}
export function formatDate(iso) {
  if (!iso) return "-";
  return dateOnly.format(new Date(iso));
}
export function formatTime(iso) {
  if (!iso) return "-";
  return timeOnly.format(new Date(iso));
}

// "Tue 25 Nov, 17:00": a moment people plan around, read at a glance. The year is left out, so
// keep formatDateTime for history.
const when = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
export function formatWhen(iso) {
  if (!iso) return "-";
  const date = new Date(iso);
  return `${when.format(date).replace(",", "")}, ${timeOnly.format(date)}`;
}

// "just now", "4 min ago", "3 h ago", "2 days ago"
export function formatSince(iso, now = Date.now()) {
  if (!iso) return "-";
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

// How long something took: "48 s", "3 min 12 s", "1 h 4 min".
export function formatDuration(fromIso, toIso) {
  if (!fromIso || !toIso) return "-";
  const seconds = Math.max(0, Math.round((new Date(toIso) - new Date(fromIso)) / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// "HH:MM:SS" or "HH:MM" -> "HH:MM"
export function formatClock(value) {
  return value ? String(value).slice(0, 5) : "";
}

// Age of a ticket since creation, as a short human string.
export function formatAge(iso, now = Date.now()) {
  if (!iso) return "-";
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

// Working hours. Never mix with clock hours: callers pass the right unit label.
export function formatHours(value, unit = "working h") {
  if (value === null || value === undefined) return "-";
  const n = Number(value);
  const text = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `${text} ${unit}`;
}

// Current weekday (0 = Monday) and wall-clock minutes in Asia/Kolkata.
export function nowInKolkata(date = new Date()) {
  const wd = weekdayShort.format(date);
  const order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const [h, m] = timeOnly.format(date).split(":").map(Number);
  return { weekday: order.indexOf(wd), minutes: h * 60 + m };
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Compact "Mon-Fri 09:00-18:00" summary of a weekly shift. Groups consecutive days with the same hours.
export function summariseShifts(shifts = []) {
  if (!shifts.length) return "No shifts set";
  const days = [...shifts].sort((a, b) => a.weekday - b.weekday);
  const groups = [];
  for (const d of days) {
    const key = `${formatClock(d.start)}-${formatClock(d.end)}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key && last.to === d.weekday - 1) last.to = d.weekday;
    else groups.push({ key, from: d.weekday, to: d.weekday });
  }
  return groups
    .map((g) => `${g.from === g.to ? WEEKDAYS_SHORT[g.from] : `${WEEKDAYS_SHORT[g.from]}-${WEEKDAYS_SHORT[g.to]}`} ${g.key}`)
    .join(", ");
}

export function currentShiftText(shifts = []) {
  const { weekday } = nowInKolkata();
  const today = shifts.find((s) => s.weekday === weekday);
  return today ? `${formatClock(today.start)}-${formatClock(today.end)} today` : "Day off today";
}

// A datetime-local value ("2026-11-12T09:00") sent without a zone is read in Asia/Kolkata by the backend.
export function toBackendLocal(value) {
  if (!value) return value;
  return value.length === 16 ? `${value}:00` : value;
}

// ISO UTC -> value for <input type="datetime-local"> in Asia/Kolkata.
export function toInputLocal(iso) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
  return parts.replace(" ", "T");
}
