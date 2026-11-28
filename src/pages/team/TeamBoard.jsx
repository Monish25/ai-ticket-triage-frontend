import { useMemo, useState } from "react";
import { CalendarPlus, Clock, FilterX, Pencil, Plus, Search, Users, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import useResource from "../../hooks/useResource";
import { getApiErrorMessage } from "../../services/api";
import { memberService } from "../../services/memberService";
import { DOMAINS, can, domainLabel, skillLabel } from "../../lib/labels";
import { currentShiftText, formatDate, formatDateTime, summariseShifts } from "../../lib/format";
import PageHeader from "../../components/PageHeader";
import { Button, Checkbox, EmptyState, ErrorBanner, IconButton, Select, TableSkeleton, TextInput } from "../../components/ui/controls";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import { AvailabilityIndicator, CapacityBar } from "../../components/ui/badges";
import { cx } from "../../lib/cx";
import LeaveDialog from "./LeaveDialog";
import { MemberFormDialog, ShiftDialog } from "./MemberDialogs";

const EMPTY = { search: "", domain: "", inactive: false };

// "Anil Kumar" -> "AK"; a single name gives its first two letters.
function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase();
}

export default function TeamBoard() {
  const { user } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState(EMPTY);
  const [memberDialog, setMemberDialog] = useState({ open: false, member: null });
  const [shiftMember, setShiftMember] = useState(null);
  const [leaveMember, setLeaveMember] = useState(null);

  const members = useResource((signal) => memberService.list(signal), []);
  const canRoster = can(user, "manage_roster");
  const leaveScope = user.actions?.record_leave;
  // record_leave is "all" (Administrator), "department" (a Team Lead: their department's agents) or "own" (Support Agent).
  const canLeaveFor = (m) =>
    leaveScope === "all" ||
    (leaveScope === "department" && m.department === user.department) ||
    (leaveScope === "own" && m.id === user.member_id);

  const rows = useMemo(() => members.data || [], [members.data]);
  const visible = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return rows.filter((m) => {
      if (!filters.inactive && !m.is_active) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.email.toLowerCase().includes(q)) return false;
      if (filters.domain && m.department !== filters.domain) return false;
      return true;
    });
  }, [rows, filters]);
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(EMPTY);

  const cancelLeave = async (leave) => {
    try {
      await memberService.cancelLeave(leave.id);
      toast.success("Leave cancelled. Proposals use the change from the next scan.");
      members.reload({ silent: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const reload = () => members.reload({ silent: true });
  const inactiveCount = rows.filter((m) => !m.is_active).length;

  return (
    <div>
      <PageHeader
        title="Team board"
        context={members.data ? `${visible.length} of ${rows.length} members${!can(user, "view_team") ? "" : ""}${user.role === "auditor" ? ", view only" : ""}` : null}
        actions={canRoster && <Button variant="primary" icon={Plus} onClick={() => setMemberDialog({ open: true, member: null })}>Add member</Button>}
      />

      <div className="mb-3 flex flex-wrap items-center gap-2" role="search" aria-label="Filter members">
        <div className="relative w-64">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-2.5 text-mute" aria-hidden="true" />
          <TextInput aria-label="Search by name or email" placeholder="Search name or email" value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} className="pl-8" />
        </div>
        <Select aria-label="Department" className="w-44" value={filters.domain} onChange={(e) => setFilters((f) => ({ ...f, domain: e.target.value }))}>
          <option value="">All departments</option>
          {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
        </Select>
        <Checkbox label={`Show inactive${inactiveCount ? ` (${inactiveCount})` : ""}`} checked={filters.inactive} onChange={(e) => setFilters((f) => ({ ...f, inactive: e.target.checked }))} />
        {filtersActive && <Button size="sm" variant="ghost" icon={FilterX} onClick={() => setFilters(EMPTY)}>Clear filters</Button>}
      </div>

      {members.error ? (
        <ErrorBanner message={members.error.message} onRetry={() => members.reload()} title="Could not load the team board" />
      ) : (
        <TableWrap className="min-h-64" label="Team members">
          {members.loading && !members.data ? <TableSkeleton rows={6} cols={6} /> : visible.length === 0 ? (
            rows.length === 0 ? (
              <EmptyState icon={Users} title="No team members yet"
                action={canRoster ? <Button variant="primary" icon={Plus} onClick={() => setMemberDialog({ open: true, member: null })}>Add member</Button> : null}>
                {canRoster ? "Add the people who handle tickets. Proposals can only name members on the roster." : "An Administrator adds members to the roster."}
              </EmptyState>
            ) : (
              <EmptyState icon={FilterX} title="No members match these filters" action={<Button onClick={() => setFilters(EMPTY)}>Clear filters</Button>}>
                Clear the filters, or tick Show inactive to include people who are switched off.
              </EmptyState>
            )
          ) : (
            <>
            {/* Phones: each member as a stacked row, the same facts and actions as the table. */}
            <ul className="divide-y divide-line md:hidden" aria-label="Team members">
              {visible.map((m) => {
                const upcoming = m.leaves.filter((l) => new Date(l.end_at) > new Date());
                const skills = DOMAINS.filter((d) => (m.skills?.[d.key] || 0) > 0);
                return (
                  <li key={m.id} className={cx("space-y-2 px-4 py-3.5", !m.is_active && "bg-rail/50")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{m.name}{!m.is_active && <span className="ml-2 rounded-full border border-line-strong px-1.5 text-meta font-medium text-ink-2">Inactive</span>}</p>
                        <p className="truncate text-meta text-mute">{m.email}</p>
                      </div>
                      <AvailabilityIndicator value={m.availability} />
                    </div>
                    <CapacityBar load={m.load} capacity={m.capacity} />
                    <p className="text-cell text-ink-2">
                      {skills.length ? skills.map((d) => `${domainLabel(d.key)}, ${skillLabel(m.skills[d.key])}`).join("; ") : "No skills set"}
                    </p>
                    <p className="text-cell text-ink-2">{summariseShifts(m.shifts)}</p>
                    {upcoming.map((l) => (
                      <p key={l.id} className="flex items-center gap-1 text-cell text-ink">
                        Leave {formatDate(l.start_at)} to {formatDate(l.end_at)}
                        {canLeaveFor(m) && <IconButton label={`Cancel leave starting ${formatDate(l.start_at)}`} icon={X} onClick={() => cancelLeave(l)} />}
                      </p>
                    ))}
                    {(canLeaveFor(m) || canRoster) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {canLeaveFor(m) && <Button size="sm" icon={CalendarPlus} onClick={() => setLeaveMember(m)}>Record leave</Button>}
                        {canRoster && <Button size="sm" icon={Clock} onClick={() => setShiftMember(m)}>Shift</Button>}
                        {canRoster && <Button size="sm" icon={Pencil} onClick={() => setMemberDialog({ open: true, member: m })}>Edit</Button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <Table caption="Team members with skills, availability, load, shifts and leave" className="hidden min-w-[980px] md:table">
              <thead>
                <tr>
                  <Th>Member</Th><Th>Skills</Th><Th>Availability</Th><Th>Load</Th><Th>Shift</Th><Th>Leave</Th><Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => {
                  const upcoming = m.leaves.filter((l) => new Date(l.end_at) > new Date());
                  return (
                    <tr key={m.id} className={m.is_active ? "hover:bg-paper" : "bg-rail/50 text-mute"}>
                      <Td>
                        <div className="flex items-start gap-2.5">
                          <span aria-hidden="true" className={cx("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-cell font-bold ring-1", m.is_active ? "bg-primary-soft text-primary-hover ring-primary/20" : "bg-rail text-mute ring-line")}>
                            {initials(m.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-ink">{m.name}{!m.is_active && <span className="ml-2 rounded-full border border-line-strong px-1.5 text-meta font-medium text-ink-2">Inactive</span>}</p>
                            <p className="text-meta text-mute">{m.email}</p>
                            {m.department_label && <p className="text-meta text-ink-2">{m.department_label}</p>}
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <ul className="space-y-0.5">
                          {DOMAINS.filter((d) => (m.skills?.[d.key] || 0) > 0).map((d) => (
                            <li key={d.key} className="whitespace-nowrap text-cell text-ink">{domainLabel(d.key)}<span className="text-mute">, {skillLabel(m.skills[d.key])}</span></li>
                          ))}
                          {DOMAINS.every((d) => !(m.skills?.[d.key] > 0)) && <li className="text-mute">No skills set</li>}
                        </ul>
                      </Td>
                      <Td><AvailabilityIndicator value={m.availability} /></Td>
                      <Td><CapacityBar load={m.load} capacity={m.capacity} /></Td>
                      <Td>
                        <p className="max-w-[14rem] text-cell text-ink">{summariseShifts(m.shifts)}</p>
                        <p className="text-meta text-mute">{currentShiftText(m.shifts)}</p>
                      </Td>
                      <Td>
                        {upcoming.length === 0 ? <span className="text-mute">None</span> : (
                          <ul className="space-y-1">
                            {upcoming.map((l) => (
                              <li key={l.id} className="flex items-center gap-1 text-cell text-ink">
                                <span title={`${formatDateTime(l.start_at)} to ${formatDateTime(l.end_at)}`}>{formatDate(l.start_at)} to {formatDate(l.end_at)}</span>
                                {canLeaveFor(m) && <IconButton label={`Cancel leave starting ${formatDate(l.start_at)}`} icon={X} onClick={() => cancelLeave(l)} />}
                              </li>
                            ))}
                          </ul>
                        )}
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1">
                          {canLeaveFor(m) && <Button size="sm" icon={CalendarPlus} onClick={() => setLeaveMember(m)}>Record leave</Button>}
                          {canRoster && <IconButton label={`Edit shift for ${m.name}`} icon={Clock} onClick={() => setShiftMember(m)} />}
                          {canRoster && <IconButton label={`Edit ${m.name}`} icon={Pencil} onClick={() => setMemberDialog({ open: true, member: m })} />}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            </>
          )}
        </TableWrap>
      )}

      <MemberFormDialog open={memberDialog.open} member={memberDialog.member} onClose={() => setMemberDialog({ open: false, member: null })} onSaved={reload} />
      <ShiftDialog open={Boolean(shiftMember)} member={shiftMember} onClose={() => setShiftMember(null)} onSaved={reload} />
      <LeaveDialog open={Boolean(leaveMember)} member={leaveMember} onClose={() => setLeaveMember(null)} onSaved={reload} />
    </div>
  );
}
