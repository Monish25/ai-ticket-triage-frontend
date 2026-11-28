import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Bot, ChevronRight, Copy, ExternalLink, PencilLine } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import useResource from "../../hooks/useResource";
import { memberService } from "../../services/memberService";
import { ticketService } from "../../services/ticketService";
import { can, domainLabel, skillLabel } from "../../lib/labels";
import { formatDate, formatDateTime, formatSince } from "../../lib/format";
import { cx } from "../../lib/cx";
import PageHeader from "../../components/PageHeader";
import { Button, ErrorBanner, Notice, Skeleton } from "../../components/ui/controls";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import { AiBadge, DepartmentBadge, FlagBadge, HumanBadge, PriorityBadge, ProposalStatusBadge, Provenance } from "../../components/ui/badges";
import ProposalPanel from "./ProposalPanel";
import WorkPanel from "./WorkPanel";
import { ClassifyDialog, RetriageDialog } from "./TicketDialogs";

const ACTION_TEXT = {
  drafted: "A new proposal was drafted from the new classification.",
  refreshed: "The proposal was refreshed with the new classification.",
  left: "The existing proposal was left as it was.",
  no_qualified_person: "Nobody on the roster is qualified, so no proposal was drafted.",
  needs_human_triage: "The AI was still unsure. Classify this ticket by hand.",
};

const TRIAGE_NOTICE = {
  needs_human_triage: { tone: "warn", title: "Needs human triage", text: "The AI was not confident enough to classify this ticket. Send it back with a note, or classify it by hand." },
  not_triaged: { tone: "warn", title: "Not triaged", text: "The AI was unavailable when this ticket was scanned, so nothing has been classified." },
  no_qualified_person: { tone: "danger", title: "No qualified person", text: "Nobody on the roster has the skill this ticket needs." },
};

const SUMMARY = "flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-cell font-semibold text-ink-2 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden";

// A history that folds away under its panel until someone opens it.
function Fold({ title, count, children }) {
  return (
    <details className="group border-t border-line">
      <summary className={SUMMARY}>
        <ChevronRight size={15} className="shrink-0 text-mute transition-transform duration-150 group-open:rotate-90" aria-hidden="true" />
        {title}
        <span className="rounded-full bg-rail px-1.5 text-meta tabular-nums text-ink-2">{count}</span>
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta text-mute">{label}</dt>
      <dd className="mt-0.5 text-cell text-ink">{children}</dd>
    </div>
  );
}

// One cell of the classification strip. Hairlines between cells come from the grid's gap.
function Spec({ label, children, className }) {
  return (
    <div className={cx("min-w-0 bg-card px-3.5 py-3", className)}>
      <dt className="text-meta text-mute">{label}</dt>
      <dd className="mt-1 text-body font-medium text-ink">{children}</dd>
    </div>
  );
}

function OpenInHubSpot({ url }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="stock inline-flex h-9 items-center gap-1.5 rounded-ctl px-4 text-body font-semibold text-ink">
      Open in HubSpot
      <ExternalLink size={15} aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function CopyId({ id }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      toast.success("Ticket ID copied.");
    } catch {
      toast.error("The browser did not allow copying. Select the ID and copy it instead.");
    }
  };
  return (
    <button type="button" onClick={copy} title="Copy the ticket ID" aria-label="Copy the ticket ID" className="stock stock--flat -my-1 ml-1 inline-grid h-6 w-6 place-items-center rounded-md text-mute hover:text-ink">
      <Copy size={13} aria-hidden="true" />
    </button>
  );
}

function OpenState({ open }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-cell font-medium text-ink">
      <span aria-hidden="true" className={cx("h-2 w-2 rounded-full", open ? "bg-success ring-2 ring-success/20" : "border-2 border-mute")} />
      {open ? "Open" : "Closed"}
    </span>
  );
}

