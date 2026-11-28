// Turns an audit entry's `details` into rows people can read: plain labels,
// the app's own names for categories, departments and roles, and a before and after table for
// edits. Nothing here is shown as JSON; the CSV export keeps the raw data for auditors.
import {
  CATEGORIES,
  FLAGS,
  PROPOSAL_STATUSES,
  SCAN_COUNT_LABELS,
  TARGET_STATUS,
  TRIAGE_STATES,
  domainLabel,
  roleLabel,
  skillLabel,
} from "../../lib/labels";
import { formatDateTime, formatHours, summariseShifts } from "../../lib/format";

const LABELS = {
  version: "Classification version",
  category: "Category",
  skill_domain: "Department",
  department: "Department",
  skill_level: "Skill level needed",
  priority: "Priority",
  priority_reason: "Reason for the priority",
  confidence: "Confidence",
  outcome: "Outcome",
  model: "Model",
  tokens_used: "Tokens used",
  member: "Agent",
  agent_name: "Agent",
  agent_email: "Agent e-mail",
  estimate: "Estimate",
  redressal_hours: "Wait before work starts",
  target_status: "Target",
  warnings: "Warnings",
  refreshed: "Refreshed an earlier proposal",
  note: "Internal note",
  note_added: "Internal note added",
  error: "Error",
  status: "Status",
  counts: "Counts",
  feedback: "Feedback to the AI",
  start_at: "From",
  end_at: "To",
  days: "Weekly shift",
  email: "E-mail",
  name: "Name",
  role: "Role",
  capacity: "Capacity",
  skills: "Skills",
  is_active: "Active",
  stage: "Stage",
  from_stage: "Stage before",
  to_stage: "Stage after",
  resolution: "Resolution",
  reason: "Reason",
  hubspot_restored: "HubSpot tickets restored",
  hubspot_missing: "Seed tickets missing in HubSpot",
  hubspot_restored_ids: "Restored ticket IDs",
  tickets_synced: "Tickets read again",
  classifications_loaded: "Classifications loaded",
  proposals_drafted: "Proposals drafted",
  accounts: "Accounts",
  members: "Roster members",
};

// Internal row IDs: shown once, quietly, under the details instead of as rows of their own.
const REFERENCE_KEYS = { proposal_id: "Proposal", scan_id: "Scan", member_id: "Member", leave_id: "Leave" };

const SCAN_STATUS = { done: "Finished", failed: "Failed", running: "Running", queued: "Queued" };
const OUTCOMES = {
  ok: "Classified",
  needs_human_triage: "Needs human triage",
  not_triaged: "Not classified",
};

const labelFor = (key) => LABELS[key] || key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const yesNo = (v) => (v ? "Yes" : "No");
const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

function skillsText(skills) {
  const rows = Object.entries(skills || {}).filter(([, level]) => Number(level) > 0);
  if (!rows.length) return "No skills";
  return rows.map(([domain, level]) => `${domainLabel(domain)}: ${skillLabel(Number(level))}`).join(", ");
}

// One value as text, using the key to pick the app's own wording.
export function formatValue(key, value) {
  if (empty(value)) return "None";
  switch (key) {
    case "category":
      return CATEGORIES.find((c) => c.key === value)?.label || String(value);
    case "skill_domain":
    case "department":
      return domainLabel(value);
    case "skill_level":
      return `${skillLabel(Number(value))} (${value})`;
    case "role":
      return roleLabel(value);
    case "confidence": {
      const n = Number(value);
      return Number.isFinite(n) ? `${Math.round(n <= 1 ? n * 100 : n)}%` : String(value);
    }
    case "outcome":
      return OUTCOMES[value] || TRIAGE_STATES.find((t) => t.key === value)?.label || String(value);
    case "status":
      return SCAN_STATUS[value] || PROPOSAL_STATUSES.find((s) => s.key === value)?.label || String(value);
    case "target_status":
      return TARGET_STATUS[value] || String(value);
    case "redressal_hours":
      return formatHours(value, "h");
    case "start_at":
    case "end_at":
      return formatDateTime(value);
    case "skills":
      return skillsText(value);
    case "days":
      return summariseShifts(value);
    case "warnings":
      return [].concat(value).map((w) => FLAGS[w] || String(w).replaceAll("_", " ")).join(", ");
    default:
      break;
  }
  if (typeof value === "boolean") return yesNo(value);
  if (typeof value === "number") return value.toLocaleString("en-IN");
  if (Array.isArray(value)) {
    return value.map((v) => (v !== null && typeof v === "object" ? Object.values(v).join(" ") : String(v))).join(", ");
  }
  return String(value);
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Splits the details into what the screen shows: plain rows, nested groups (an estimate, scan
// counts), a before and after table for edits, and the reference IDs.
export function describeDetails(entry) {
  const details = { ...(entry.details || {}) };
  const references = [];
  if (entry.proposal_id != null) references.push(["Proposal", entry.proposal_id]);
  if (entry.scan_id != null) references.push(["Scan", entry.scan_id]);

  let changes = null;
  if (details.before && typeof details.before === "object" && details.after && typeof details.after === "object") {
    const { before, after } = details;
    // The member edit records only the changed fields in "after"; the others record the whole
    // account or proposal on both sides. Either way, list the fields whose value changed.
    const keys = [...new Set([...Object.keys(after), ...Object.keys(before)])].filter(
      (k) => k in after && !same(before[k], after[k]) && !(k in REFERENCE_KEYS),
    );
    changes = keys.map((k) => ({ key: k, label: labelFor(k), before: formatValue(k, before[k]), after: formatValue(k, after[k]) }));
    delete details.before;
    delete details.after;
  }

  const rows = [];
  const groups = [];
  for (const [key, value] of Object.entries(details)) {
    if (key in REFERENCE_KEYS) {
      if (value != null && !references.some(([label]) => label === REFERENCE_KEYS[key])) {
        references.push([REFERENCE_KEYS[key], value]);
      }
      continue;
    }
    if (key === "counts" && value && typeof value === "object") {
      const known = SCAN_COUNT_LABELS.filter(([k]) => k in value).map(([k, label]) => ({ key: k, label, value: formatValue(k, value[k]) }));
      const knownKeys = new Set(SCAN_COUNT_LABELS.map(([k]) => k));
      const other = Object.entries(value)
        .filter(([k]) => !knownKeys.has(k))
        .map(([k, v]) => ({ key: k, label: labelFor(k), value: formatValue(k, v) }));
      groups.push({ key, label: labelFor(key), rows: [...known, ...other] });
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value) && key !== "skills") {
      groups.push({
        key,
        label: labelFor(key),
        rows: Object.entries(value).map(([k, v]) => ({ key: k, label: labelFor(k), value: formatValue(k, v) })),
      });
      continue;
    }
    // A flag that is simply off (an error that did not happen) says nothing worth a row.
    if (key === "error" && empty(value)) continue;
    rows.push({ key, label: labelFor(key), value: formatValue(key, value), long: typeof value === "string" && value.length > 80 });
  }
  return { rows, groups, changes, references };
}
