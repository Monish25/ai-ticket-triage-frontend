import { useState } from "react";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Field, Notice, Select, Textarea } from "../../components/ui/controls";
import { getApiErrorMessage, getFieldErrors } from "../../services/api";
import { ticketService } from "../../services/ticketService";
import { CATEGORIES, DOMAINS, PRIORITIES, SKILL_LEVELS } from "../../lib/labels";

export const RETRIAGE_LIMIT = 2;
const NOTE_MIN = 5;
const NOTE_MAX = 500;

function RetriageForm({ ticket, onClose, onDone }) {
  const remaining = Math.max(0, RETRIAGE_LIMIT - ticket.retriage_count);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const text = note.trim();
    if (text.length < NOTE_MIN || text.length > NOTE_MAX) {
      setError(`Write between ${NOTE_MIN} and ${NOTE_MAX} characters telling the AI what it got wrong.`);
      return;
    }
    setError("");
    setFormError("");
    setBusy(true);
    try {
      onDone(await ticketService.retriage(ticket.hubspot_id, text));
      onClose();
    } catch (err) {
      setError(getFieldErrors(err).note || "");
      setFormError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title="Send back to the AI"
      description="The AI classifies the ticket again using your note. This takes a few seconds."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="retriage-form" variant="primary" loading={busy} disabled={remaining === 0}>Send back</Button>
        </>
      }
    >
      <form id="retriage-form" onSubmit={submit} noValidate className="space-y-3">
        {formError && <div role="alert"><Notice tone="danger" title="Not sent back">{formError}</Notice></div>}
        {remaining === 0 ? (
          <Notice tone="warn" title="Send-back limit reached">This ticket has been sent back {RETRIAGE_LIMIT} times. Classify it by hand instead.</Notice>
        ) : (
          <p className="text-cell text-mute">{remaining} of {RETRIAGE_LIMIT} send-backs left for this ticket.</p>
        )}
        <Field label="Note for the AI" error={error} required>
          <Textarea rows={4} value={note} maxLength={NOTE_MAX + 50} disabled={remaining === 0} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className={`text-right text-meta tabular-nums ${note.trim().length > NOTE_MAX ? "text-danger" : "text-mute"}`}>{note.trim().length} / {NOTE_MAX}</p>
      </form>
    </Dialog>
  );
}

export function RetriageDialog({ open, ...props }) {
  if (!open) return null;
  return <RetriageForm {...props} />;
}

function ClassifyForm({ ticket, onClose, onDone }) {
  const c = ticket.classification;
  const [category, setCategory] = useState(c?.category || CATEGORIES[0].key);
  const [domain, setDomain] = useState(c?.skill_domain || DOMAINS[0].key);
  const [level, setLevel] = useState(String(c?.skill_level || 1));
  const [priority, setPriority] = useState(c?.priority || "Medium");
  const [reason, setReason] = useState(c?.priority_reason || "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      onDone(await ticketService.classify(ticket.hubspot_id, {
        category, skill_domain: domain, skill_level: Number(level), priority, priority_reason: reason.trim() || null,
      }));
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      size="lg"
      title="Classify by hand"
      description="Your choices replace the AI's classification and are recorded as a person's decision."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="classify-form" variant="primary" loading={busy}>Save classification</Button>
        </>
      }
    >
      <form id="classify-form" onSubmit={submit} noValidate className="space-y-4">
        {formError && <div role="alert"><Notice tone="danger" title="Classification was not saved">{formError}</Notice></div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" error={errors.category} required>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </Select>
          </Field>
          <Field label="Department" error={errors.skill_domain} required>
            <Select value={domain} onChange={(e) => setDomain(e.target.value)}>
              {DOMAINS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </Select>
          </Field>
          <Field label="Required skill level" error={errors.skill_level} required>
            <Select value={level} onChange={(e) => setLevel(e.target.value)}>
              {SKILL_LEVELS.filter((l) => l.value > 0).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </Select>
          </Field>
          <Field label="Priority" error={errors.priority} required>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Priority reason" error={errors.priority_reason} hint="Optional. Why this priority?">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </form>
    </Dialog>
  );
}

export function ClassifyDialog({ open, ...props }) {
  if (!open) return null;
  return <ClassifyForm {...props} />;
}
