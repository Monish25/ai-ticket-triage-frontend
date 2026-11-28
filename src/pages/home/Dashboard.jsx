import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronRight, CircleCheck, KeyRound, RefreshCw, ScanLine, Users } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useResource from "../../hooks/useResource";
import { dashboardService } from "../../services/dashboardService";
import { AVAILABILITY, PRIORITIES, can, roleLabel } from "../../lib/labels";
import { formatAge, formatDateTime, formatTime } from "../../lib/format";
import { cx } from "../../lib/cx";
import PageHeader from "../../components/PageHeader";
import { Button, ErrorBanner, Notice, Skeleton } from "../../components/ui/controls";
import { AvailabilityIndicator, CapacityBar, FlagBadge, PriorityBadge, ProposalStatusBadge } from "../../components/ui/badges";

const REFRESH_MS = 60_000;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// A figure that takes a yellow highlight once when its value changes on a refresh (index.css
// .figure-changed), so the eye finds what moved. Never on the first render.
function Fig({ value, className }) {
  const [seen, setSeen] = useState({ value, changes: 0 });
  if (seen.value !== value) setSeen({ value, changes: seen.changes + 1 });
  return <span key={seen.changes} className={cx(className, seen.changes > 0 && "figure-changed")}>{value}</span>;
}

