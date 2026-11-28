import { useMemo, useState } from "react";
import { Check, Inbox, Pencil, X } from "lucide-react";
import { useToast } from "../../context/toastContext";
import { getApiErrorMessage, getFieldErrors } from "../../services/api";
import { proposalService } from "../../services/proposalService";
import { AVAILABILITY, PRIORITIES, skillLabel } from "../../lib/labels";
import { formatDateTime, formatHours, formatWhen } from "../../lib/format";
import { cx } from "../../lib/cx";
import { Button, Field, Notice, Select, Textarea } from "../../components/ui/controls";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { AiBadge, AvailabilityIndicator, CapacityBar, HumanBadge, PriorityChange, ProposalStatusBadge, Provenance, TargetStatusBadge } from "../../components/ui/badges";

const NO_PROPOSAL = {
  needs_human_triage: "The AI was not sure how to classify this ticket, so it drafted no proposal. Send it back with a note, or classify it by hand.",
  not_triaged: "The AI was unavailable, so this ticket has not been classified or proposed yet. Run another scan, or classify it by hand.",
  no_qualified_person: "Nobody on the roster is qualified for this ticket, so no proposal was drafted. Check skills on the team board, or assign it in HubSpot directly.",
};

// "Divya Nambiar" -> "DN"
function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function Avatar({ name, size = "md" }) {
  return (
    <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-full bg-paper-3 font-semibold text-ink ring-1 ring-inset ring-line-strong", size === "md" ? "h-10 w-10 text-cell" : "h-8 w-8 text-meta")}>
      {initials(name)}
    </span>
  );
}

function Label({ children, className }) {
  return <h3 className={cx("text-meta font-semibold text-ink-2", className)}>{children}</h3>;
}

// Three phases before the ticket is resolved. The widths are equal on purpose: waiting is in clock
// hours and the rest in working hours, so drawing them to one scale would mislead.
function Path({ estimate }) {
  const steps = [
    { label: "Wait to start", value: formatHours(estimate.wait_hours, "clock h"), note: "Until their next working time", bar: "bg-line-strong" },
    { label: "Queue ahead", value: formatHours(estimate.queue_hours), note: `${estimate.queued_tickets} ${estimate.queued_tickets === 1 ? "ticket" : "tickets"} first`, bar: "bg-primary/40" },
    { label: "This ticket", value: formatHours(estimate.redressal_hours), note: "Work to redress it", bar: "bg-primary" },
  ];
  return (
    <ol aria-label="Time until it is resolved" className="grid grid-cols-3 gap-2">
      {steps.map((s) => (
        <li key={s.label} className="min-w-0">
          <span aria-hidden="true" className={cx("block h-1 rounded-full", s.bar)} />
          <p className="mt-2 text-meta text-mute">{s.label}</p>
          <p className="text-cell font-semibold tabular-nums text-ink">{s.value}</p>
          <p className="text-meta text-mute">{s.note}</p>
        </li>
      ))}
    </ol>
  );
}

