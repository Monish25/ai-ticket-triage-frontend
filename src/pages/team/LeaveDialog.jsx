import { useState } from "react";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Checkbox, Field, Notice, TextInput } from "../../components/ui/controls";
import { useToast } from "../../context/toastContext";
import { getApiErrorMessage, getFieldErrors } from "../../services/api";
import { memberService } from "../../services/memberService";
import { toBackendLocal } from "../../lib/format";

function LeaveForm({ member, onClose, onSaved }) {
  const toast = useToast();
  const [whole, setWhole] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const toggleWhole = (checked) => { setWhole(checked); setStart(""); setEnd(""); setErrors({}); };

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!start) next.start = whole ? "Choose the first day of leave." : "Choose when the leave starts.";
    if (!end) next.end = whole ? "Choose the last day of leave." : "Choose when the leave ends.";
    if (start && end && (whole ? end < start : end <= start)) next.end = "Leave must end after it starts.";
    setErrors(next);
    if (Object.keys(next).length) return;

    // Whole days run from the start of the first day to the end of the last. The backend reads zone-less times as Asia/Kolkata.
    const payload = whole
      ? { start_at: `${start}T00:00:00`, end_at: `${end}T23:59:00` }
      : { start_at: toBackendLocal(start), end_at: toBackendLocal(end) };

    setBusy(true);
    setFormError("");
    try {
      await memberService.addLeave(member.id, payload);
      toast.success("Leave recorded. Proposals use the new leave from the next scan.");
      onSaved();
      onClose();
    } catch (err) {
      const fields = getFieldErrors(err);
      if (Object.keys(fields).length) setErrors({ start: fields.start_at, end: fields.end_at });
      setFormError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const inputType = whole ? "date" : "datetime-local";
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={`Record leave for ${member.name}`}
      description="Times are in Asia/Kolkata."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="leave-form" variant="primary" loading={busy}>Save leave</Button>
        </>
      }
    >
      <form id="leave-form" onSubmit={submit} noValidate className="space-y-4">
        {formError && <div role="alert"><Notice tone="danger" title="Leave was not saved">{formError}</Notice></div>}
        <Checkbox label="Whole days" checked={whole} onChange={(e) => toggleWhole(e.target.checked)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={whole ? "First day" : "Starts"} error={errors.start} required>
            <TextInput type={inputType} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label={whole ? "Last day" : "Ends"} error={errors.end} required>
            <TextInput type={inputType} value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}

export default function LeaveDialog({ open, ...props }) {
  if (!open || !props.member) return null;
  return <LeaveForm {...props} />;
}