function SheetHead({ id, title, to, linkLabel }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-rule px-5 py-3.5">
      <h2 id={id} className="text-body font-semibold text-ink">{title}</h2>
      {to && (
        <Link to={to} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md text-cell font-semibold text-primary hover:underline">
          {linkLabel}
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

// The triage line: the product's flow, left to right, each figure underlined in the app's own
// marks (dashed for what the AI drafted, mint for what a person decided, ink for what is in
// HubSpot). The stage waiting on the viewer leads: it is wider, sits on a light AI wash and
// carries the page's one hero figure.
function TriageLine({ label, stages, columns }) {
  return (
    <section aria-label={label} className="sheet overflow-hidden">
      <ol className={cx("grid divide-y divide-rule md:divide-x md:divide-y-0", columns)}>
        {stages.map((s) => (
          <li key={s.key} className={cx("relative", s.lead && "bg-ai-soft")}>
            <Link to={s.to} className="group flex h-full flex-col gap-1.5 p-5 transition-colors duration-150 hover:bg-ink/[0.03] lg:px-6">
              <span className="flex items-center justify-between gap-3 text-cell font-semibold text-ink-2">
                {s.label}
                <ChevronRight size={16} className="nudge text-mute" aria-hidden="true" />
              </span>
              <span className={cx("font-semibold tracking-[-0.03em] text-ink", s.lead ? "text-hero" : "text-figure")}>
                <Fig value={s.value} className={s.mark} />
              </span>
              <span className={cx("text-cell", s.warn ? "font-semibold text-danger" : "text-ink-2")}>{s.note}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

// One whole split into a few parts, read beside the list that names them: a thin bar, 2px gaps,
// no text on it. Hover, focus and the accessible name give each part's name and count.
function SplitBar({ label, parts }) {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((sum, p) => sum + p.value, 0);
  const name = total ? `${label}: ${shown.map((p) => `${p.name} ${p.value}`).join(", ")}` : `${label}: none`;
  return (
    <div role="img" aria-label={name} className="mt-3 flex h-2 gap-[2px] rounded-full bg-paper-2">
      {shown.map((p) => (
        <span key={p.name} title={`${p.name}: ${p.value} (${Math.round((p.value / total) * 100)}%)`} className={cx("rounded-full", p.fill)} style={{ flex: `${p.value} 1 0%` }} />
      ))}
    </div>
  );
}

function Swatch({ fill }) {
  return <span aria-hidden="true" className={cx("h-2.5 w-2.5 shrink-0 rounded-sm", fill)} />;
}

const PRIORITY_FILL = { Urgent: "bg-sev-urgent", High: "bg-sev-high", Medium: "bg-sev-medium", Low: "bg-sev-low" };

// Open tickets by priority, the week's approvals and the last scan, in one panel split by rules.
function SummarySheet({ queue, decisions, scan }) {
  const parts = PRIORITIES.map((p) => ({ name: p, value: queue.by_priority?.[p] ?? 0, fill: PRIORITY_FILL[p] }));
  const none = queue.by_priority?.none ?? 0;
  const asDrafted = Math.max(0, decisions.approved - decisions.edited);
  const split = [
    { name: "Edited by a person first", value: decisions.edited, fill: "bg-human" },
    { name: "Approved as the AI drafted", value: asDrafted, fill: "bg-chart-ai" },
  ];
  return (
    <section aria-label="Summary" className="sheet divide-y divide-rule">
      <div className="px-5 py-4">
        <h2 className="text-body font-semibold text-ink">Open tickets by priority</h2>
        <SplitBar label="Open tickets by priority" parts={parts} />
        <ul className="mt-3 space-y-0.5">
          {parts.map((p) => (
            <li key={p.name}>
              <Link to={`/queue?priority=${p.name}`} className="group -mx-2 flex items-center justify-between rounded-md px-2 py-1 text-cell transition-colors hover:bg-paper">
                <span className="flex items-center gap-2 text-ink"><Swatch fill={p.fill} />{p.name}</span>
                <span className="font-semibold tabular-nums text-ink"><Fig value={p.value} /></span>
              </Link>
            </li>
          ))}
        </ul>
        {none > 0 && <p className="mt-1 text-meta text-mute">{plural(none, "ticket")} with no priority yet</p>}
      </div>

      <div className="px-5 py-4">
        <h2 className="text-body font-semibold text-ink">Approved in the last {decisions.days} days</h2>
        {decisions.approved > 0 ? (
          <>
            <SplitBar label="Approvals" parts={split} />
            <ul className="mt-3 space-y-1 text-cell">
              {split.map((p) => (
                <li key={p.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-ink"><Swatch fill={p.fill} />{p.name}</span>
                  <span className="font-semibold tabular-nums text-ink"><Fig value={p.value} /></span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-cell text-ink-2">No approvals yet in this window.</p>
        )}
        <p className="mt-2 text-meta text-mute">{plural(decisions.rejected, "proposal")} rejected in the same window.</p>
      </div>

      {scan && (
        <div className="flex items-start gap-3 px-5 py-4">
          <ScanLine size={18} className="mt-0.5 shrink-0 text-ai" aria-hidden="true" />
          <div className="text-cell">
            <p className="font-semibold text-ink">
              {scan.status === "running" ? "A scan is running now" : scan.status === "failed" ? "The last scan failed" : `Last scan finished ${formatAge(scan.finished_at || scan.started_at)} ago`}
            </p>
            <p className="text-ink-2">
              {scan.error || `${(scan.counts?.tickets_read ?? 0).toLocaleString("en-IN")} tickets read, ${plural(scan.counts?.proposals_drafted ?? 0, "proposal")} drafted.`}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

// Open tickets that need a person, as rows: priority, subject, the flags that put them here.
function AttentionList({ title, items }) {
  return (
    <section aria-labelledby="attention-h" className="sheet">
      <SheetHead id="attention-h" title={title} to={items.length ? "/queue?view=attention" : null} linkLabel="All of them" />
      {items.length === 0 ? (
        <p className="flex items-center gap-2.5 px-5 py-6 text-body text-ink-2">
          <CircleCheck size={18} className="shrink-0 text-human" aria-hidden="true" />
          Nothing needs attention right now.
        </p>
      ) : (
        <ul className="divide-y divide-rule">
          {items.map((t) => (
            <li key={t.hubspot_id}>
              <Link to={`/tickets/${encodeURIComponent(t.hubspot_id)}`} className="group grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-paper">
                <span><PriorityBadge priority={t.priority} /></span>
                <span className="min-w-0">
                  <span className="block font-medium text-ink sm:truncate">{t.subject || `Ticket ${t.hubspot_id}`}</span>
                  <span className="mt-1 flex flex-wrap gap-1.5">{t.flags.map((f) => <FlagBadge key={f} flag={f} />)}</span>
                </span>
                <ChevronRight size={16} className="nudge text-mute" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DecisionList({ title, recent }) {
  return (
    <section aria-labelledby="recent-h" className="sheet">
      <SheetHead id="recent-h" title={title} />
      {recent.length === 0 ? (
        <p className="px-5 py-6 text-body text-ink-2">No proposal has been decided yet.</p>
      ) : (
        <ol className="divide-y divide-rule">
          {recent.map((r) => {
            const at = r.applied_at || r.decided_at;
            return (
              <li key={r.proposal_id} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5">
                <span><ProposalStatusBadge status={r.status} /></span>
                <span className="min-w-0">
                  <Link to={`/tickets/${encodeURIComponent(r.ticket_id)}`} className="block truncate font-medium text-ink hover:underline">
                    {r.subject || `Ticket ${r.ticket_id}`}
                  </Link>
                  <span className="block truncate text-cell text-ink-2">
                    {r.member_name ? `For ${r.member_name}` : "No agent named"}
                    {r.edited_by_human && <span className="prov-human ml-1.5">edited first</span>}
                  </span>
                </span>
                <time dateTime={at} className="whitespace-nowrap text-cell text-mute">{formatAge(at)} ago</time>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// Who is carrying what: one meter per person, aligned, the most loaded first.
function TeamSheet({ team, wide = false }) {
  const ranked = [...team]
    .filter((m) => m.is_active)
    .sort((a, b) => b.load / b.capacity - a.load / a.capacity)
    .slice(0, wide ? 12 : 6);
  return (
    <section aria-labelledby="team-h" className="sheet">
      <SheetHead id="team-h" title="The team now" to="/team" linkLabel="Team board" />
      {ranked.length === 0 ? (
        <p className="px-5 py-5 text-cell text-ink-2">No active roster members in view.</p>
      ) : (
        <ul className={wide ? "grid sm:grid-cols-2 sm:gap-x-px sm:bg-rule lg:grid-cols-3 [&>li]:border-b [&>li]:border-rule [&>li]:bg-card" : "divide-y divide-rule"}>
          {ranked.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-cell font-semibold text-ink">{m.name}</span>
                <AvailabilityIndicator value={m.availability} />
              </span>
              <CapacityBar load={m.load} capacity={m.capacity} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AccountsSheet({ accounts }) {
  return (
    <section aria-labelledby="accounts-h" className="sheet">
      <SheetHead id="accounts-h" title="Accounts" to="/users" linkLabel="User accounts" />
      <ul className="grid grid-cols-2 gap-x-5 gap-y-1.5 px-5 pt-4 text-cell">
        {Object.entries(accounts.by_role).map(([role, n]) => (
          <li key={role} className="flex items-baseline justify-between gap-2">
            <span className="text-ink-2">{roleLabel(role)}</span>
            <span className="font-semibold tabular-nums text-ink">{n}</span>
          </li>
        ))}
      </ul>
      <ul className="space-y-1.5 px-5 pb-4 pt-3 text-cell text-ink-2">
        <li className="flex items-center gap-2"><KeyRound size={15} aria-hidden="true" />{plural(accounts.never_signed_in, "active account")} not signed in yet</li>
        <li className="flex items-center gap-2"><Users size={15} aria-hidden="true" />{plural(accounts.agents_without_member, "Support Agent")} not linked to a member</li>
      </ul>
    </section>
  );
}

function ShiftLine({ mine }) {
  if (mine.availability === "on_leave" && mine.leave) return <>On leave until {formatDateTime(mine.leave.end_at)}</>;
  if (mine.availability === "on_shift" && mine.shift_ends_at) return <>On shift until {formatTime(mine.shift_ends_at)}</>;
  if (mine.next_shift_at) return <>{AVAILABILITY[mine.availability]}, next shift {formatDateTime(mine.next_shift_at)}</>;
  return <>{AVAILABILITY[mine.availability]}</>;
}

// An agent's own load, shift and month, in one panel.
function LoadSheet({ mine }) {
  const ratio = mine.capacity > 0 ? mine.load / mine.capacity : 0;
  return (
    <section aria-labelledby="load-h" className="sheet divide-y divide-rule">
      <div className="px-5 py-4">
        <h2 id="load-h" className="text-body font-semibold text-ink">Your load</h2>
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-figure font-semibold tracking-[-0.03em] text-ink"><Fig value={mine.load} /></span>
          <span className="text-cell text-ink-2">of {plural(mine.capacity, "ticket")} you can hold</span>
        </p>
        <span aria-hidden="true" className={cx("mt-3 block h-2 overflow-hidden rounded-full", ratio > 1 ? "bg-danger-soft" : ratio >= 0.8 ? "bg-warning-soft" : "bg-primary-soft")}>
          <span className={cx("block h-full rounded-full", ratio > 1 ? "bg-danger" : ratio >= 0.8 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </span>
        <p className="mt-3 text-cell font-semibold text-ink"><ShiftLine mine={mine} /></p>
        {mine.leave && mine.availability !== "on_leave" && (
          <p className="text-cell text-ink-2">Leave booked from {formatDateTime(mine.leave.start_at)}</p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3 px-5 py-4">
        <div>
          <dt className="text-cell text-ink-2">Closed in 30 days</dt>
          <dd className="text-figure font-semibold tracking-[-0.03em] text-ink">{mine.closed_30d}</dd>
        </div>
        <div>
          <dt className="text-cell text-ink-2">Median time to close</dt>
          <dd className="text-figure font-semibold tracking-[-0.03em] text-ink">
            {mine.median_close_hours ?? "-"}
            {mine.median_close_hours != null && <span className="ml-1 text-body text-ink-2">h</span>}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading your dashboard" className="space-y-6">
      <Skeleton className="h-40 rounded-panel" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Skeleton className="h-72 rounded-panel" />
          <Skeleton className="h-56 rounded-panel" />
        </div>
        <div className="space-y-6 lg:col-span-4">
          <Skeleton className="h-80 rounded-panel" />
          <Skeleton className="h-48 rounded-panel" />
        </div>
      </div>
    </div>
  );
}

const SCOPE_NOTE = {
  department: (d) => `${d.department_label} tickets, and tickets with no department yet.`,
  own: () => "The tickets handed to you or proposed for you.",
  all: () => "Every department.",
};

function leadStages(q, decisions, canDecide) {
  return [
    {
      key: "drafts",
      lead: true,
      label: canDecide ? "AI drafts waiting for your decision" : "AI drafts waiting for a Team Lead",
      value: q.pending,
      mark: "mark-ai",
      to: q.pending ? "/queue?view=pending" : "/queue",
      note: q.at_risk ? `${plural(q.at_risk, "ticket")} at risk of missing the target` : "None at risk of missing the target",
      warn: q.at_risk > 0,
    },
    {
      key: "approved",
      label: "Approved, not in HubSpot yet",
      value: q.approved,
      mark: "mark-human",
      to: "/queue",
      note: q.failed ? `${plural(q.failed, "write")} to HubSpot failed` : q.approved ? "Apply them from the review queue" : "Nothing waiting to be applied",
      warn: q.failed > 0,
    },
    {
      key: "applied",
      label: "Written to HubSpot",
      value: decisions.applied,
      mark: "mark-ink",
      to: "/queue",
      note: `In the last ${decisions.days} days`,
    },
  ];
}

function agentStages(mine) {
  return [
    { key: "proposed", label: "Proposed for you", value: mine.proposed, mark: "mark-ai", to: "/queue", note: "AI drafts naming you, not decided yet" },
    { key: "approved", label: "Approved for you", value: mine.approved, mark: "mark-human", to: "/queue", note: "A Team Lead said yes; on its way to HubSpot" },
    { key: "assigned", lead: true, label: "Handed to you", value: mine.open_assigned, mark: "mark-ink", to: "/queue", note: "Open in HubSpot with your name on it" },
  ];
}

export default function Dashboard() {
  const { user } = useAuth();
  const dash = useResource((signal) => dashboardService.get(signal), []);
  const { reload } = dash;
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await reload({ silent: true });
    setRefreshing(false);
  };

  // Quietly fresh: reload every minute while the tab is in front.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") reload({ silent: true });
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [reload]);

  const d = dash.data;
  const isAgent = user?.role === "support_agent";
  const canDecide = can(user, "manage_proposals");
  const title = isAgent ? "Your desk" : d?.department_label ? `${d.department_label} desk` : "All departments";
  const context = d ? (
    <>
      {SCOPE_NOTE[d.scope]?.(d)} Updated <time dateTime={d.generated_at}>{formatTime(d.generated_at)}</time>.
    </>
  ) : null;

  const primary = d && (isAgent ? (
    <Link to="/queue" className="stock stock--primary inline-flex h-9 items-center gap-1.5 rounded-ctl px-4 font-semibold">
      Open my tickets
    </Link>
  ) : canDecide && d.queue.pending > 0 ? (
    <Link to="/queue?view=pending" className="stock stock--primary inline-flex h-9 items-center gap-1.5 rounded-ctl px-4 font-semibold">
      Review {plural(d.queue.pending, "draft")}
    </Link>
  ) : (
    <Link to="/queue" className="stock inline-flex h-9 items-center gap-1.5 rounded-ctl px-4 font-semibold">
      Open the review queue
    </Link>
  ));

  let body;
  if (dash.loading) {
    body = <DashboardSkeleton />;
  } else if (dash.error) {
    body = <ErrorBanner title="Could not load your dashboard" message={dash.error.message} onRetry={() => reload()} />;
  } else if (isAgent) {
    body = d.mine ? (
      <div className="space-y-6">
        <TriageLine label="Your tickets, from AI draft to HubSpot" stages={agentStages(d.mine)} columns="md:grid-cols-[1fr_1fr_1.35fr]" />
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <AttentionList title="Needs attention on your tickets" items={d.attention} />
            <DecisionList title="Decided about you" recent={d.recent} />
          </div>
          <div className="lg:col-span-4">
            <LoadSheet mine={d.mine} />
          </div>
        </div>
      </div>
    ) : (
      <Notice tone="warn" title="Your account is not linked to a roster member">
        Ask an Administrator to link it on User accounts. Until then there are no tickets to show here.
      </Notice>
    );
  } else {
    body = (
      <div className="space-y-6">
        <TriageLine label="The triage line, from AI draft to HubSpot" stages={leadStages(d.queue, d.decisions, canDecide)} columns="md:grid-cols-[1.35fr_1fr_1fr]" />
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <AttentionList title="Needs attention" items={d.attention} />
            <DecisionList title="Latest decisions" recent={d.recent} />
          </div>
          <div className="space-y-6 lg:col-span-4">
            <SummarySheet queue={d.queue} decisions={d.decisions} scan={d.last_scan} />
            {d.scope !== "all" && <TeamSheet team={d.team} />}
            {d.accounts && <AccountsSheet accounts={d.accounts} />}
          </div>
        </div>
        {/* Seeing every department means a long roster: it gets a full-width row under both columns. */}
        {d.scope === "all" && <TeamSheet team={d.team} wide />}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title={title}
        context={context}
        actions={(
          <>
            <Button variant="ghost" icon={RefreshCw} loading={refreshing} onClick={refresh}>Refresh</Button>
            {primary}
          </>
        )}
      />
      {body}
    </>
  );
}
