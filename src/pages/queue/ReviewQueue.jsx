import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, ClipboardList, FilterX, RefreshCw, Search, Upload, X } from "lucide-react";
import { cx } from "../../lib/cx";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import useResource from "../../hooks/useResource";
import { getApiErrorMessage } from "../../services/api";
import { proposalService } from "../../services/proposalService";
import { ticketService } from "../../services/ticketService";
import { ATTENTION_FLAGS, DOMAINS, PRIORITIES, PRIORITY_RANK, PROPOSAL_STATUSES, TRIAGE_STATES, can, hasScreen } from "../../lib/labels";
import { formatAge, formatDate, formatDateTime, formatHours, formatTime } from "../../lib/format";
import PageHeader from "../../components/PageHeader";
import { Button, Checkbox, EmptyState, ErrorBanner, IconButton, Select, TableSkeleton, TextInput } from "../../components/ui/controls";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import {
  AiBadge, DepartmentBadge, FlagBadge, HumanBadge, PriorityChange, ProposalStatusBadge, Provenance, StateBadge, TargetStatusBadge,
} from "../../components/ui/badges";
import ApplyDialog from "./ApplyDialog";
import CloseRequests from "./CloseRequests";
import ScanPanel from "./ScanPanel";
import { useScanFinished, useScans } from "../../components/scans/scanContext";

const EMPTY = { triage: "", proposal: "", priority: "", domain: "", closed: false, search: "", view: "all" };
const effectivePriority = (r) => r.proposal?.priority || r.classification?.priority || r.priority;
const needsAttention = (r) => r.flags.some((f) => ATTENTION_FLAGS.includes(f));

// Quick views narrow the loaded list in the browser, so their counts stay put while switching.
const VIEWS = [
  { key: "all", label: "All tickets", test: () => true },
  { key: "pending", label: "Pending review", test: (r) => r.proposal?.status === "pending" },
  { key: "attention", label: "Needs attention", test: needsAttention },
  { key: "urgent", label: "Urgent", test: (r) => effectivePriority(r) === "Urgent" },
];

// The count beside a quick view: loud only where the number asks for action.
function countTone(key, n, active) {
  if (active) return "bg-ink text-paper";
  if (n > 0 && key === "urgent") return "bg-urgent text-card";
  if (n > 0 && key === "attention") return "bg-warning-soft text-warning";
  return "bg-rail text-ink-2";
}

const PAGE_SIZES = [25, 50, 100];

// "1 to 25 of 48", how many per page, and previous / next.
function Pager({ page, pageCount, pageSize, total, all, onPage, onPageSize }) {
  const first = total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  return (
    <nav aria-label="Ticket pages" className="flex flex-wrap items-center gap-3 text-cell text-ink-2">
      <span aria-live="polite" className="tabular-nums">
        {first} to {last} of {total}
        {total !== all && <span className="text-mute"> (filtered from {all})</span>}
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true">Per page</span>
        <Select aria-label="Tickets per page" className="w-20" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </span>
      <span className="flex items-center gap-1">
        <IconButton label="Previous page" icon={ChevronLeft} disabled={page === 0} onClick={() => onPage(page - 1)} />
        <span className="min-w-[4.5rem] text-center tabular-nums">Page {page + 1} of {pageCount}</span>
        <IconButton label="Next page" icon={ChevronRight} disabled={page >= pageCount - 1} onClick={() => onPage(page + 1)} />
      </span>
    </nav>
  );
}

