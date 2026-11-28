import {
  ArrowRight, Building2, Check, CheckCheck, CircleCheck, CircleX, Clock3, GraduationCap, TriangleAlert, Wifi, X, Zap,
} from "lucide-react";
import { AVAILABILITY, FLAGS, TARGET_STATUS, domainLabel, proposalLabel, triageLabel } from "../../lib/labels";
import { cx } from "../../lib/cx";

// Every pill carries a 1px border so dashed, solid and plain pills line up. Each style names its
// border colour (`border-transparent` when plain): the default would be currentColor.
const PILL = "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 text-meta font-semibold leading-[1.125rem]";
const PLAIN = "border-transparent";

// Weight follows urgency: Urgent is a solid red fill, High a ringed tint, Medium a yellow tint, Low a quiet outline.
const PRIORITY_STYLES = {
  Urgent: cx(PLAIN, "bg-urgent text-card"),
  High: "border-high/35 bg-high-soft text-high",
  Medium: cx(PLAIN, "bg-medium-soft text-medium"),
  Low: "border-low/45 text-low",
};

// `muted` is the old value in a change ("Medium -> High"): full-contrast text, struck through,
// on no fill, so it reads as "was" without dropping below 4.5:1.
export function PriorityBadge({ priority, muted = false }) {
  if (!priority) return <span className="text-mute">-</span>;
  if (muted) return <span className={cx(PILL, "border-line-strong text-ink-2 line-through decoration-ink-2/60")}>{priority}</span>;
  return <span className={cx(PILL, PRIORITY_STYLES[priority])}>{priority}</span>;
}

// "Medium -> High" when a proposal changes the HubSpot priority; a single badge otherwise.
export function PriorityChange({ from, to }) {
  if (from && to && from !== to) {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="sr-only">Changes from {from} to {to}</span>
        <span aria-hidden="true"><PriorityBadge priority={from} muted /></span>
        <ArrowRight size={12} className="text-ink-2" aria-hidden="true" />
        <span aria-hidden="true"><PriorityBadge priority={to} /></span>
      </span>
    );
  }
  return <PriorityBadge priority={to || from} />;
}

// The legend's line samples: a dashed blue stroke for AI, a solid mint one for a person.
export function LineSample({ dashed = false, className }) {
  return (
    <svg viewBox="0 0 18 4" width="18" height="4" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      <line x1="1" y1="2" x2="17" y2="2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeDasharray={dashed ? "3.2 2.6" : undefined} />
    </svg>
  );
}

// Provenance: dashed blue means an AI suggested it, solid mint means a person decided or edited it.
export function AiBadge({ className }) {
  return <span className={cx(PILL, "border-dashed border-ai bg-ai-soft text-ai", className)}><LineSample dashed />AI suggested</span>;
}
export function HumanBadge({ children = "Edited by a person", className }) {
  return <span className={cx(PILL, "border-human/60 bg-human-soft text-human", className)}><LineSample />{children}</span>;
}

// Wraps a value with the provenance underline: dashed when AI-suggested, solid when person-decided.
export function Provenance({ ai, children }) {
  return <span className={ai ? "prov-ai" : "prov-human"} title={ai ? "AI suggested" : "Decided by a person"}>{children}</span>;
}

const TARGET_STYLES = {
  on_track: { cls: cx(PLAIN, "bg-success-soft text-success"), icon: CircleCheck },
  at_risk: { cls: "border-warning/35 bg-warning-soft text-warning", icon: TriangleAlert },
  likely_to_miss: { cls: "border-danger/40 bg-danger-soft text-danger", icon: CircleX },
};
export function TargetStatusBadge({ status }) {
  const s = TARGET_STATUS[status];
  if (!s) return <span className="text-mute">-</span>;
  const { cls, icon: Icon } = TARGET_STYLES[status];
  return <span className={cx(PILL, cls)}><Icon size={12} strokeWidth={2.25} aria-hidden="true" />{s}</span>;
}

