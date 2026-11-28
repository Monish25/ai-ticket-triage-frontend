import { useState } from "react";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Field, Notice, TextInput } from "../../components/ui/controls";
import { useToast } from "../../context/toastContext";
import { PASSWORD_MAX, PASSWORD_MIN, passwordService } from "../../services/passwordService";

// Administrator only: gives the person a sign-in, or replaces a forgotten password.
function SetPasswordForm({ target, selfId, onClose }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSelf = target.id === selfId;

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (password.length < PASSWORD_MIN) next.password = `Use at least ${PASSWORD_MIN} characters.`;
    else if (password.length > PASSWORD_MAX) next.password = `Use at most ${PASSWORD_MAX} characters.`;
    if (confirm !== password) next.confirm = "The two passwords are not the same.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setFormError("");
    try {
      const { created } = await passwordService.setPassword({ email: target.email, role: target.role, password, isSelf });
      toast.success(created
        ? `${target.email} can now sign in. Tell them their password.`
        : `Password for ${target.email} replaced${isSelf ? "" : " and their open sessions ended"}. Tell them the new password.`);
      onClose();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title="Set password"
      description={target.email}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="password-form" variant="primary" loading={busy}>Set password</Button>
        </>
      }
    >
      <form id="password-form" onSubmit={submit} noValidate className="space-y-4">
        {formError && <div role="alert"><Notice tone="danger" title="Password was not set">{formError}</Notice></div>}
        <Notice tone="info">
          If this person has no sign-in yet, this creates one. If they have one, the new password replaces the old one
          {isSelf ? "." : " and signs them out everywhere."} Tell them the password yourself; no e-mail is sent.
        </Notice>
        <Field label="New password" error={errors.password} hint={`${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`} required>
          <TextInput type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Type it again" error={errors.confirm} required>
          <TextInput type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
      </form>
    </Dialog>
  );
}

export default function SetPasswordDialog({ target, ...props }) {
  if (!target) return null;
  return <SetPasswordForm target={target} {...props} />;
}
