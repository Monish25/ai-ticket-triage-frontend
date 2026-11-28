import { useState } from "react";
import { CheckCheck, CornerUpLeft, Flag, Save } from "lucide-react";
import useResource from "../../hooks/useResource";
import { progressService } from "../../services/progressService";
import { getApiErrorMessage, getFieldErrors } from "../../services/api";
import { useToast } from "../../context/toastContext";
import { formatDateTime, formatSince } from "../../lib/format";
import { Button, Field, Notice, Select, Skeleton, Textarea } from "../../components/ui/controls";
import { Dialog } from "../../components/ui/Dialog";

// Work on a ticket. The agent it is handed to moves it between the open
// stages and notes what they did; both go to HubSpot at once. To close it they ask their Team
// Lead, who closes it in HubSpot or sends it back. Everyone else who can see the ticket reads
// the history here.
export default function WorkPanel({ ticketId, onClosed }) {
  const toast = useToast();
  const work = useResource((signal) => progressService.get(ticketId, signal), [ticketId]);
  const [closeAsk, setCloseAsk] = useState(false);
  const [review, setReview] = useState(null); // "close" or "back"
  const w = work.data;
  const reload = () => work.reload({ silent: true });

  if (work.error) {
    return (
      <section aria-labelledby="work-title" className="sheet px-5 py-4">
        <h2 id="work-title" className="text-section font-semibold text-ink">Work on this ticket</h2>
        <p className="mt-2 text-cell text-danger">{work.error.message}</p>
      </section>
    );
  }
  if (!w) return <Skeleton className="h-40 w-full" />;
  // Shown to the agent working the ticket, and to everyone else once there is something to
  // read or a close request to review.
  if (!w.can_update && !w.pending_close && w.updates.length === 0) return null;

  const lastClose = w.updates.find((u) => u.kind === "close_request");
  const sentBack = lastClose?.status === "sent_back" ? lastClose : null;

  return (
    <section aria-labelledby="work-title" className="sheet overflow-hidden">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-5 pt-4">
        <h2 id="work-title" className="text-section font-semibold text-ink">Work on this ticket</h2>
        <p className="text-meta text-mute">
          {w.is_open ? <>Stage in HubSpot: <span className="font-semibold text-ink-2">{w.stage_label || "Unknown"}</span></> : "Closed"}
        </p>
      </header>
      <div className="space-y-4 px-5 pb-5 pt-3">
        {w.pending_close && (
          <Notice tone="info" title={w.can_close ? `${w.pending_close.member_name} asks to close this ticket` : "Waiting for the Team Lead to close it"}>
            <p className="whitespace-pre-wrap text-ink">{w.pending_close.note}</p>
            <p className="mt-1 text-meta text-mute">Asked {formatSince(w.pending_close.created_at)}</p>
            {w.can_close && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="primary" icon={CheckCheck} onClick={() => setReview("close")}>Close ticket</Button>
                <Button size="sm" icon={CornerUpLeft} onClick={() => setReview("back")}>Send back</Button>
              </div>
            )}
          </Notice>
        )}
        {sentBack && w.can_update && !w.pending_close && (
          <Notice tone="warn" title="Your Team Lead sent your close request back">
            <p className="whitespace-pre-wrap">{sentBack.decision_note}</p>
          </Notice>
        )}
        {w.can_update && !w.pending_close && (
          <ProgressForm work={w} ticketId={ticketId} onSaved={reload} onAskClose={() => setCloseAsk(true)} toast={toast} />
        )}
        <History updates={w.updates} />
      </div>

      <AskCloseDialog
        open={closeAsk}
        ticketId={ticketId}
        onClose={() => setCloseAsk(false)}
        onDone={() => {
          setCloseAsk(false);
          toast.success("Asked your Team Lead to close it. They will review it.");
          reload();
        }}
      />
      <ReviewDialog
        mode={review}
        request={w.pending_close}
        onClose={() => setReview(null)}
        onDone={(mode) => {
          setReview(null);
          toast.success(mode === "close" ? "Ticket closed in HubSpot." : "Sent back to the agent.");
          reload();
          if (mode === "close") onClosed?.();
        }}
      />
    </section>
  );
}

