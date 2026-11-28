// How a scan moves, read from GET /scans/{id}. The backend's stages are queued, sync, estimate,
// draft, then done or failed; classification happens inside "sync", once `counts.to_triage` is set.
// The preview's sample backend also says "triage".

export const SCAN_STEPS = [
  { key: "read", label: "Read HubSpot", active: "Reading HubSpot" },
  { key: "classify", label: "Classify tickets", active: "Classifying tickets" },
  { key: "estimate", label: "Estimate resolution", active: "Estimating resolution times" },
  { key: "draft", label: "Draft proposals", active: "Drafting proposals" },
];

// Index of the step under way: 0 to 3 while running, 4 once done.
export function currentStep(scan) {
  if (!scan) return 0;
  if (scan.status === "done") return SCAN_STEPS.length;
  switch (scan.stage) {
    case "triage": return 1;
    case "sync": return scan.counts?.to_triage === undefined ? 0 : 1;
    case "estimate": return 2;
    case "draft": return 3;
    default: return 0;
  }
}

// Tickets classified so far against those to classify, or null when that is not known yet.
export function triageProgress(scan) {
  const total = scan?.counts?.to_triage;
  if (total === undefined || total === null) return null;
  const done = scan.status === "running" ? scan.counts.triaged_so_far ?? 0 : total;
  return { done: Math.min(done, total), total };
}

// One short line for a running scan: "Classifying 12 of 50", "Reading HubSpot".
export function runningLine(scan) {
  if (!scan || scan.status !== "running") return "";
  if (scan.stage === "queued") return "Starting";
  const step = currentStep(scan);
  const triage = triageProgress(scan);
  if (step === 1 && triage && triage.total > 0) return `Classifying ${triage.done} of ${triage.total}`;
  return SCAN_STEPS[Math.min(step, SCAN_STEPS.length - 1)].active;
}

// "suresh.menon@example.com" -> "suresh.menon"; null means the system started it.
export function starterName(scan) {
  return scan?.started_by_email ? scan.started_by_email.split("@")[0] : "System";
}
