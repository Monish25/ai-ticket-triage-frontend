import { Circle, CircleCheck, Loader2, TriangleAlert } from "lucide-react";
import { cx } from "../../lib/cx";
import { SCAN_STEPS, currentStep, triageProgress } from "./scanSteps";

const PILL = "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 text-meta font-semibold leading-[1.125rem]";

const STATUS = {
  running: { label: "Running", cls: "border-primary/35 bg-primary-soft text-primary", icon: Loader2, spin: true },
  done: { label: "Finished", cls: "border-success/40 bg-success-soft text-success", icon: CircleCheck },
  failed: { label: "Failed", cls: "border-transparent bg-danger text-card", icon: TriangleAlert },
};

export function ScanStatusBadge({ status }) {
  const s = STATUS[status] || STATUS.running;
  const Icon = s.icon;
  return (
    <span className={cx(PILL, s.cls)}>
      <Icon size={12} strokeWidth={2.5} className={s.spin ? "animate-spin motion-reduce:animate-none" : undefined} aria-hidden="true" />
      {s.label}
    </span>
  );
}

// The four steps of a scan. `row` lays them out side by side with a connecting rule; `column`
// stacks them, for the narrow side panel.
export function ScanSteps({ scan, layout = "row" }) {
  const current = currentStep(scan);
  const running = scan?.status === "running";
  const row = layout === "row";
  return (
    <ol aria-label="Scan steps" className={row ? "grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4" : "space-y-2.5"}>
      {SCAN_STEPS.map((step, i) => {
        const state = i < current ? "done" : i === current && running ? "active" : "todo";
        const Icon = state === "done" ? CircleCheck : state === "active" ? Loader2 : Circle;
        const note = state === "done" ? "Done" : state === "active" ? "In progress" : "Waiting";
        return (
          <li key={step.key} aria-current={state === "active" ? "step" : undefined} className={row ? "min-w-0" : "flex items-center gap-2.5"}>
            <div className={row ? "flex items-center gap-2" : "contents"}>
              <Icon
                size={row ? 18 : 16}
                aria-hidden="true"
                className={cx("shrink-0", state === "done" && "text-success", state === "active" && "animate-spin text-primary motion-reduce:animate-none", state === "todo" && "text-line-strong")}
              />
              {row && i < SCAN_STEPS.length - 1 && (
                <span aria-hidden="true" className={cx("hidden h-px flex-1 sm:block", i < current ? "bg-success/50" : "bg-line-strong")} />
              )}
            </div>
            <div className={row ? "mt-2" : "min-w-0"}>
              <p className={cx(row ? "text-cell font-semibold" : "text-body", state === "todo" ? "text-mute" : "text-ink")}>{step.label}</p>
              {row ? <p className="text-meta text-mute">{note}</p> : <span className="sr-only"> ({note.toLowerCase()})</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// Tickets classified against tickets to classify: the one part of a scan with a real count to
// show, so the only bar.
export function TriageBar({ scan }) {
  const triage = triageProgress(scan);
  if (!triage || triage.total === 0) return null;
  const ratio = triage.done / triage.total;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-cell">
        <span className="text-ink-2">Tickets classified</span>
        <span className="tabular-nums text-ink"><span className="font-semibold">{triage.done}</span> of {triage.total}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Tickets classified"
        aria-valuemin={0}
        aria-valuemax={triage.total}
        aria-valuenow={triage.done}
        className="h-2 overflow-hidden rounded-full bg-primary-soft"
      >
        <div className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out" style={{ transform: `scaleX(${ratio})` }} />
      </div>
    </div>
  );
}

const GROUPS = [
  {
    title: "From HubSpot",
    rows: [["tickets_read", "Tickets read"], ["open_tickets", "Open"], ["history_tickets", "Closed, kept as history"], ["assigned_tickets", "Already handed to someone"]],
  },
  {
    title: "Classification",
    rows: [["triaged", "Classified by the AI"], ["needs_human_triage", "Need a person to classify"], ["not_triaged", "Not triaged, AI unavailable"], ["tokens_used", "Tokens used"]],
  },
  {
    title: "Proposals",
    rows: [["proposals_drafted", "Drafted"], ["proposals_refreshed", "Refreshed"], ["no_qualified_person", "Nobody qualified"]],
  },
];

// What a scan found and did, in three groups. Only counts the backend has written are shown.
export function ScanCounts({ counts = {}, columns = 3 }) {
  const groups = GROUPS.map((g) => ({ ...g, rows: g.rows.filter(([key]) => counts[key] !== undefined) })).filter((g) => g.rows.length > 0);
  if (groups.length === 0) return null;
  return (
    <div className={cx("grid gap-x-8 gap-y-5", columns === 3 ? "md:grid-cols-3" : "")}>
      {groups.map((g) => (
        <div key={g.title} className="min-w-0">
          <h3 className="text-meta font-semibold text-ink-2">{g.title}</h3>
          <dl className="mt-1.5 divide-y divide-line border-y border-line">
            {g.rows.map(([key, label]) => (
              <div key={key} className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="text-cell text-ink-2">{label}</dt>
                <dd className="text-cell font-semibold tabular-nums text-ink">{Number(counts[key]).toLocaleString("en-IN")}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