function ProgressForm({ work, ticketId, onSaved, onAskClose, toast }) {
  const [stage, setStage] = useState(work.stage || "");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const moves = stage && stage !== work.stage;
    if (!moves && !note.trim()) {
      setErrors({ note: "Change the stage or write what you did." });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await progressService.update(ticketId, { stage: moves ? stage : null, note: note.trim() });
      toast.success("Progress saved to HubSpot.");
      setNote("");
      onSaved();
    } catch (err) {
      const fields = getFieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { form: getApiErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-ctl border border-line bg-paper p-3.5">
      {errors.form && <Notice tone="danger" title="Progress was not saved">{errors.form}</Notice>}
      <Field label="Stage" error={errors.stage} hint="Closing goes through your Team Lead.">
        <Select value={stage} onChange={(e) => setStage(e.target.value)}>
          {work.stages.map((s) => <option key={s.id} value={s.id}>{s.label}{s.id === work.stage ? " (now)" : ""}</option>)}
        </Select>
      </Field>
      <Field label="What you did" error={errors.note} hint="Added to the ticket in HubSpot as an internal note.">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="For example: replaced the fuse, waiting for the warden to confirm." />
      </Field>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="submit" variant="primary" icon={Save} loading={busy}>Save progress</Button>
        <Button icon={Flag} onClick={onAskClose} disabled={busy}>Ask to close</Button>
      </div>
    </form>
  );
}

function AskCloseDialog({ open, ticketId, onClose, onDone }) {
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return null;
  const submit = async (event) => {
    event.preventDefault();
    if (resolution.trim().length < 3) {
      setError("Say what was done, so your Team Lead can check it.");
      return;
    }
    setBusy(true);
    try {
      await progressService.requestClose(ticketId, resolution.trim());
      setResolution("");
      setError("");
      onDone();
    } catch (err) {
      setError(getFieldErrors(err).resolution || getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title="Ask to close this ticket"
      description="Your Team Lead reviews it and closes it in HubSpot, or sends it back to you."
      footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="ask-close" variant="primary" loading={busy}>Ask to close</Button></>}
    >
      <form id="ask-close" onSubmit={submit} noValidate>
        <Field label="What was done" error={error} required>
          <Textarea value={resolution} onChange={(e) => setResolution(e.target.value)} maxLength={2000} placeholder="For example: power is back in D Hostel; the warden confirmed." data-autofocus />
        </Field>
      </form>
    </Dialog>
  );
}

export function ReviewDialog({ mode, request, onClose, onDone }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!mode || !request) return null;
  const closing = mode === "close";
  const submit = async (event) => {
    event.preventDefault();
    if (!closing && text.trim().length < 3) {
      setError("Tell the agent what is still needed.");
      return;
    }
    setBusy(true);
    try {
      if (closing) await progressService.close(request.id, text.trim());
      else await progressService.sendBack(request.id, text.trim());
      setText("");
      setError("");
      onDone(mode);
    } catch (err) {
      setError(getFieldErrors(err).reason || getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={closing ? "Close this ticket in HubSpot" : "Send the request back"}
      description={closing ? "The ticket moves to Closed in HubSpot, with the agent's resolution as an internal note." : "The ticket stays open and the agent sees your reason."}
      footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="review-close" variant="primary" loading={busy}>{closing ? "Close ticket" : "Send back"}</Button></>}
    >
      <form id="review-close" onSubmit={submit} noValidate className="space-y-3">
        <div className="rounded-ctl border border-line bg-paper px-3 py-2">
          <p className="text-meta font-semibold text-ink-2">{request.member_name}'s resolution</p>
          <p className="whitespace-pre-wrap text-body text-ink">{request.note}</p>
        </div>
        <Field label={closing ? "Your note (optional)" : "What is still needed"} error={error} required={!closing}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} data-autofocus />
        </Field>
      </form>
    </Dialog>
  );
}

function describe(u) {
  if (u.kind === "progress") {
    const moved = u.from_stage_label && u.stage_label && u.from_stage_label !== u.stage_label;
    return moved ? `Moved from ${u.from_stage_label} to ${u.stage_label}` : "Added a work note";
  }
  if (u.status === "closed") return `Closed by ${u.decided_by}`;
  if (u.status === "sent_back") return `Close request sent back by ${u.decided_by}`;
  return "Asked to close";
}

function History({ updates }) {
  if (!updates.length) return <p className="text-cell text-mute">No progress recorded here yet.</p>;
  return (
    <div>
      <h3 className="mb-2 text-meta font-semibold text-ink-2">History, newest first</h3>
      <ol className="space-y-2.5">
        {updates.map((u) => (
          <li key={u.id} className="border-l-2 border-line-strong pl-3 text-cell">
            <p className="text-ink">
              <span className="font-semibold">{describe(u)}</span>
              <span className="text-mute"> · {u.member_name || u.requested_by} · <span title={formatDateTime(u.decided_at || u.created_at)}>{formatSince(u.decided_at || u.created_at)}</span></span>
            </p>
            {u.note && <p className="mt-0.5 whitespace-pre-wrap text-ink-2">{u.kind === "close_request" ? `Resolution: ${u.note}` : u.note}</p>}
            {u.decision_note && <p className="mt-0.5 whitespace-pre-wrap text-ink-2">{u.status === "sent_back" ? "Reason" : "Team Lead's note"}: {u.decision_note}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
