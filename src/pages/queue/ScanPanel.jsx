import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SidePanel } from "../../components/ui/Dialog";
import { Button, Notice } from "../../components/ui/controls";
import { formatDateTime, formatDuration } from "../../lib/format";
import { ScanCounts, ScanStatusBadge, ScanSteps, TriageBar } from "../../components/scans/ScanProgress";
import useNow from "../../hooks/useNow";

export default function ScanPanel({ open, onClose, scan, starting, error, onStart, showHistoryLink = false }) {
  const running = scan?.status === "running";
  const now = useNow(open && running);

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="Scan backlog"
      description="Reads open tickets from HubSpot, classifies them and drafts proposals for review."
      footer={
        running ? <Button onClick={onClose}>Close, keep scanning</Button> : (
          <>
            <Button onClick={onClose}>Close</Button>
            <Button variant="primary" loading={starting} onClick={onStart}>{scan ? "Scan again" : "Start scan"}</Button>
          </>
        )
      }
    >
      <div className="space-y-5">
        {error && <div role="alert"><Notice tone="danger" title="The scan could not continue">{error}</Notice></div>}

        {!scan && <p className="text-body text-ink-2">No scan has run yet. Starting one reads every open ticket in HubSpot. Nothing is written to HubSpot until you apply approved proposals.</p>}

        {scan && (
          <>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <p className="text-body font-semibold text-ink">Scan {scan.id}</p>
              <ScanStatusBadge status={scan.status} />
              <p className="w-full text-cell text-mute">
                Started {formatDateTime(scan.started_at)}
                {running ? `, running for ${formatDuration(scan.started_at, new Date(now).toISOString())}` : scan.finished_at ? `, took ${formatDuration(scan.started_at, scan.finished_at)}` : ""}.
              </p>
            </div>
            {scan.status === "failed" ? (
              <Notice tone="danger" title="The scan failed">
                {scan.error || "The backend did not give a reason."} Fix the cause if you can, then scan again.
              </Notice>
            ) : running ? (
              <>
                <ScanSteps scan={scan} layout="column" />
                <TriageBar scan={scan} />
                <p className="text-cell text-mute">You can close this panel. The scan keeps running and the queue reloads when it finishes.</p>
              </>
            ) : (
              <Notice tone="info" title="Scan complete">The review queue has been reloaded with the new proposals.</Notice>
            )}
            <ScanCounts counts={scan.counts} columns={1} />
            {showHistoryLink && (
              <Link to="/scans" className="group inline-flex items-center gap-1.5 text-cell font-semibold text-primary hover:underline">
                See every scan on the Scans screen
                <ArrowRight size={14} className="nudge" aria-hidden="true" />
              </Link>
            )}
          </>
        )}
      </div>
    </SidePanel>
  );
}