export default function TicketDetail() {
  const { hubspotId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [retriageOpen, setRetriageOpen] = useState(false);
  const [classifyOpen, setClassifyOpen] = useState(false);

  const ticket = useResource((signal) => ticketService.get(hubspotId, signal), [hubspotId]);
  const members = useResource((signal) => memberService.list(signal), [], { enabled: can(user, "view_team") });
  const canManage = can(user, "manage_proposals");
  const t = ticket.data;
  const backLabel = user.role === "support_agent" ? "My tickets" : "Review queue";

  const afterReclassify = (result) => {
    ticket.setData(result);
    toast.info(ACTION_TEXT[result.action] || "Classification updated.");
  };

  const canReclassify = canManage && t?.is_open && !["approved", "applied"].includes(t?.proposal?.status);
  const c = t?.classification;
  const notice = t && TRIAGE_NOTICE[t.triage_state];

  const context = t ? (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <OpenState open={t.is_open} />
      <span aria-hidden="true" className="h-3.5 w-px bg-line-strong" />
      {t.department ? <DepartmentBadge domain={t.department} /> : <span className="text-mute">No department yet</span>}
      <span aria-hidden="true" className="h-3.5 w-px bg-line-strong" />
      <span title={formatDateTime(t.created_at)}>Created {formatSince(t.created_at)}</span>
      {t.flags.length > 0 && <span className="flex flex-wrap gap-1.5">{t.flags.map((f) => <FlagBadge key={f} flag={f} />)}</span>}
    </span>
  ) : null;

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: backLabel, to: "/queue" }, { label: t ? `#${t.hubspot_id}` : hubspotId }]}
        title={t ? t.subject : "Ticket"}
        context={context}
        actions={t ? <OpenInHubSpot url={t.hubspot_url} /> : null}
      />

      {ticket.error ? (
        <div className="space-y-3">
          <ErrorBanner message={ticket.error.message} onRetry={ticket.error.status === 404 ? undefined : () => ticket.reload()} title="Could not open this ticket" />
          <Link to="/queue" className="inline-block text-body text-primary hover:underline">Back to {backLabel.toLowerCase()}</Link>
        </div>
      ) : !t ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]" role="status" aria-label="Loading ticket">
          <div className="space-y-5"><Skeleton className="h-60 w-full" /><Skeleton className="h-56 w-full" /></div>
          <Skeleton className="h-[30rem] w-full" />
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
          <div className="min-w-0 space-y-5">
            <section aria-labelledby="message-title" className="sheet overflow-hidden">
              <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-4">
                <h2 id="message-title" className="text-section font-semibold text-ink">What the customer wrote</h2>
                <p className="text-meta text-mute">Shown exactly as sent, as plain text</p>
              </header>
              {/* Ticket text comes from outside the team: it is rendered as plain text and never as markup or instructions. */}
              <pre className="max-h-[26rem] max-w-[72ch] overflow-auto whitespace-pre-wrap break-words px-5 pb-5 pt-2.5 font-sans text-body leading-[1.65] text-ink">
                {t.description || "No description."}
              </pre>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line bg-rail/60 px-5 py-3.5 md:grid-cols-4">
                <Fact label="HubSpot ID">
                  <span className="inline-flex items-center tabular-nums">{t.hubspot_id}<CopyId id={t.hubspot_id} /></span>
                  {t.stage && <span className="block text-meta text-mute">Pipeline stage {t.stage}</span>}
                </Fact>
                <Fact label="Priority in HubSpot"><PriorityBadge priority={t.priority} /></Fact>
                <Fact label="Already with">
                  {t.assigned_name || t.assigned_email
                    ? <>{t.assigned_name || t.assigned_email}{t.assigned_name && t.assigned_email && <span className="block truncate text-meta text-mute">{t.assigned_email}</span>}</>
                    : <span className="text-ink-2">Nobody yet</span>}
                </Fact>
                <Fact label="Created"><span className="tabular-nums">{formatDateTime(t.created_at)}</span></Fact>
              </dl>
            </section>

            <section aria-labelledby="class-title" className="sheet overflow-hidden">
              <header className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-5 pt-4">
                <h2 id="class-title" className="mr-0.5 text-section font-semibold text-ink">Classification</h2>
                {c && (c.ai_suggested ? <AiBadge /> : <HumanBadge>Classified by a person</HumanBadge>)}
                {c && <span className="text-meta text-mute">Version {c.version}, {c.source === "ai" ? "by the AI" : "by a Team Lead"}</span>}
                {canReclassify && (
                  <span className="flex flex-wrap gap-2 sm:ml-auto">
                    <Button size="sm" variant="ai" icon={Bot} onClick={() => setRetriageOpen(true)}>Send back to AI</Button>
                    <Button size="sm" icon={PencilLine} onClick={() => setClassifyOpen(true)}>Classify by hand</Button>
                  </span>
                )}
              </header>
              <div className="space-y-4 px-5 pb-5 pt-3.5">
                {notice && <Notice tone={notice.tone} title={notice.title}>{notice.text}</Notice>}
                {c?.category ? (
                  <>
                    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-ctl border border-line bg-line sm:grid-cols-3 xl:grid-cols-5">
                      <Spec label="Category"><Provenance ai={c.ai_suggested}>{c.category_label}</Provenance></Spec>
                      <Spec label="Department"><Provenance ai={c.ai_suggested}>{domainLabel(c.skill_domain)}</Provenance></Spec>
                      <Spec label="Skill needed"><Provenance ai={c.ai_suggested}>{skillLabel(c.skill_level)}</Provenance></Spec>
                      <Spec label="Priority"><PriorityBadge priority={c.priority} /></Spec>
                      {/* Five cells: the last one fills the row when the strip wraps to two or three columns. */}
                      <Spec label="Confidence" className="col-span-2 sm:col-span-2 xl:col-span-1">{c.confidence || <span className="text-mute">Not given</span>}</Spec>
                    </dl>
                    {(c.reasoning || c.priority_reason) && (
                      <div className="grid gap-4 md:grid-cols-2">
                        {c.reasoning && (
                          <div className={c.priority_reason ? "" : "md:col-span-2"}>
                            <h3 className="text-meta font-semibold text-ink-2">Reasoning</h3>
                            <p className="mt-1 max-w-[72ch] whitespace-pre-wrap text-body text-ink">{c.reasoning}</p>
                          </div>
                        )}
                        {c.priority_reason && (
                          <div>
                            <h3 className="text-meta font-semibold text-ink-2">Why this priority</h3>
                            <p className="mt-1 max-w-[72ch] whitespace-pre-wrap text-body text-ink">{c.priority_reason}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : !notice && <p className="text-body text-ink-2">This ticket has not been classified yet.</p>}
              </div>
              {t.classification_versions.length > 0 && (
                <Fold title="Classification history" count={t.classification_versions.length}>
                  <TableWrap bare label="Classification versions, oldest first">
                    <Table caption="Classification versions, oldest first" className="min-w-[640px]">
                      <thead><tr><Th>Version</Th><Th>Source</Th><Th>Category</Th><Th>Priority</Th><Th>Confidence</Th><Th>Feedback</Th><Th>When</Th></tr></thead>
                      <tbody>
                        {t.classification_versions.map((v) => (
                          <tr key={v.id}>
                            <Td className="tabular-nums">{v.version}</Td>
                            <Td>{v.source === "ai" ? "AI" : "Team Lead"}</Td>
                            <Td>{v.category ? v.category_label : <span className="text-mute">None ({v.outcome.replace(/_/g, " ")})</span>}</Td>
                            <Td><PriorityBadge priority={v.priority} /></Td>
                            <Td>{v.confidence || "-"}</Td>
                            <Td className="max-w-[16rem] whitespace-pre-wrap">{v.feedback || "-"}</Td>
                            <Td className="whitespace-nowrap tabular-nums">{formatDateTime(v.created_at)}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Fold>
              )}
            </section>
          </div>

          <div className="min-w-0 space-y-5">
            {/* Progress and closing: the agent works the ticket, the Team Lead closes it. */}
            <WorkPanel ticketId={t.hubspot_id} onClosed={() => ticket.reload({ silent: true })} />
            <ProposalPanel
              ticket={t}
              members={members.data || []}
              canManage={canManage}
              onProposalChange={(proposal) => ticket.setData({ ...t, proposal })}
              onReload={() => ticket.reload({ silent: true })}
            />
            {t.proposal_history.length > 0 && (
              <section aria-label="Earlier proposals" className="sheet overflow-hidden [&>details]:border-t-0">
                <Fold title="Earlier proposals" count={t.proposal_history.length}>
                  <ul className="divide-y divide-line">
                    {t.proposal_history.map((h) => (
                      <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-cell">
                        <ProposalStatusBadge status={h.status} />
                        <span className="font-medium text-ink">{h.member_name || "Nobody"}</span>
                        <PriorityBadge priority={h.priority} />
                        {h.expected_resolution_at && <span className="text-mute">resolves {formatDate(h.expected_resolution_at)}</span>}
                        {h.error && <span className="w-full text-danger">{h.error}</span>}
                      </li>
                    ))}
                  </ul>
                </Fold>
              </section>
            )}
          </div>
        </div>
      )}

      <RetriageDialog open={retriageOpen} ticket={t} onClose={() => setRetriageOpen(false)} onDone={afterReclassify} />
      <ClassifyDialog open={classifyOpen} ticket={t} onClose={() => setClassifyOpen(false)} onDone={afterReclassify} />
    </div>
  );
}
