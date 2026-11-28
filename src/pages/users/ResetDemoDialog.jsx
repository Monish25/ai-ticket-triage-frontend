import { useState } from "react";
import { demoService } from "../../services/demoService";
import { getApiErrorMessage } from "../../services/api";
import { useToast } from "../../context/toastContext";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Field, Notice, TextInput } from "../../components/ui/controls";

const WORD = "RESET";

// Puts the whole System into the fixed demo scenario. A warning lists what is
// lost, and the button stays disabled until the Administrator types RESET. The scenario counts are
// shown only when the backend sends them.
export default function ResetDemoDialog({ open, onClose, onDone }) {
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const close = () => {
    setTyped("");
    setError(null);
    setResult(null);
    onClose();
  };
  const reset = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await demoService.reset();
      setResult(r);
      toast.success(
        r.scan_ready !== undefined
          ? `Demo reset: ${r.proposals_drafted} proposals to review and ${r.scan_ready} tickets ready for a scan.`
          : `Demo reset: ${r.proposals_drafted} proposals are ready to review.`,
      );
      onDone?.();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!busy}
      title="Reset the demo"
      description="For demonstrations only. All data in this System is synthetic."
      footer={result ? (
        <Button variant="primary" onClick={close}>Done</Button>
      ) : (
        <>
          <Button onClick={close} disabled={busy}>Cancel</Button>
          <Button variant="danger" loading={busy} disabled={typed !== WORD} onClick={reset}>Reset demo</Button>
        </>
      )}
    >
      {result ? (
        <div className="space-y-3">
          <Notice tone="info" title="The demo is ready">
            {result.proposals_drafted} proposals are waiting in the review queue
            {result.scan_ready !== undefined && <> and {result.scan_ready} new tickets are ready for a scan</>}.
          </Notice>
          <ul className="list-disc space-y-1 pl-5 text-body text-ink-2">
            {result.scan_ready !== undefined && (
              <>
                <li>
                  {result.handed_out} tickets handed out ({result.in_progress} in progress), {result.close_requests_waiting} close
                  requests waiting, {result.sent_back} sent back and {result.closed} closed after review.
                </li>
                <li>{result.approved} approved proposals waiting for Apply and {result.rejected} rejected.</li>
                <li>On leave now: {result.on_leave?.length ? result.on_leave.join(", ") : "nobody"}.</li>
              </>
            )}
            <li>
              {result.hubspot_restored === 1 ? "1 HubSpot ticket was" : `${result.hubspot_restored} HubSpot tickets were`} set to the demo scenario
              {result.notes_written !== undefined && <>, {result.notes_archived} old notes archived and {result.notes_written} written</>}.
            </li>
            <li>{result.tickets_synced} tickets copied from HubSpot, {result.classifications_loaded} saved AI classifications loaded.</li>
            <li>{result.accounts} accounts and {result.members} roster members.</li>
            {result.hubspot_missing?.length > 0 && (
              <li>Not found in HubSpot, so left out: {result.hubspot_missing.join(", ")}.</li>
            )}
          </ul>
        </div>
      ) : (
        <div className="space-y-3">
          <Notice tone="danger" title="This deletes the demo data and cannot be undone">
            The System goes into the fixed demo scenario, with every date counted from now: proposals to review, new tickets
            for a scan, tickets in progress, close requests and leave.
          </Notice>
          <div className="text-body text-ink-2">
            <p className="font-semibold text-ink">What is lost</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>Every proposal decision, edit and apply, scans and classifications done since</li>
              <li>Leave, chat conversations and the audit log</li>
              <li>Accounts and roster members added during demos (yours is kept)</li>
              <li>
                In HubSpot, the 50 seeded tickets are set to the demo scenario (stage, agent and priority), the notes on them are
                archived and replaced, and the dates of all 250 seeded tickets move up to today
              </li>
            </ul>
            <p className="mt-2">Existing passwords keep working, and no other HubSpot ticket or note is changed.</p>
          </div>
          <Field label={`Type ${WORD} to confirm`} error={error || undefined}>
            <TextInput value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" disabled={busy} />
          </Field>
          {busy && <p className="text-cell text-mute" role="status">Resetting. This can take up to a minute.</p>}
        </div>
      )}
    </Dialog>
  );
}
