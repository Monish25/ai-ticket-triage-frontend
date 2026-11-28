import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCheck, CornerUpLeft, Flag } from "lucide-react";
import useResource from "../../hooks/useResource";
import { progressService } from "../../services/progressService";
import { useToast } from "../../context/toastContext";
import { formatDateTime, formatSince } from "../../lib/format";
import { Button } from "../../components/ui/controls";
import { ReviewDialog } from "../tickets/WorkPanel";

// Agents' requests to close their tickets, waiting for this Team Lead,
// oldest first. Shown only when there is something to review. `onChanged` lets the queue
// reload, so a ticket closed here leaves the table below at once.
export default function CloseRequests({ onChanged }) {
  const toast = useToast();
  const requests = useResource((signal) => progressService.closeRequests(signal), []);
  const [review, setReview] = useState(null); // { mode, request }
  const rows = requests.data || [];
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="close-requests-title" className="sheet mb-4 overflow-hidden">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Flag size={15} className="text-primary" aria-hidden="true" />
        <h2 id="close-requests-title" className="text-body font-semibold text-ink">Waiting to close</h2>
        <span className="rounded-full bg-primary-soft px-2 text-meta font-bold tabular-nums text-primary">{rows.length}</span>
        <p className="ml-auto hidden text-meta text-mute sm:block">Agents say these are done. Check the resolution, then close or send back.</p>
      </header>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-80">
              <p className="text-cell">
                <Link to={`/tickets/${encodeURIComponent(r.ticket_id)}`} className="font-semibold text-primary hover:underline">#{r.ticket_id}</Link>
                <span className="text-ink"> {r.subject}</span>
              </p>
              <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-cell text-ink-2">{r.note}</p>
              <p className="mt-0.5 text-meta text-mute">
                {r.member_name} · <span title={formatDateTime(r.created_at)}>asked {formatSince(r.created_at)}</span>
                {r.department_label ? ` · ${r.department_label}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="primary" icon={CheckCheck} onClick={() => setReview({ mode: "close", request: r })}>Close</Button>
              <Button size="sm" icon={CornerUpLeft} onClick={() => setReview({ mode: "back", request: r })}>Send back</Button>
            </div>
          </li>
        ))}
      </ul>
      <ReviewDialog
        mode={review?.mode}
        request={review?.request}
        onClose={() => setReview(null)}
        onDone={(mode) => {
          setReview(null);
          toast.success(mode === "close" ? "Ticket closed in HubSpot." : "Sent back to the agent.");
          requests.reload({ silent: true });
          if (mode === "close") onChanged?.();
        }}
      />
    </section>
  );
}