export default function ReviewQueue() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = can(user, "manage_proposals");
  const canScan = can(user, "start_scan");

  // The quick view and the priority filter live in the URL, so the dashboard can link straight to them.
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...EMPTY,
    view: VIEWS.some((v) => v.key === searchParams.get("view")) ? searchParams.get("view") : EMPTY.view,
    priority: PRIORITIES.includes(searchParams.get("priority")) ? searchParams.get("priority") : EMPTY.priority,
  }));
  useEffect(() => {
    const next = {};
    if (filters.view !== EMPTY.view) next.view = filters.view;
    if (filters.priority) next.priority = filters.priority;
    setSearchParams(next, { replace: true });
  }, [filters.view, filters.priority, setSearchParams]);
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [selected, setSelected] = useState(() => new Set());
  const [scanOpen, setScanOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(false);
  // Rows just decided, by ticket ID ("approve" or "reject"), so each washes once in place.
  const [washes, setWashes] = useState({});
  // The limiter: how many tickets one page shows, and which page is open.
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);

  const params = useMemo(() => {
    const p = {};
    if (filters.triage) p.triage_state = filters.triage;
    if (filters.proposal) p.proposal_status = filters.proposal;
    if (filters.closed) p.include_closed = true;
    return p;
  }, [filters.triage, filters.proposal, filters.closed]);

  const tickets = useResource((signal) => ticketService.list(params, signal), [params]);
  const approved = useResource((signal) => ticketService.list({ proposal_status: "approved" }, signal), [], { enabled: canManage });

  const reloadAll = () => {
    tickets.reload({ silent: true });
    if (canManage) approved.reload({ silent: true });
  };

  // The app shell follows the scan and announces its end; the queue only reloads.
  const scanState = useScans();
  useScanFinished(() => reloadAll());

  const rows = useMemo(() => tickets.data || [], [tickets.data]);
  const visible = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const view = VIEWS.find((v) => v.key === filters.view) || VIEWS[0];
    let list = rows.filter((r) => {
      if (!view.test(r)) return false;
      if (q && !r.subject.toLowerCase().includes(q) && !r.hubspot_id.toLowerCase().includes(q)) return false;
      if (filters.priority && effectivePriority(r) !== filters.priority) return false;
      if (filters.domain && r.department !== filters.domain) return false;
      return true;
    });
    if (sort.key) {
      const dir = sort.dir === "asc" ? 1 : -1;
      list = [...list].sort((a, b) => {
        if (sort.key === "priority") return dir * ((PRIORITY_RANK[effectivePriority(a)] ?? 9) - (PRIORITY_RANK[effectivePriority(b)] ?? 9));
        const av = a.proposal?.expected_resolution_at;
        const bv = b.proposal?.expected_resolution_at;
        if (!av && !bv) return 0;
        if (!av) return 1;
        if (!bv) return -1;
        return dir * (new Date(av) - new Date(bv));
      });
    }
    return list;
  }, [rows, filters, sort]);

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.key, rows.filter(v.test).length])), [rows]);
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const shown = visible.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const selectable = shown.filter((r) => r.proposal?.status === "pending");
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.proposal.id));
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(EMPTY);
  const approvedCount = approved.data?.length ?? 0;
  const subjects = useMemo(() => Object.fromEntries((approved.data || []).map((r) => [r.hubspot_id, r.subject])), [approved.data]);

  const toggleSort = (key) => setSort((s) => (s.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : { key: null, dir: "asc" }));
  const set = (patch) => { setFilters((f) => ({ ...f, ...patch })); setSelected(new Set()); setPage(0); };
  const toggleOne = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const decide = async (ids, decision) => {
    setBusy(true);
    try {
      const out = await proposalService.decide(ids, decision);
      const skipped = out.results.filter((r) => !r.changed);
      const changed = new Set(out.results.filter((r) => r.changed).map((r) => r.id));
      setWashes(Object.fromEntries(rows.filter((r) => changed.has(r.proposal?.id)).map((r) => [r.hubspot_id, decision])));
      setTimeout(() => setWashes({}), 1500);
      toast.success(`${out.changed} ${out.changed === 1 ? "proposal" : "proposals"} ${decision === "approve" ? "approved" : "rejected"}.`);
      if (skipped.length) toast.error(skipped.find((r) => r.message)?.message || `${skipped.length} could not be changed.`);
      setSelected(new Set());
      reloadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
      setRejecting(null);
    }
  };

  const openScan = async () => {
    setScanOpen(true);
    if (!scanState.scan || scanState.scan.status !== "running") {
      // Opening the panel only shows state: the person starts a scan from inside it.
    }
  };
  const startScan = async () => {
    const out = await scanState.start();
    if (out.resumed) toast.info(out.message);
  };

  const lastScan = scanState.scan;
  const lastScanned = lastScan?.finished_at || lastScan?.started_at;
  const context = (
    <>
      {lastScan ? <>Last scanned {formatDateTime(lastScanned)}{lastScan.status === "running" ? " (scan running)" : ""}</> : scanState.loaded ? "No scan has run yet" : "Checking last scan"}
      {user.department_label ? <>, {user.department_label}</> : null}
      {!canManage ? ", view only" : null}
    </>
  );

  const clearBar = selected.size > 0;

  return (
    <div>
      <PageHeader
        title="Review queue"
        context={context}
        actions={
          <>
            {canScan && (
              <Button icon={RefreshCw} onClick={openScan} className={scanState.running ? "[&_svg]:animate-spin" : ""}>
                {scanState.running ? "Scan running" : "Scan backlog"}
              </Button>
            )}
            {canManage && (
              <Button variant="primary" icon={Upload} disabled={approvedCount === 0} onClick={() => setApplyOpen(true)}>
                Apply approved ({approvedCount})
              </Button>
            )}
          </>
        }
      />

      {can(user, "close_tickets") && <CloseRequests onChanged={() => tickets.reload({ silent: true })} />}

      <div role="group" aria-label="Quick views" className="mb-3 flex flex-wrap items-end gap-1 border-b border-line">
        {VIEWS.map((v) => {
          const active = filters.view === v.key;
          return (
            <button
              key={v.key}
              type="button"
              aria-pressed={active}
              onClick={() => set({ view: v.key })}
              className={cx(
                "-mb-px flex items-center gap-2 border-b-2 px-3 pb-2 pt-1.5 text-body font-semibold transition-colors duration-150",
                active ? "border-ink text-ink" : "border-transparent text-ink-2 hover:border-line-strong hover:text-ink",
              )}
            >
              {v.label}
              <span className={cx("min-w-6 rounded-full px-1.5 text-center text-meta font-bold leading-5 tabular-nums transition-colors duration-150", countTone(v.key, counts[v.key], active))}>
                {tickets.data ? counts[v.key] : "–"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-3 min-h-9">
        {clearBar ? (
          <div className="dialog-enter flex flex-wrap items-center gap-2 rounded-ctl bg-chrome px-3 py-1.5 text-chrome-ink shadow-panel" role="region" aria-label="Bulk actions">
            <span className="text-body font-semibold text-paper"><span className="tabular-nums">{selected.size}</span> selected</span>
            <span className="mx-1 h-5 w-px bg-chrome-line" aria-hidden="true" />
            <Button size="sm" variant="chromePrimary" icon={Check} loading={busy} onClick={() => decide([...selected], "approve")}>Approve</Button>
            <Button size="sm" variant="chromeOutline" icon={X} disabled={busy} onClick={() => setRejecting([...selected])}>Reject</Button>
            <Button size="sm" variant="chrome" className="ml-auto" onClick={() => setSelected(new Set())}>Clear selection</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2" role="search" aria-label="Filter tickets">
            <div className="relative w-60">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-2.5 text-mute" aria-hidden="true" />
              <TextInput aria-label="Search by subject or ticket ID" placeholder="Search subject or ID" value={filters.search} onChange={(e) => set({ search: e.target.value })} className="pl-8" />
            </div>
            <Select aria-label="Triage state" className="w-48" value={filters.triage} onChange={(e) => set({ triage: e.target.value })}>
              <option value="">All triage states</option>
              {TRIAGE_STATES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </Select>
            <Select aria-label="Proposal status" className="w-40" value={filters.proposal} onChange={(e) => set({ proposal: e.target.value })}>
              <option value="">All proposals</option>
              {PROPOSAL_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </Select>
            <Select aria-label="Priority" className="w-36" value={filters.priority} onChange={(e) => set({ priority: e.target.value })}>
              <option value="">Any priority</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
            <Select aria-label="Department" className="w-44" value={filters.domain} onChange={(e) => set({ domain: e.target.value })}>
              <option value="">All departments</option>
              {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </Select>
            <Checkbox label="Show closed" checked={filters.closed} onChange={(e) => set({ closed: e.target.checked })} />
            {filtersActive && <Button size="sm" variant="ghost" icon={FilterX} onClick={() => set(EMPTY)}>Clear filters</Button>}
          </div>
        )}
      </div>

      {tickets.error ? (
        <ErrorBanner message={tickets.error.message} onRetry={() => tickets.reload()} title="Could not load the review queue" />
      ) : (
        <TableWrap className="min-h-64" label="Tickets awaiting review">
          {tickets.loading && !tickets.data ? <TableSkeleton rows={9} cols={7} /> : visible.length === 0 ? (
            rows.length === 0 && !filtersActive ? (
              <EmptyState icon={ClipboardList} title="The queue is empty"
                action={canScan ? <Button variant="primary" icon={RefreshCw} onClick={openScan}>Scan backlog</Button> : null}>
                No tickets are waiting. A scan reads open tickets from HubSpot and drafts proposals for review.
              </EmptyState>
            ) : (
              <EmptyState icon={FilterX} title="No tickets match these filters"
                action={<Button onClick={() => set(EMPTY)}>Clear filters</Button>}>
                Try a different search, or clear the filters to see every ticket.
              </EmptyState>
            )
          ) : (
            <>
            {/* Phones: each ticket as a stacked row, the same facts and actions as the table. */}
            <ul className="divide-y divide-line md:hidden" aria-label="Tickets awaiting review">
              {shown.map((r) => {
                const p = r.proposal;
                const c = r.classification;
                const flags = r.flags.filter((f) => f !== r.triage_state);
                const pending = p?.status === "pending";
                return (
                  <li key={r.hubspot_id} className={cx("flex gap-3 px-4 py-3.5", selected.has(p?.id) && "bg-primary-soft", washes[r.hubspot_id] === "approve" && "just-approved", washes[r.hubspot_id] === "reject" && "just-rejected")}>
                    {canManage && (pending
                      ? <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" aria-label={`Select ${r.subject}`} checked={selected.has(p.id)} onChange={() => toggleOne(p.id)} />
                      : <span className="w-5 shrink-0" aria-hidden="true" />)}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <Link to={`/tickets/${encodeURIComponent(r.hubspot_id)}`} className="font-semibold text-ink hover:underline">{r.subject}</Link>
                        <p className="text-meta text-mute">#{r.hubspot_id}, {formatAge(r.created_at)} old{!r.is_open ? ", closed" : ""}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <PriorityChange from={r.priority} to={p?.priority || c?.priority} />
                        {r.department ? <DepartmentBadge domain={r.department} /> : <span className="text-cell text-mute">No department yet</span>}
                      </div>
                      {p?.member_name && (
                        <p className="flex flex-wrap items-center gap-2 text-cell text-ink-2">
                          <span>For <Provenance ai={p.ai_suggested}>{p.member_name}</Provenance></span>
                          {p.ai_suggested ? <AiBadge /> : p.edited_by_human ? <HumanBadge>Edited</HumanBadge> : null}
                        </p>
                      )}
                      {p?.expected_resolution_at && (
                        <p className="flex flex-wrap items-center gap-2 text-cell text-ink-2">
                          <span>Resolves {formatDate(p.expected_resolution_at)}, {formatTime(p.expected_resolution_at)}</span>
                          <TargetStatusBadge status={p.target_status} />
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {p && <ProposalStatusBadge status={p.status} />}
                        {r.triage_state && r.triage_state !== "proposal" && <StateBadge state={r.triage_state} />}
                        {flags.map((f) => <FlagBadge key={f} flag={f} />)}
                      </div>
                      {canManage && pending && (
                        <div className="flex gap-2 pt-1">
                          <Button size="sm" variant="approve" icon={Check} disabled={busy} onClick={() => decide([p.id], "approve")}>Approve</Button>
                          <Button size="sm" icon={X} disabled={busy} onClick={() => setRejecting([p.id])}>Reject</Button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Table caption="Tickets with their AI-drafted proposals" className="hidden min-w-[1120px] md:table">
              <thead>
                <tr>
                  {canManage && (
                    <Th className="w-9">
                      <input type="checkbox" className="h-4 w-4" aria-label="Select all pending proposals" checked={allSelected} disabled={selectable.length === 0}
                        onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((r) => r.proposal.id)))} />
                    </Th>
                  )}
                  <Th className="min-w-[10.5rem]">Ticket</Th>
                  <Th>Department</Th>
                  <Th sort={sort.key === "priority" ? sort.dir : null} onSort={() => toggleSort("priority")}>Priority</Th>
                  <Th>Proposed agent</Th>
                  <Th>Already with</Th>
                  <Th sort={sort.key === "expected" ? sort.dir : null} onSort={() => toggleSort("expected")}>Expected resolution</Th>
                  <Th>Status and flags</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const p = r.proposal;
                  const c = r.classification;
                  const extraFlags = r.flags.filter((f) => f !== r.triage_state);
                  const pending = p?.status === "pending";
                  return (
                    <tr key={r.hubspot_id} className={cx("transition-colors duration-150", selected.has(p?.id) ? "bg-primary-soft" : "hover:bg-paper", washes[r.hubspot_id] === "approve" && "just-approved", washes[r.hubspot_id] === "reject" && "just-rejected")}>
                      {canManage && (
                        <Td>
                          {pending && <input type="checkbox" className="h-4 w-4" aria-label={`Select ${r.subject}`} checked={selected.has(p.id)} onChange={() => toggleOne(p.id)} />}
                        </Td>
                      )}
                      <Td className="max-w-[22rem]">
                        <Link to={`/tickets/${encodeURIComponent(r.hubspot_id)}`} className="font-medium text-ink hover:text-primary hover:underline">{r.subject}</Link>
                        <p className="text-meta text-mute">#{r.hubspot_id}, {formatAge(r.created_at)} old{!r.is_open ? ", closed" : ""}</p>
                      </Td>
                      <Td>
                        {r.department ? <DepartmentBadge domain={r.department} /> : <span className="text-mute">No department yet</span>}
                        {c?.category && <p className="mt-0.5 text-meta text-ink-2"><Provenance ai={c.ai_suggested}>{c.category_label}</Provenance></p>}
                      </Td>
                      <Td><PriorityChange from={r.priority} to={p?.priority || c?.priority} /></Td>
                      <Td>
                        {p?.member_name ? (
                          <>
                            <Provenance ai={p.ai_suggested}>{p.member_name}</Provenance>
                            <div className="mt-0.5">{p.ai_suggested ? <AiBadge /> : p.edited_by_human ? <HumanBadge>Edited</HumanBadge> : null}</div>
                          </>
                        ) : <span className="text-mute">-</span>}
                      </Td>
                      <Td>{r.assigned_name ? <span title={r.assigned_email || undefined}>{r.assigned_name}</span> : <span className="text-mute">Unassigned</span>}</Td>
                      <Td>
                        {p?.expected_resolution_at ? (
                          <>
                            <p className="whitespace-nowrap">{formatDate(p.expected_resolution_at)}, {formatTime(p.expected_resolution_at)}</p>
                            <p className="text-meta text-mute">{formatHours(p.expected_resolution_hours)}</p>
                            <div className="mt-0.5"><TargetStatusBadge status={p.target_status} /></div>
                          </>
                        ) : <span className="text-mute">-</span>}
                      </Td>
                      <Td>
                        <div className="flex flex-col items-start gap-1">
                          {p && <ProposalStatusBadge status={p.status} />}
                          {r.triage_state && r.triage_state !== "proposal" && <StateBadge state={r.triage_state} />}
                          {!p && !r.triage_state && !extraFlags.length && <span className="text-mute">-</span>}
                          {extraFlags.slice(0, 2).map((f) => <FlagBadge key={f} flag={f} />)}
                          {extraFlags.length > 2 && <span className="text-meta text-mute" title={extraFlags.slice(2).join(", ")}>+{extraFlags.length - 2} more</span>}
                        </div>
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1">
                          {canManage && pending && (
                            <>
                              <IconButton label={`Approve ${r.subject}`} icon={Check} tone="approve" disabled={busy} onClick={() => decide([p.id], "approve")} />
                              <IconButton label={`Reject ${r.subject}`} icon={X} tone="reject" disabled={busy} onClick={() => setRejecting([p.id])} />
                            </>
                          )}
                          <Link to={`/tickets/${encodeURIComponent(r.hubspot_id)}`} aria-label={`Open ${r.subject}`} title="Open ticket"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-ctl text-ink-2 hover:bg-rail hover:text-ink">
                            <ArrowUpRight size={16} aria-hidden="true" />
                          </Link>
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

      {/* Under the table: the marks explained by example (each label wears its own mark), and the
          page limiter. */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="note" aria-label="How to read the marks" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-full bg-paper-2 px-4 py-2 text-cell text-ink-2">
          <span><span className="prov-ai font-semibold text-ink">AI suggested</span><span className="sr-only"> is drawn with a dashed underline</span></span>
          <span><span className="prov-human font-semibold text-ink">Decided by a person</span><span className="sr-only"> is drawn with a solid underline</span></span>
          <span className="inline-flex items-center gap-2">
            <PriorityChange from="Medium" to="High" />
            The proposal changes the HubSpot priority
          </span>
        </div>
        <Pager
          page={safePage}
          pageCount={pageCount}
          pageSize={pageSize}
          total={visible.length}
          all={rows.length}
          onPage={setPage}
          onPageSize={(n) => { setPageSize(n); setPage(0); setSelected(new Set()); }}
        />
      </div>

      <ScanPanel open={scanOpen} onClose={() => setScanOpen(false)} scan={scanState.scan} starting={scanState.starting} error={scanState.error} onStart={startScan} showHistoryLink={hasScreen(user, "scan")} />
      <ApplyDialog open={applyOpen} count={approvedCount} subjects={subjects} onClose={() => setApplyOpen(false)} onFinished={reloadAll} />
      <ConfirmDialog
        open={Boolean(rejecting)}
        title={`Reject ${rejecting?.length || 0} ${rejecting?.length === 1 ? "proposal" : "proposals"}?`}
        message="Rejected proposals will not be written to HubSpot. You can still send the ticket back to the AI or classify it by hand."
        confirmLabel="Reject"
        tone="danger"
        busy={busy}
        onCancel={() => setRejecting(null)}
        onConfirm={() => decide(rejecting, "reject")}
      />
    </div>
  );
}
