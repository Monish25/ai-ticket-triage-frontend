import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Inbox, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import useResource from "../../hooks/useResource";
import { getApiErrorMessage } from "../../services/api";
import { memberService } from "../../services/memberService";
import { ticketService } from "../../services/ticketService";
import { DOMAINS, PRIORITY_RANK, can, skillLabel } from "../../lib/labels";
import { currentShiftText, formatAge, formatDate, formatDateTime, formatHours, formatTime } from "../../lib/format";
import PageHeader from "../../components/PageHeader";
import { Button, EmptyState, ErrorBanner, IconButton, Skeleton } from "../../components/ui/controls";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import { AiBadge, AvailabilityIndicator, CapacityBar, DepartmentBadge, HumanBadge, PriorityBadge, ProposalStatusBadge } from "../../components/ui/badges";
import LeaveDialog from "../team/LeaveDialog";

const priorityOf = (r) => r.proposal?.priority || r.classification?.priority || r.priority;

// Priority first, then oldest first.
const byPriorityThenAge = (a, b) =>
  (PRIORITY_RANK[priorityOf(a)] ?? 9) - (PRIORITY_RANK[priorityOf(b)] ?? 9) ||
  new Date(a.created_at || 0) - new Date(b.created_at || 0);

function TicketTable({ rows, proposed }) {
  return (
    <TableWrap label={proposed ? "Tickets proposed for you" : "Tickets handed to you"}>
      <Table caption={proposed ? "Tickets proposed for you" : "Tickets handed to you"} className="min-w-[640px]">
        <thead>
          <tr>
            <Th>Ticket</Th><Th>Category</Th><Th>Priority</Th><Th>Age</Th><Th>Expected resolution</Th>
            {proposed && <Th>Proposal</Th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.hubspot_id} className="hover:bg-paper">
              <Td className="max-w-[20rem]">
                <Link to={`/tickets/${encodeURIComponent(r.hubspot_id)}`} className="font-medium text-ink hover:text-primary hover:underline">{r.subject}</Link>
                <p className="text-meta text-mute">#{r.hubspot_id}</p>
              </Td>
              <Td>{r.classification?.category_label || <span className="text-mute">-</span>}</Td>
              <Td><PriorityBadge priority={priorityOf(r)} /></Td>
              <Td className="tabular-nums">{formatAge(r.created_at)}</Td>
              <Td>
                {r.proposal?.expected_resolution_at ? (
                  <>
                    <p className="whitespace-nowrap">{formatDate(r.proposal.expected_resolution_at)}, {formatTime(r.proposal.expected_resolution_at)}</p>
                    <p className="text-meta text-mute">{formatHours(r.proposal.expected_resolution_hours)}</p>
                  </>
                ) : <span className="text-mute">-</span>}
              </Td>
              {proposed && (
                <Td>
                  <div className="flex flex-col items-start gap-1">
                    <ProposalStatusBadge status={r.proposal.status} />
                    {r.proposal.ai_suggested ? <AiBadge /> : r.proposal.edited_by_human ? <HumanBadge>Edited</HumanBadge> : null}
                  </div>
                </Td>
              )}
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

export default function MyTickets() {
  const { user } = useAuth();
  const toast = useToast();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const members = useResource((signal) => memberService.list(signal), []);
  const tickets = useResource((signal) => ticketService.list({}, signal), []);

  const me = useMemo(() => (members.data || []).find((m) => m.id === user.member_id) || members.data?.[0] || null, [members.data, user.member_id]);

  const { handed, proposed } = useMemo(() => {
    const rows = tickets.data || [];
    // "Handed to me" = the ticket's HubSpot assignee is this agent (UI spec S5).
    const mine = me?.email?.toLowerCase();
    const handedRows = rows.filter((r) => r.is_open && mine && r.assigned_email?.toLowerCase() === mine).sort(byPriorityThenAge);
    const handedIds = new Set(handedRows.map((r) => r.hubspot_id));
    const proposedRows = rows
      .filter((r) => r.is_open && !handedIds.has(r.hubspot_id) && me && r.proposal?.member_id === me.id && ["pending", "approved"].includes(r.proposal.status))
      .sort(byPriorityThenAge);
    return { handed: handedRows, proposed: proposedRows };
  }, [tickets.data, me]);

  const upcomingLeave = useMemo(
    () => (me?.leaves || []).filter((l) => new Date(l.end_at) > new Date()).sort((a, b) => new Date(a.start_at) - new Date(b.start_at)),
    [me],
  );

  const cancelLeave = async (leave) => {
    try {
      await memberService.cancelLeave(leave.id);
      toast.success("Leave cancelled. Proposals use the change from the next scan.");
      members.reload({ silent: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const failed = members.error || tickets.error;
  const skills = me ? DOMAINS.filter((d) => (me.skills?.[d.key] || 0) > 0) : [];

  return (
    <div>
      <PageHeader
        title="My tickets"
        context={me ? `${me.name} (${me.email})` : null}
        actions={can(user, "record_leave") && me && <Button icon={CalendarPlus} onClick={() => setLeaveOpen(true)}>Record leave</Button>}
      />

      {failed && <ErrorBanner message={failed.message} onRetry={() => { members.reload(); tickets.reload(); }} title="Could not load your tickets" />}

      {!failed && (
        <div className="space-y-5">
          <section aria-labelledby="summary-title" className="rounded-panel border border-line bg-panel p-4">
            <h2 id="summary-title" className="sr-only">Your summary</h2>
            {members.loading && !me ? <Skeleton className="h-16 w-full" /> : me ? (
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-meta text-mute">Skills</dt>
                  <dd className="mt-0.5 flex flex-wrap gap-1">{skills.length ? skills.map((d) => <span key={d.key} className="inline-flex items-center gap-1"><DepartmentBadge domain={d.key} /><span className="text-meta text-ink-2">{skillLabel(me.skills[d.key])}</span></span>) : <span className="text-mute">None set</span>}</dd></div>
                <div><dt className="text-meta text-mute">Availability</dt><dd className="mt-0.5"><AvailabilityIndicator value={me.availability} /></dd></div>
                <div><dt className="text-meta text-mute">Load</dt><dd className="mt-0.5"><CapacityBar load={me.load} capacity={me.capacity} /></dd></div>
                <div><dt className="text-meta text-mute">Shift</dt><dd className="mt-0.5 text-cell text-ink">{currentShiftText(me.shifts)}</dd></div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <dt className="text-meta text-mute">Upcoming leave</dt>
                  <dd className="mt-0.5">
                    {upcomingLeave.length === 0 ? <span className="text-cell text-mute">None recorded</span> : (
                      <ul className="space-y-1">
                        {upcomingLeave.map((l) => (
                          <li key={l.id} className="flex items-center gap-2 text-cell text-ink">
                            {formatDateTime(l.start_at)} to {formatDateTime(l.end_at)}
                            {can(user, "record_leave") && <IconButton label="Cancel this leave" icon={X} onClick={() => cancelLeave(l)} />}
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              </dl>
            ) : <p className="text-body text-ink-2">Your account is not linked to a roster member yet. Ask an Administrator to link it.</p>}
          </section>

          <section aria-labelledby="handed-title">
            <h2 id="handed-title" className="mb-2 text-section font-semibold text-ink">Handed to me <span className="text-cell font-normal text-mute">({handed.length})</span></h2>
            {tickets.loading && !tickets.data ? <Skeleton className="h-32 w-full" /> : handed.length === 0 ? (
              <div className="rounded-panel border border-line bg-panel"><EmptyState icon={Inbox} title="Nothing assigned to you right now">Tickets your Team Lead has applied to HubSpot for you will appear here.</EmptyState></div>
            ) : <TicketTable rows={handed} />}
          </section>

          <section aria-labelledby="proposed-title">
            <h2 id="proposed-title" className="text-section font-semibold text-ink">Proposed for me <span className="text-cell font-normal text-mute">({proposed.length})</span></h2>
            <p className="mb-2 text-cell text-mute">These are not yours yet. Your Team Lead may approve them or choose someone else.</p>
            {tickets.loading && !tickets.data ? <Skeleton className="h-32 w-full" /> : proposed.length === 0 ? (
              <div className="rounded-panel border border-line bg-panel"><EmptyState icon={Inbox} title="No proposals for you">When a scan proposes you for a ticket, it is listed here until your Team Lead decides.</EmptyState></div>
            ) : <TicketTable rows={proposed} proposed />}
          </section>
        </div>
      )}

      <LeaveDialog open={leaveOpen} member={me} onClose={() => setLeaveOpen(false)} onSaved={() => members.reload({ silent: true })} />
    </div>
  );
}
