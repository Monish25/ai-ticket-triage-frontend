// Value lists and labels for the API's own values. Keys are the API's own.
export const PRIORITIES = ["Urgent", "High", "Medium", "Low"];
export const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };

// The NIT Calicut campus help desk (backend app/triage_config.yaml): two categories per department.
export const CATEGORIES = [
  { key: "power_outage", label: "Power outage" },
  { key: "electrical_fittings", label: "Fittings and appliances" },
  { key: "network_outage", label: "Network outage" },
  { key: "network_access", label: "Network access and login" },
  { key: "plumbing_water", label: "Plumbing and water" },
  { key: "building_repairs", label: "Building and furniture repairs" },
  { key: "certificates_documents", label: "Certificates and documents" },
  { key: "student_records", label: "Student records and ID cards" },
];

// The API calls this "skill_domain" (and "department" on members and Team Leads).
export const DOMAINS = [
  { key: "electrical", label: "Electrical" },
  { key: "internet", label: "Internet" },
  { key: "infrastructure", label: "Infrastructure" },
  { key: "students", label: "Students" },
];
export const domainLabel = (key) => DOMAINS.find((d) => d.key === key)?.label || key || "-";

export const SKILL_LEVELS = [
  { value: 0, label: "No skill" },
  { value: 1, label: "Junior" },
  { value: 2, label: "Intermediate" },
  { value: 3, label: "Senior" },
];
export const skillLabel = (n) => SKILL_LEVELS.find((s) => s.value === n)?.label || "-";

export const TRIAGE_STATES = [
  { key: "proposal", label: "Proposal ready" },
  { key: "needs_human_triage", label: "Needs human triage" },
  { key: "not_triaged", label: "Not triaged" },
  { key: "no_qualified_person", label: "No qualified person" },
];
export const triageLabel = (key) => TRIAGE_STATES.find((t) => t.key === key)?.label || "-";

export const PROPOSAL_STATUSES = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "applied", label: "Applied" },
  { key: "failed", label: "Failed" },
];
export const proposalLabel = (key) => PROPOSAL_STATUSES.find((s) => s.key === key)?.label || key || "-";

export const TARGET_STATUS = {
  on_track: "On track",
  at_risk: "At risk",
  likely_to_miss: "Likely to miss",
};

export const AVAILABILITY = {
  on_shift: "On shift",
  off_shift: "Off shift",
  on_leave: "On leave",
};

export const FLAGS = {
  needs_human_triage: "Needs human triage",
  not_triaged: "Not triaged",
  no_qualified_person: "No qualified person",
  at_risk: "At risk",
  likely_to_miss: "Likely to miss target",
  only_one_qualified: "Only one qualified member",
  over_capacity: "Over capacity",
  apply_failed: "Apply failed",
};

// Flags that put a ticket in the "Needs attention" filter.
export const ATTENTION_FLAGS = [
  "needs_human_triage", "not_triaged", "no_qualified_person", "likely_to_miss", "over_capacity", "apply_failed",
];

export const SCAN_STAGES = {
  queued: "Queued",
  sync: "Reading HubSpot",
  triage: "Classifying tickets",
  estimate: "Estimating resolution",
  draft: "Drafting proposals",
  done: "Done",
  failed: "Failed",
};

export const SCAN_COUNT_LABELS = [
  ["tickets_read", "Tickets read"],
  ["open_tickets", "Open tickets"],
  ["history_tickets", "History tickets"],
  ["assigned_tickets", "Already assigned"],
  ["triaged", "Triaged"],
  ["needs_human_triage", "Needs human triage"],
  ["not_triaged", "Not triaged"],
  ["no_qualified_person", "No qualified person"],
  ["proposals_drafted", "Proposals drafted"],
  ["proposals_refreshed", "Proposals refreshed"],
];

export const ROLES = [
  { key: "team_lead", label: "Team Lead" },
  { key: "support_agent", label: "Support Agent" },
  { key: "administrator", label: "Administrator" },
  { key: "auditor", label: "Auditor" },
];
export const roleLabel = (key) => ROLES.find((r) => r.key === key)?.label || key;

// Audit log: every kind of entry, in the order a ticket meets them.
export const AUDIT_ACTIONS = [
  { key: "scan_started", label: "Scan started" },
  { key: "scan_finished", label: "Scan finished" },
  { key: "ai_classification", label: "AI classification" },
  { key: "proposal_drafted", label: "Proposal drafted" },
  { key: "retriage_requested", label: "Re-triage asked" },
  { key: "classified_by_hand", label: "Classified by hand" },
  { key: "proposal_edited", label: "Proposal edited" },
  { key: "proposal_approved", label: "Proposal approved" },
  { key: "proposal_rejected", label: "Proposal rejected" },
  { key: "hubspot_write", label: "Written to HubSpot" },
  { key: "apply_failed", label: "Apply failed" },
  { key: "user_created", label: "Account added" },
  { key: "user_changed", label: "Account changed" },
  { key: "member_created", label: "Member added" },
  { key: "member_changed", label: "Member changed" },
  { key: "shift_changed", label: "Shift changed" },
  { key: "leave_recorded", label: "Leave recorded" },
  { key: "leave_cancelled", label: "Leave cancelled" },
  { key: "demo_reset", label: "Demo reset" },
  { key: "progress_updated", label: "Progress updated" },
  { key: "close_requested", label: "Close requested" },
  { key: "ticket_closed", label: "Ticket closed" },
  { key: "close_sent_back", label: "Close sent back" },
];
export const auditActionLabel = (key) => AUDIT_ACTIONS.find((a) => a.key === key)?.label || key;
// Entries with no person came from the model (ai) or from plain Python (system).
export const AUDIT_SOURCES = { person: "Person", ai: "AI", system: "System" };

// Permission helpers. `actions` comes from GET /me: { action: "all" | "own" | "department" }.
export const can = (user, action) => Boolean(user?.actions && user.actions[action]);
export const hasScreen = (user, screen) => Boolean(user?.screens?.includes(screen));

// Where a user should land after signing in, from the screens the backend granted. A backend
// without the dashboard screen yet sends everyone to their queue, as before.
export function homePathFor(user) {
  if (hasScreen(user, "dashboard")) return "/home";
  if (hasScreen(user, "review_queue")) return "/queue";
  if (hasScreen(user, "team_board")) return "/team";
  if (hasScreen(user, "user_accounts")) return "/users";
  return "/access-denied";
}