// The completion range as a track from the lowest to the highest estimate, with a tick at the
// most likely value. The figures are printed, so the bar only shows where "likely" sits.
function Range({ completion: c }) {
  const span = c.high - c.low;
  const at = span > 0 ? Math.min(100, Math.max(0, ((c.likely - c.low) / span) * 100)) : 50;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Label>Completion range</Label>
        <p className="text-cell text-ink-2">most likely <span className="font-semibold tabular-nums text-ink">{formatHours(c.likely)}</span></p>
      </div>
      <div aria-hidden="true" className="relative mt-2 h-2 rounded-full bg-primary-soft">
        <span className="absolute top-1/2 h-3.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card" style={{ left: `${at}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-meta tabular-nums text-mute">
        <span>{formatHours(c.low)}</span>
        <span>{formatHours(c.high)}</span>
      </div>
    </div>
  );
}

function EstimateBlock({ estimate }) {
  if (!estimate) {
    return <Notice tone="info" title="No estimate">This person has no working time in the coming weeks, so there is nothing to estimate from.</Notice>;
  }
  const c = estimate.completion;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div>
          <Label>Expected resolution</Label>
          <p className="mt-0.5 text-[1.5rem] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink" title={formatDateTime(estimate.expected_resolution_at)}>
            {estimate.expected_resolution_at ? formatWhen(estimate.expected_resolution_at) : "Not available"}
          </p>
          <p className="mt-0.5 text-meta text-mute">{formatHours(estimate.expected_resolution_hours)} from the start</p>
        </div>
        <TargetStatusBadge status={estimate.target_status} />
      </div>
      <Path estimate={estimate} />
      <Range completion={c} />
      <ul className="space-y-1 border-t border-line pt-3 text-meta text-ink-2">
        <li>Target: redress in {formatHours(estimate.target_redressal_hours)}, resolve in {formatHours(estimate.target_resolution_hours)}.</li>
        <li>{c.used_default ? "A default estimate: there are too few similar past tickets to learn from." : `Learned from ${c.sample_size} similar past tickets.`}</li>
      </ul>
    </div>
  );
}

export default function ProposalPanel({ ticket, members, canManage, onProposalChange, onReload }) {
  const toast = useToast();
  const p = ticket.proposal;
  const c = ticket.classification;
  const [editing, setEditing] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [priority, setPriority] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  // "approve" or "reject" for a moment after a decision, so the panel washes once in place.
  const [wash, setWash] = useState(null);

  const memberById = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m])), [members]);

  if (!p) {
    return (
      <section aria-labelledby="proposal-title" className="sheet px-5 py-5">
        <h2 id="proposal-title" className="text-section font-semibold text-ink">Proposal</h2>
        <div className="mt-3 flex gap-3">
          <Inbox size={18} className="mt-0.5 shrink-0 text-mute" aria-hidden="true" />
          <p className="text-body text-ink-2">{NO_PROPOSAL[ticket.triage_state] || "No proposal has been drafted for this ticket yet. Run a scan from the review queue."}</p>
        </div>
      </section>
    );
  }

  const domain = ticket.department || c?.skill_domain;
  const agent = memberById[p.member_id];
  const pending = p.status === "pending";
  const level = agent?.skills?.[domain];
  const alternatives = p.alternatives || [];
  const deciding = canManage && pending && !editing;

  const optionLabel = (id) => {
    const m = memberById[id];
    const alt = alternatives.find((a) => a.member_id === id);
    const name = m?.name || alt?.name || (id === p.member_id ? p.member_name : `Member ${id}`);
    const lvl = m?.skills?.[domain] ?? alt?.skill_level;
    const load = m ? `${m.load}/${m.capacity}` : alt ? `${alt.load}/${alt.capacity}` : null;
    return [name, lvl !== undefined && lvl !== null ? skillLabel(lvl) : null, m ? AVAILABILITY[m.availability] : null, load].filter(Boolean).join(", ");
  };

  // The current agent and the alternatives first, then every other active agent of the ticket's department (UI spec S6).
  const pickerIds = [...new Set([p.member_id, ...alternatives.map((a) => a.member_id), ...members.filter((m) => m.is_active && m.department === domain).map((m) => m.id)].filter(Boolean))];

  const startEdit = () => {
    setMemberId(String(p.member_id || ""));
    setPriority(p.priority);
    setNote(p.note || "");
    setErrors({});
    setFormError("");
    setEditing(true);
  };

  const save = async (patch) => {
    setBusy(true);
    setFormError("");
    try {
      const updated = await proposalService.edit(p.id, patch);
      onProposalChange(updated);
      toast.success("Proposal updated. It now shows as edited by a person.");
      setEditing(false);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getApiErrorMessage(err));
      if (!editing) toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitEdit = (event) => {
    event.preventDefault();
    const patch = {};
    if (memberId && Number(memberId) !== p.member_id) patch.member_id = Number(memberId);
    if (priority !== p.priority) patch.priority = priority;
    if (note !== (p.note || "")) patch.note = note;
    if (Object.keys(patch).length === 0) { setEditing(false); return; }
    save(patch);
  };

  const decide = async (decision) => {
    setBusy(true);
    try {
      const out = await proposalService.decide([p.id], decision);
      const result = out.results[0];
      if (result && !result.changed) toast.error(result.message || "The proposal could not be changed.");
      else {
        toast.success(decision === "approve" ? "Proposal approved. Apply it from the review queue." : "Proposal rejected.");
        setWash(decision);
        setTimeout(() => setWash(null), 1500);
      }
      await onReload();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
      setRejectOpen(false);
    }
  };

  return (
    // A firmer frame marks this as the panel where the decision is made.
    <section aria-labelledby="proposal-title" className={cx("neatline overflow-hidden rounded-panel bg-panel", wash === "approve" && "just-approved", wash === "reject" && "just-rejected")}>
      <header className="flex flex-wrap items-center gap-2 px-5 pt-4">
        <h2 id="proposal-title" className="mr-0.5 text-section font-semibold text-ink">Proposal</h2>
        <ProposalStatusBadge status={p.status} />
        {p.ai_suggested ? <AiBadge /> : p.edited_by_human ? <HumanBadge /> : null}
      </header>

      <div className="space-y-5 px-5 pb-5 pt-4">
        {p.status === "failed" && p.error && <Notice tone="danger" title="Applying to HubSpot failed">{p.error}</Notice>}
        {p.warnings.length > 0 && (
          <Notice tone="warn" title={p.warnings.length === 1 ? "Warning" : "Warnings"}>
            <ul className="list-disc pl-4">{p.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </Notice>
        )}

        {editing ? (
          <form id="proposal-form" onSubmit={submitEdit} noValidate className="space-y-3">
            {formError && <div role="alert"><Notice tone="danger" title="Changes were not saved">{formError}</Notice></div>}
            <Field label="Agent" error={errors.member_id}>
              <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                {pickerIds.map((id) => <option key={id} value={id}>{optionLabel(id)}{id === p.member_id ? " (current)" : ""}</option>)}
              </Select>
            </Field>
            <Field label="Priority" error={errors.priority}>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                {PRIORITIES.map((x) => <option key={x} value={x}>{x}</option>)}
              </Select>
            </Field>
            <Field label="Internal note" error={errors.note} hint="Written to HubSpot as an internal note when the proposal is applied.">
              <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" variant="primary" loading={busy}>Save changes</Button>
              <Button onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <Avatar name={p.member_name || ""} />
              <div className="min-w-0 flex-1">
                <p className="text-meta text-mute">Proposed agent</p>
                <p className="text-section font-semibold leading-snug text-ink">
                  {p.member_name ? <Provenance ai={p.ai_suggested}>{p.member_name}</Provenance> : <span className="text-mute">Nobody</span>}
                </p>
                {agent && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {level !== undefined && <span className="text-cell text-ink-2">{skillLabel(level)}</span>}
                    <AvailabilityIndicator value={agent.availability} />
                    <CapacityBar load={agent.load} capacity={agent.capacity} />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctl bg-rail/70 px-3 py-2">
              <span className="text-cell text-ink-2">Priority</span>
              <PriorityChange from={ticket.priority} to={p.priority} />
            </div>

            {p.reasoning && (
              <div>
                <Label>Why this agent</Label>
                <p className="mt-1 whitespace-pre-wrap text-body text-ink">{p.reasoning}</p>
              </div>
            )}
            {p.note && (
              <div>
                <Label>Internal note</Label>
                <p className="mt-1 whitespace-pre-wrap rounded-ctl border border-line bg-card px-3 py-2 text-body text-ink-2">{p.note}</p>
                <p className="mt-1 text-meta text-mute">Written to HubSpot when the proposal is applied.</p>
              </div>
            )}
          </div>
        )}

        {deciding && (
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
            <Button variant="primary" icon={Check} loading={busy} onClick={() => decide("approve")}>Approve</Button>
            <Button icon={X} disabled={busy} onClick={() => setRejectOpen(true)}>Reject</Button>
            <Button icon={Pencil} disabled={busy} onClick={startEdit}>Edit</Button>
          </div>
        )}
      </div>

      <div className="border-t border-line bg-rail/40 px-5 py-4">
        <EstimateBlock estimate={p.estimate} />
      </div>

      {alternatives.length > 0 && (
        <div className="border-t border-line">
          <Label className="px-5 pt-4">Other qualified agents</Label>
          <ul className="mt-1 divide-y divide-line">
            {alternatives.slice(0, 2).map((a) => (
              <li key={a.member_id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={a.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-body font-medium text-ink">{a.name}</p>
                  <p className="text-meta text-mute">
                    {skillLabel(a.skill_level)}, {a.load}/{a.capacity} tickets
                    {a.estimate?.expected_resolution_at ? `, resolves ${formatWhen(a.estimate.expected_resolution_at)}` : ""}
                  </p>
                </div>
                {deciding && (
                  <Button size="sm" disabled={busy} aria-label={`Choose ${a.name}`} onClick={() => save({ member_id: a.member_id })}>Choose</Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {p.status !== "pending" && p.decided_at && (
        <p className="border-t border-line px-5 py-3 text-cell text-mute">
          Decided {formatDateTime(p.decided_at)}{p.applied_at ? `, applied ${formatDateTime(p.applied_at)}` : ""}
        </p>
      )}

      <ConfirmDialog
        open={rejectOpen}
        title="Reject this proposal?"
        message="A rejected proposal is not written to HubSpot. You can still send the ticket back to the AI or classify it by hand."
        confirmLabel="Reject"
        tone="danger"
        busy={busy}
        onCancel={() => setRejectOpen(false)}
        onConfirm={() => decide("reject")}
      />
    </section>
  );
}
