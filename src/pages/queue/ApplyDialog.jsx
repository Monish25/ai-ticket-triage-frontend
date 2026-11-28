import { useState } from "react";
import { Link } from "react-router-dom";
import { Dialog } from "../../components/ui/Dialog";
import { Button, Notice } from "../../components/ui/controls";
import { ProposalStatusBadge } from "../../components/ui/badges";
import { getApiErrorMessage } from "../../services/api";
import { proposalService } from "../../services/proposalService";

// Confirms, runs POST /proposals/apply, then lists a result for every ticket. Cannot be dismissed while running.
export default function ApplyDialog({ open, count, subjects, onClose, onFinished }) {
  const [stage, setStage] = useState("confirm");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    setStage("running");
    setError("");
    try {
      const out = await proposalService.apply();
      setResult(out);
      setStage("done");
      onFinished?.(out);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setStage("confirm");
    }
  };

  const close = () => {
    setStage("confirm");
    setResult(null);
    setError("");
    onClose();
  };

  const running = stage === "running";
  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!running}
      size="lg"
      title={stage === "done" ? "Apply finished" : "Apply approved proposals"}
      footer={
        stage === "done" ? <Button variant="primary" onClick={close}>Close</Button> : (
          <>
            <Button onClick={close} disabled={running}>Cancel</Button>
            <Button variant="primary" loading={running} onClick={run}>
              {running ? "Applying" : `Apply ${count} ${count === 1 ? "proposal" : "proposals"}`}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-3">
        {error && <div role="alert"><Notice tone="danger" title="Nothing was applied">{error}</Notice></div>}

        {stage !== "done" && (
          <>
            <p className="text-body text-ink">
              This writes the owner, priority and internal note of <strong className="font-semibold tabular-nums">{count}</strong> approved {count === 1 ? "proposal" : "proposals"} to HubSpot.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-body text-ink-2">
              <li>It runs one ticket at a time and takes a second or two for each.</li>
              <li>A ticket changed in HubSpot since the scan will fail and stay in the queue.</li>
              <li>Keep this window open until it finishes.</li>
            </ul>
          </>
        )}

        {running && <p role="status" className="text-cell text-mute">Applying to HubSpot. Please wait.</p>}

        {stage === "done" && result && (
          <>
            <p className="text-body text-ink">
              <strong className="font-semibold tabular-nums">{result.applied}</strong> applied, <strong className="font-semibold tabular-nums">{result.failed}</strong> failed.
            </p>
            <ul className="divide-y divide-line rounded-ctl border border-line">
              {result.results.map((r) => (
                <li key={r.proposal_id} className="flex items-start justify-between gap-3 px-3 py-2 text-cell">
                  <div className="min-w-0">
                    <Link to={`/tickets/${encodeURIComponent(r.ticket_id)}`} className="font-medium text-primary hover:underline">
                      {subjects?.[r.ticket_id] || `Ticket ${r.ticket_id}`}
                    </Link>
                    {r.error && <p className="text-danger">{r.error}</p>}
                  </div>
                  <ProposalStatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
}
