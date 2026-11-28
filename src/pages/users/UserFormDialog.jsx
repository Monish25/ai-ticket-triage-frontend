import { useState } from "react";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Checkbox, Field, Notice, Select, TextInput } from "../../components/ui/controls";
import { useToast } from "../../context/toastContext";
import { getApiErrorMessage, getFieldErrors } from "../../services/api";
import { userService } from "../../services/userService";
import { DOMAINS, ROLES, SKILL_LEVELS } from "../../lib/labels";
import { cx } from "../../lib/cx";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A Support Agent is a roster member with a sign-in: either someone new, added to the roster
// here, or a member already on the Team board who has no account yet.
const MEMBER_MODES = [
  { key: "new", label: "New team member", hint: "Adds them to the roster now" },
  { key: "existing", label: "Existing roster member", hint: "Already on the Team board" },
];

function MemberModePicker({ value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-cell font-semibold text-ink">Who is this Support Agent?</legend>
      <div role="radiogroup" className="grid grid-cols-2 gap-2">
        {MEMBER_MODES.map((m) => (
          <label
            key={m.key}
            className={cx(
              "flex cursor-pointer flex-col rounded-ctl border px-3 py-2 transition-colors",
              value === m.key ? "border-primary bg-primary-soft" : "border-line-strong bg-card hover:bg-paper",
            )}
          >
            <span className="flex items-center gap-2 text-cell font-semibold text-ink">
              <input type="radio" name="member-mode" value={m.key} checked={value === m.key} onChange={() => onChange(m.key)} className="accent-[var(--color-primary)]" />
              {m.label}
            </span>
            <span className="pl-6 text-meta text-mute">{m.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function UserForm({ target, members, takenMemberIds, selfId, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(target);
  const isSelf = editing && target.id === selfId;
  const [email, setEmail] = useState(target?.email || "");
  const [role, setRole] = useState(target?.role || "team_lead");
  const [memberId, setMemberId] = useState(target?.member_id ? String(target.member_id) : "");
  const [department, setDepartment] = useState(target?.department || "");
  const [active, setActive] = useState(target?.is_active ?? true);
  // A new team member (adding only): their name, department, skill there and capacity.
  const [memberMode, setMemberMode] = useState(editing ? "existing" : "new");
  const [memberName, setMemberName] = useState("");
  const [memberDept, setMemberDept] = useState("");
  const [level, setLevel] = useState("2");
  const [capacity, setCapacity] = useState("5");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const isAgent = role === "support_agent";
  const isLead = role === "team_lead";
  const addsMember = isAgent && !editing && memberMode === "new";

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!editing) {
      if (!email.trim()) next.email = "Enter an email address.";
      else if (!EMAIL_PATTERN.test(email.trim())) next.email = "Enter a valid email address, for example name@example.com.";
    }
    if (addsMember) {
      if (!memberName.trim()) next.name = "Enter their name as the team should see it.";
      if (!memberDept) next.member_department = "Choose the department they work in.";
      const cap = Number(capacity);
      if (!Number.isInteger(cap) || cap < 1) next.capacity = "Capacity must be a whole number of at least 1.";
    } else if (isAgent && !memberId) {
      next.member_id = "Choose the roster member this Support Agent is.";
    }
    if (isLead && !department) next.department = "Choose the department this Team Lead looks after.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setFormError("");
    try {
      // Only Support Agents carry a linked member, and only Team Leads a department; every other role sends none.
      const member_id = isAgent ? Number(memberId) : null;
      const dept = isLead ? department : null;
      if (editing) {
        const patch = {};
        if (role !== target.role) patch.role = role;
        if (member_id !== (target.member_id ?? null)) patch.member_id = member_id;
        if (dept !== (target.department ?? null)) patch.department = dept;
        if (active !== target.is_active) patch.is_active = active;
        if (Object.keys(patch).length === 0) {
          toast.info("No changes to save.");
          onClose();
          return;
        }
        await userService.update(target.id, patch);
        toast.success(`${target.email} updated.`);
      } else if (addsMember) {
        await userService.create({
          email: email.trim(),
          role,
          new_member: {
            name: memberName.trim(),
            department: memberDept,
            capacity: Number(capacity),
            skills: { [memberDept]: Number(level) },
          },
        });
        toast.success(`${memberName.trim()} added to the team and given an account. Use Set password on their row to give them a sign-in.`);
      } else {
        await userService.create({ email: email.trim(), role, member_id, department: dept });
        toast.success(`${email.trim()} added. Use Set password on their row to give them a sign-in.`);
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
      title={editing ? "Edit user account" : "Add user account"}
      description={editing ? target.email : "There is no public sign-up. Only an Administrator can add people."}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="user-form" variant="primary" loading={busy}>{editing ? "Save changes" : "Add user"}</Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} noValidate className="space-y-4">
        {formError && <div role="alert"><Notice tone="danger" title="Account was not saved">{formError}</Notice></div>}
        {isSelf && <Notice tone="info">You cannot change your own role or deactivate your own account.</Notice>}
        {!editing && (
          <Field label="Email" error={errors.email} hint="This sets their role here. Then use Set password on their row to give them a sign-in." required>
            <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </Field>
        )}
        <Field label="Role" error={errors.role} required>
          <Select value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </Select>
        </Field>
        {isLead && (
          <Field label="Department" error={errors.department} hint="A Team Lead sees and approves only this department's tickets." required>
            <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Choose a department</option>
              {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </Select>
          </Field>
        )}
        {isAgent && !editing && <MemberModePicker value={memberMode} onChange={setMemberMode} />}
        {addsMember && (
          <div className="space-y-4 rounded-ctl border border-line bg-paper px-3.5 py-3">
            <Field label="Name" error={errors.name} required>
              <TextInput value={memberName} onChange={(e) => setMemberName(e.target.value)} autoComplete="off" placeholder="For example, Meera Pillai" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Department" error={errors.member_department || errors.department} required>
                <Select value={memberDept} onChange={(e) => setMemberDept(e.target.value)}>
                  <option value="">Choose a department</option>
                  {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                </Select>
              </Field>
              <Field label="Skill in that department" error={errors.skills}>
                <Select value={level} onChange={(e) => setLevel(e.target.value)}>
                  {SKILL_LEVELS.filter((s) => s.value > 0).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Capacity" error={errors.capacity} hint="Most tickets they can hold at once." required>
              <TextInput type="number" min={1} step={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} className="max-w-32" />
            </Field>
            <p className="text-meta text-mute">
              They start on a Monday to Friday, 09:00 to 17:00 shift. Change it, or add skills in other departments, on the Team board.
            </p>
          </div>
        )}
        {isAgent && !addsMember && (
          <Field label="Linked roster member" error={errors.member_id} hint="A Support Agent sees only the tickets and leave of this member." required>
            <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Choose a member</option>
              {members.filter((m) => m.is_active).map((m) => {
                const taken = takenMemberIds.has(m.id) && m.id !== target?.member_id;
                return <option key={m.id} value={m.id} disabled={taken}>{m.name}{taken ? " (already has an account)" : ""}</option>;
              })}
            </Select>
          </Field>
        )}
        {editing && <Checkbox label="Active (inactive accounts cannot use the help desk)" checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} />}
      </form>
    </Dialog>
  );
}

export default function UserFormDialog({ open, ...props }) {
  if (!open) return null;
  return <UserForm {...props} />;
}
