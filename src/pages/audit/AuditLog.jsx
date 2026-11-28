import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, Download, FilterX, ScrollText, Search } from "lucide-react";
import useResource from "../../hooks/useResource";
import { auditService } from "../../services/auditService";
import { getApiErrorMessage } from "../../services/api";
import { useToast } from "../../context/toastContext";
import { AUDIT_ACTIONS, AUDIT_SOURCES, auditActionLabel, roleLabel } from "../../lib/labels";
import { formatDateTime } from "../../lib/format";
import PageHeader from "../../components/PageHeader";
import { Button, EmptyState, ErrorBanner, Field, Select, TableSkeleton, TextInput } from "../../components/ui/controls";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import { describeDetails } from "./auditDetails";

const PAGE = 50;
const NO_FILTERS = { from: "", to: "", action: "", actor: "", ticket_id: "" };

// Every AI suggestion, human decision and HubSpot write, newest first. Read only:
// nothing on this screen changes an entry.
export default function AuditLog() {
  const toast = useToast();
  const [draft, setDraft] = useState(NO_FILTERS);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(() => new Set());
  const [exporting, setExporting] = useState(false);

  const key = JSON.stringify(filters);
  const page = useResource((signal) => auditService.list({ ...filters, limit: PAGE, offset }, signal), [key, offset]);
  const entries = page.data?.entries || [];
  const total = page.data?.total ?? 0;
  const filtered = Object.values(filters).some(Boolean);

  const apply = (event) => {
    event.preventDefault();
    setFilters({ ...draft, actor: draft.actor.trim(), ticket_id: draft.ticket_id.trim() });
    setOffset(0);
    setOpen(new Set());
  };
  const clear = () => {
    setDraft(NO_FILTERS);
    setFilters(NO_FILTERS);
    setOffset(0);
    setOpen(new Set());
  };
  const toggle = (id) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const exportCsv = async () => {
    setExporting(true);
    try {
      await auditService.downloadCsv(filters);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };
  const set = (field) => (e) => setDraft((d) => ({ ...d, [field]: e.target.value }));

  return (
    <div>
      <PageHeader
        title="Audit log"
        context="Every AI suggestion, human decision and HubSpot write, newest first. Entries cannot be changed."
        actions={<Button icon={Download} loading={exporting} onClick={exportCsv} disabled={total === 0}>Export CSV</Button>}
      />

      <form onSubmit={apply} className="mb-3 grid grid-cols-2 items-end gap-2 sm:grid-cols-3 lg:grid-cols-6" role="search" aria-label="Filter the audit log">
        <Field label="From"><TextInput type="date" value={draft.from} onChange={set("from")} /></Field>
        <Field label="To"><TextInput type="date" value={draft.to} onChange={set("to")} /></Field>
        <Field label="Action">
          <Select value={draft.action} onChange={set("action")}>
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
          </Select>
        </Field>
        <Field label="Who" hint="An e-mail, or ai or system">
          <TextInput value={draft.actor} onChange={set("actor")} placeholder="name@example.com" autoComplete="off" />
        </Field>
        <Field label="Ticket ID"><TextInput value={draft.ticket_id} onChange={set("ticket_id")} inputMode="numeric" autoComplete="off" /></Field>
        <div className="flex gap-2 pb-0.5">
          <Button type="submit" variant="primary" icon={Search}>Filter</Button>
          {filtered && <Button variant="ghost" icon={FilterX} onClick={clear}>Clear</Button>}
        </div>
      </form>

      {page.error ? (
        <ErrorBanner message={page.error.message} onRetry={() => page.reload()} title="Could not load the audit log" />
      ) : (
        <>
          <TableWrap className="max-h-[calc(100dvh-17rem)]" label="Audit log entries">
            {page.loading && !page.data ? <TableSkeleton rows={8} cols={5} /> : entries.length === 0 ? (
              filtered ? (
                <EmptyState icon={FilterX} title="No entries match these filters" action={<Button onClick={clear}>Clear filters</Button>}>
                  Try a wider date range or another action.
                </EmptyState>
              ) : (
                <EmptyState icon={ScrollText} title="Nothing recorded yet">
                  Entries appear as soon as someone starts a scan, decides a proposal or changes an account.
                </EmptyState>
              )
            ) : (
              <Table caption="Audit log entries with time, who, action, ticket and summary" className="min-w-[860px]">
                <thead>
                  <tr><Th className="w-8"><span className="sr-only">Details</span></Th><Th>Time</Th><Th>Who</Th><Th>Action</Th><Th>Ticket</Th><Th>Summary</Th></tr>
                </thead>
                <tbody>
                  {entries.map((e) => {
                    const expanded = open.has(e.id);
                    return (
                      <Fragment key={e.id}>
                        <tr className="hover:bg-paper">
                          <Td>
                            <button
                              type="button"
                              onClick={() => toggle(e.id)}
                              aria-expanded={expanded}
                              aria-label={expanded ? "Hide details" : "Show details"}
                              className="rounded-ctl p-1 text-mute hover:bg-rail hover:text-ink"
                            >
                              {expanded ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                            </button>
                          </Td>
                          <Td className="whitespace-nowrap tabular-nums">{formatDateTime(e.at)}</Td>
                          <Td>
                            {e.actor_email ? (
                              <>
                                <span className="font-medium">{e.actor_email}</span>
                                {e.actor_role && <span className="block text-meta text-mute">{roleLabel(e.actor_role)}</span>}
                              </>
                            ) : (
                              <span className="text-ink-2">{AUDIT_SOURCES[e.source] || e.source}</span>
                            )}
                          </Td>
                          <Td className="whitespace-nowrap">{auditActionLabel(e.action)}</Td>
                          <Td className="whitespace-nowrap tabular-nums">
                            {e.ticket_id ? (
                              <Link to={`/tickets/${encodeURIComponent(e.ticket_id)}`} className="font-medium text-primary hover:underline">{e.ticket_id}</Link>
                            ) : <span className="text-mute">-</span>}
                          </Td>
                          <Td className="text-ink-2">{e.summary}</Td>
                        </tr>
                        {expanded && (
                          <tr className="bg-paper">
                            <Td />
                            <Td colSpan={5}><Details entry={e} /></Td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </TableWrap>

          {total > 0 && (
            <nav className="mt-3 flex flex-wrap items-center justify-between gap-2 text-cell text-ink-2" aria-label="Pages">
              <span className="tabular-nums">Showing {offset + 1} to {Math.min(offset + PAGE, total)} of {total}</span>
              <div className="flex gap-2">
                <Button size="sm" disabled={offset === 0 || page.loading} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</Button>
                <Button size="sm" disabled={offset + PAGE >= total || page.loading} onClick={() => setOffset(offset + PAGE)}>Next</Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function Rows({ rows }) {
  return (
    <dl className="grid grid-cols-[minmax(9rem,max-content)_1fr] gap-x-6 gap-y-1.5 text-cell">
      {rows.map((r) => (
        <Fragment key={r.key}>
          <dt className="text-mute">{r.label}</dt>
          <dd className={r.long ? "whitespace-pre-wrap break-words text-ink" : "break-words text-ink"}>{r.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

// The entry's details in plain words: what changed (before and after), the classification, the
// estimate, or what was written to HubSpot. The CSV export keeps the raw data.
function Details({ entry }) {
  const { rows, groups, changes, references } = describeDetails(entry);
  const nothing = rows.length === 0 && groups.length === 0 && !changes?.length;
  return (
    <div className="max-w-3xl space-y-3 py-1">
      {changes && (
        changes.length ? (
          <table className="w-full max-w-2xl border-separate border-spacing-0 overflow-hidden rounded-ctl border border-line text-cell">
            <caption className="sr-only">What changed</caption>
            <thead className="bg-rail text-left text-meta font-semibold text-ink-2">
              <tr><th scope="col" className="px-3 py-1.5">Field</th><th scope="col" className="px-3 py-1.5">Before</th><th scope="col" className="px-3 py-1.5">After</th></tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.key} className="align-top">
                  <th scope="row" className="border-t border-line px-3 py-1.5 text-left font-normal text-mute">{c.label}</th>
                  <td className="border-t border-line px-3 py-1.5 text-ink-2 [overflow-wrap:anywhere]">{c.before}</td>
                  <td className="border-t border-line px-3 py-1.5 font-medium text-ink [overflow-wrap:anywhere]">{c.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-cell text-mute">Saved with no field changed.</p>
      )}
      {rows.length > 0 && <Rows rows={rows} />}
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h3 className="mb-1 text-meta font-semibold text-ink-2">{g.label}</h3>
          <Rows rows={g.rows} />
        </section>
      ))}
      {nothing && <p className="text-cell text-mute">No further details.</p>}
      {references.length > 0 && (
        <p className="text-meta tabular-nums text-mute">
          {references.map(([label, id]) => `${label} ${id}`).join(" · ")}
        </p>
      )}
    </div>
  );
}
