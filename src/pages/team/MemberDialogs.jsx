import { useState } from "react";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Checkbox, Field, Notice, Select, TextInput } from "../../components/ui/controls";
import { useToast } from "../../context/toastContext";
import { getApiErrorMessage, getFieldErrors } from "../../services/api";
import { memberService } from "../../services/memberService";
import { DOMAINS, SKILL_LEVELS } from "../../lib/labels";
import { WEEKDAYS, formatClock } from "../../lib/format";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function MemberForm({ member, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(member);
  const [name, setName] = useState(member?.name || "");
  const [email, setEmail] = useState(member?.email || "");
  const [capacity, setCapacity] = useState(String(member?.capacity ?? 5));
  const [department, setDepartment] = useState(member?.department || "");
  const [skills, setSkills] = useState(() => Object.fromEntries(DOMAINS.map((d) => [d.key, member?.skills?.[d.key] ?? 0])));
  const [active, setActive] = useState(member?.is_active ?? true);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!name.trim()) next.name = "Enter the member's name.";
    if (!email.trim()) next.email = "Enter an email address.";
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = "Enter a valid email address, for example name@example.com.";
    const cap = Number(capacity);
    if (!Number.isInteger(cap) || cap < 1) next.capacity = "Capacity must be a whole number of at least 1.";
    if (!department) next.department = "Choose the member's department.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setFormError("");
    try {
      if (editing) {
        const patch = {};
        if (name.trim() !== member.name) patch.name = name.trim();
        if (email.trim() !== member.email) patch.email = email.trim();
        if (cap !== member.capacity) patch.capacity = cap;
        if (department !== member.department) patch.department = department;
        if (DOMAINS.some((d) => skills[d.key] !== (member.skills?.[d.key] ?? 0))) patch.skills = skills;
        if (active !== member.is_active) patch.is_active = active;
        if (Object.keys(patch).length === 0) {
          toast.info("No changes to save.");
          onClose();
          return;
        }
        await memberService.update(member.id, patch);
        toast.success(`${name.trim()} updated.`);
      } else {
        await memberService.create({ name: name.trim(), email: email.trim(), department, capacity: cap, skills });
        toast.success(`${name.trim()} added to the roster.`);
      }
      onSaved();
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
      title={editing ? `Edit ${member.name}` : "Add team member"}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="member-form" variant="primary" loading={busy}>{editing ? "Save changes" : "Add member"}</Button>
        </>
      }
    >
      <form id="member-form" onSubmit={submit} noValidate className="space-y-4">
        {formError && <div role="alert"><Notice tone="danger" title="Member was not saved">{formError}</Notice></div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name} required><TextInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
          <Field label="Email" error={errors.email} required><TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
          <Field label="Department" error={errors.department} hint="Agents are recommended only for tickets of their own department." required>
            <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Choose a department</option>
              {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </Select>
          </Field>
          <Field label="Capacity" error={errors.capacity} hint="Most tickets this person can hold at once." required>
            <TextInput type="number" min={1} step={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1 text-cell font-medium text-ink-2">Skill levels</legend>
          <div className="grid gap-4 sm:grid-cols-4">
            {DOMAINS.map((d) => (
              <Field key={d.key} label={d.label} error={errors.skills}>
                <Select value={skills[d.key]} onChange={(e) => setSkills((s) => ({ ...s, [d.key]: Number(e.target.value) }))}>
                  {SKILL_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </Select>
              </Field>
            ))}
          </div>
        </fieldset>
        {editing && <Checkbox label="Active (inactive members get no proposals)" checked={active} onChange={(e) => setActive(e.target.checked)} />}
      </form>
    </Dialog>
  );
}

export function MemberFormDialog({ open, ...props }) {
  if (!open) return null;
  return <MemberForm {...props} />;
}

function ShiftForm({ member, onClose, onSaved }) {
  const toast = useToast();
  const [days, setDays] = useState(() =>
    WEEKDAYS.map((_, i) => {
      const s = member.shifts.find((x) => x.weekday === i);
      return { on: Boolean(s), start: s ? formatClock(s.start) : "09:00", end: s ? formatClock(s.end) : "17:00" };
    }),
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const patch = (i, change) => setDays((list) => list.map((d, j) => (j === i ? { ...d, ...change } : d)));
  const copyMonday = () => setDays((list) => list.map((d) => (d.on ? { ...d, start: list[0].start, end: list[0].end } : d)));

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    days.forEach((d, i) => {
      if (!d.on) return;
      if (!d.start || !d.end) next[i] = "Enter both times.";
      else if (d.end <= d.start) next[i] = "End time must be after the start time.";
    });
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setFormError("");
    try {
      // PUT replaces the whole week: only enabled days are sent, the rest are days off.
      await memberService.setShift(member.id, days.map((d, i) => ({ weekday: i, start: d.start, end: d.end, on: d.on })).filter((d) => d.on).map(({ weekday, start, end }) => ({ weekday, start, end })));
      toast.success(`Shift saved for ${member.name}.`);
      onSaved();
      onClose();
    } catch (err) {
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
      title={`Weekly shift for ${member.name}`}
      description="Local times in Asia/Kolkata. Days left unticked are days off."
      footer={
        <>
          <Button onClick={copyMonday} disabled={busy} className="mr-auto">Use Monday's hours for all working days</Button>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="shift-form" variant="primary" loading={busy}>Save shift</Button>
        </>
      }
    >
      <form id="shift-form" onSubmit={submit} noValidate className="space-y-3">
        {formError && <div role="alert"><Notice tone="danger" title="Shift was not saved">{formError}</Notice></div>}
        <ul className="divide-y divide-line rounded-ctl border border-line">
          {days.map((d, i) => (
            <li key={WEEKDAYS[i]} className="grid grid-cols-[8rem_1fr] items-start gap-3 px-3 py-2 sm:grid-cols-[9rem_1fr_1fr]">
              <Checkbox label={WEEKDAYS[i]} checked={d.on} onChange={(e) => patch(i, { on: e.target.checked })} className="pt-1.5" />
              <Field label="Start" error={errors[i]} className="[&>label]:sr-only">
                <TextInput type="time" value={d.start} disabled={!d.on} onChange={(e) => patch(i, { start: e.target.value })} aria-label={`${WEEKDAYS[i]} start time`} />
              </Field>
              <Field label="End" className="[&>label]:sr-only">
                <TextInput type="time" value={d.end} disabled={!d.on} onChange={(e) => patch(i, { end: e.target.value })} aria-label={`${WEEKDAYS[i]} end time`} />
              </Field>
            </li>
          ))}
        </ul>
      </form>
    </Dialog>
  );
}

export function ShiftDialog({ open, ...props }) {
  if (!open || !props.member) return null;
  return <ShiftForm {...props} />;
}