// A rejection is a person's decision, not a fault, so it stays neutral; only a failed apply alarms.
const PROPOSAL_STYLES = {
  pending: { cls: "border-line-strong bg-panel text-ink-2", icon: Clock3 },
  approved: { cls: "border-human/50 bg-human-soft text-human", icon: Check },
  rejected: { cls: cx(PLAIN, "bg-rail text-ink-2"), icon: X },
  applied: { cls: "border-success/40 bg-success-soft text-success", icon: CheckCheck },
  failed: { cls: cx(PLAIN, "bg-danger text-card"), icon: TriangleAlert },
};
export function ProposalStatusBadge({ status }) {
  if (!status) return <span className="text-mute">-</span>;
  const { cls, icon: Icon } = PROPOSAL_STYLES[status] || PROPOSAL_STYLES.pending;
  return <span className={cx(PILL, cls)}><Icon size={12} strokeWidth={2.5} aria-hidden="true" />{proposalLabel(status)}</span>;
}

const WARN = "border-warning/35 bg-warning-soft text-warning";
const DANGER = "border-danger/35 bg-danger-soft text-danger";
const QUIET = cx(PLAIN, "bg-rail text-ink-2");

const STATE_STYLES = {
  proposal: QUIET,
  needs_human_triage: WARN,
  not_triaged: QUIET,
  no_qualified_person: DANGER,
};
export function StateBadge({ state }) {
  if (!state) return <span className="text-mute">-</span>;
  return <span className={cx(PILL, STATE_STYLES[state])}>{triageLabel(state)}</span>;
}

const FLAG_STYLES = {
  needs_human_triage: WARN,
  not_triaged: QUIET,
  no_qualified_person: DANGER,
  at_risk: WARN,
  likely_to_miss: DANGER,
  only_one_qualified: QUIET,
  over_capacity: WARN,
  apply_failed: DANGER,
};
export function FlagBadge({ flag }) {
  return <span className={cx(PILL, FLAG_STYLES[flag] || QUIET)}>{FLAGS[flag] || flag}</span>;
}

// Each department keeps one map symbol, so rows can be scanned by shape before the label is read.
const DEPARTMENT_ICONS = { electrical: Zap, internet: Wifi, infrastructure: Building2, students: GraduationCap };

export function DepartmentBadge({ domain }) {
  if (!domain) return <span className="text-mute">-</span>;
  const Icon = DEPARTMENT_ICONS[domain];
  return (
    <span className={cx(PILL, "border-line-strong bg-panel text-ink-2")}>
      {Icon && <Icon size={12} strokeWidth={2.25} aria-hidden="true" />}
      {domainLabel(domain)}
    </span>
  );
}

// Shape and text carry the state, not colour alone: filled dot, hollow ring, diamond.
export function AvailabilityIndicator({ value }) {
  const label = AVAILABILITY[value] || value || "-";
  const mark = {
    on_shift: "h-2 w-2 rounded-full bg-success ring-2 ring-success/20",
    off_shift: "h-2 w-2 rounded-full border-2 border-mute",
    on_leave: "h-2 w-2 rotate-45 bg-warning",
  }[value];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-cell font-medium text-ink">
      {mark && <span className={mark} aria-hidden="true" />}
      {label}
    </span>
  );
}

// Load against capacity as a meter: the fill carries severity (blue, then amber from 80%, red
// past capacity) and the track is a lighter step of the same colour. The figure and the word
// beside it say the state, so colour never carries it alone.
export function CapacityBar({ load, capacity, className }) {
  const ratio = capacity > 0 ? load / capacity : 0;
  const tone = ratio > 1 ? "bg-danger" : ratio >= 0.8 ? "bg-warning" : "bg-primary";
  const track = ratio > 1 ? "bg-danger-soft" : ratio >= 0.8 ? "bg-warning-soft" : "bg-primary-soft";
  const note = ratio > 1 ? "Over capacity" : ratio === 1 ? "Full" : null;
  return (
    <span className={cx("inline-flex items-center gap-2 whitespace-nowrap text-cell tabular-nums text-ink", className)}>
      <span className={cx("relative h-1.5 w-20 overflow-hidden rounded-full", track)} aria-hidden="true">
        <span className={cx("absolute inset-y-0 left-0 rounded-full", tone)} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </span>
      <span><span className="font-semibold">{load}</span>/{capacity}</span>
      {note && <span className={cx("text-meta font-semibold", ratio > 1 ? "text-danger" : "text-warning")}>{note}</span>}
    </span>
  );
}
