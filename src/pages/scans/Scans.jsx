import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, ScanSearch } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/toastContext";
import useResource from "../../hooks/useResource";
import { scanService } from "../../services/scanService";
import { can } from "../../lib/labels";
import { cx } from "../../lib/cx";
import { formatDateTime, formatDuration, formatSince } from "../../lib/format";
import PageHeader from "../../components/PageHeader";
import { Button, EmptyState, ErrorBanner, Notice, Skeleton, TableSkeleton } from "../../components/ui/controls";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import { useScanFinished, useScans } from "../../components/scans/scanContext";
import { ScanCounts, ScanStatusBadge, ScanSteps, TriageBar } from "../../components/scans/ScanProgress";
import useNow from "../../hooks/useNow";
import { runningLine, starterName } from "../../components/scans/scanSteps";

const HISTORY_SIZE = 20;

const figure = (value) => (value === undefined || value === null ? <span className="text-mute">-</span> : Number(value).toLocaleString("en-IN"));

// Tickets a person has to classify: the AI was unsure, or it was unavailable.
function needPerson(counts = {}) {
  if (counts.needs_human_triage === undefined && counts.not_triaged === undefined) return undefined;
  return (counts.needs_human_triage ?? 0) + (counts.not_triaged ?? 0);
}

function ScanDetail({ scan, latest, onShowLatest }) {
  const running = scan.status === "running";
  const now = useNow(running);
  const took = running ? `running for ${formatDuration(scan.started_at, new Date(now).toISOString())}` : scan.finished_at ? `took ${formatDuration(scan.started_at, scan.finished_at)}` : null;
  const title = !latest ? `Scan ${scan.id}` : running ? "Scan in progress" : "Latest scan";

  return (
    <section aria-labelledby="scan-title" className="sheet overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-4">
        <h2 id="scan-title" className="text-section font-semibold text-ink">{title}</h2>
        <ScanStatusBadge status={scan.status} />
        <p className="text-meta text-mute">
          {latest && <>Scan {scan.id}, </>}started by {starterName(scan)} on {formatDateTime(scan.started_at)}{took ? `, ${took}` : ""}
        </p>
        {!latest && <Button size="sm" variant="ghost" className="sm:ml-auto" onClick={onShowLatest}>Show the latest scan</Button>}
      </header>

      <div className="space-y-5 px-5 pb-5 pt-4">
        {scan.status === "failed" && (
          <Notice tone="danger" title="This scan failed">
            {scan.error || "The backend did not give a reason."} A scan that fails while reading HubSpot changes nothing, so the queue still shows the last good scan.
          </Notice>
        )}
        {running && (
          <div className="space-y-5 rounded-ctl bg-rail/60 p-4">
            <ScanSteps scan={scan} />
            <TriageBar scan={scan} />
            <p className="text-meta text-mute">You can leave this screen. The scan keeps running, and you are told when it finishes.</p>
          </div>
        )}
        <ScanCounts counts={scan.counts} />
        {scan.status === "done" && latest && (
          <Link to="/queue" className="group inline-flex items-center gap-1.5 text-body font-semibold text-primary hover:underline">
            Review the proposals in the review queue
            <ArrowRight size={15} className="nudge" aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  );
}

export default function Scans() {
  const { user } = useAuth();
  const toast = useToast();
  const canStart = can(user, "start_scan");
  const live = useScans();
  const history = useResource((signal) => scanService.list(HISTORY_SIZE, signal), []);
  const [selectedId, setSelectedId] = useState(null);

  useScanFinished(() => history.reload({ silent: true }));

  // The followed scan replaces its row in the history, or tops it once it has just started.
  const rows = useMemo(() => {
    const list = history.data || [];
    const s = live.scan;
    if (!s) return list;
    const at = list.findIndex((x) => x.id === s.id);
    if (at >= 0) return list.map((x) => (x.id === s.id ? s : x));
    return !list.length || s.id > list[0].id ? [s, ...list] : list;
  }, [history.data, live.scan]);

  const selected = rows.find((r) => r.id === selectedId) || rows[0] || null;
  const latestSelected = Boolean(selected && rows[0] && selected.id === rows[0].id);

  const start = async () => {
    const out = await live.start();
    if (out.resumed) toast.info(out.message);
    else if (out.ok) setSelectedId(null);
  };

  const newest = rows[0];
  const context = live.running
    ? `${runningLine(live.scan)}. Each scan reads HubSpot, classifies new and changed tickets and drafts proposals for review.`
    : newest
      ? `Last scan ${newest.status === "failed" ? "failed" : "finished"} ${formatSince(newest.finished_at || newest.started_at)}. Nothing reaches HubSpot until approved proposals are applied.`
      : "Each scan reads HubSpot, classifies new and changed tickets and drafts proposals for review.";

  return (
    <div>
      <PageHeader
        title="Scans"
        context={context}
        actions={canStart ? (
          <Button variant="primary" icon={RefreshCw} loading={live.starting} disabled={live.running} onClick={start} className={live.running ? "[&_svg]:animate-spin" : ""}>
            {live.running ? "Scan running" : "Start a scan"}
          </Button>
        ) : null}
      />

      <div className="space-y-5">
        {live.error && <div role="alert"><Notice tone="danger" title="The scan could not start">{live.error}</Notice></div>}

        {history.error && rows.length === 0 ? (
          <ErrorBanner message={history.error.message} onRetry={() => history.reload()} title="Could not load the scans" />
        ) : !history.data && history.loading ? (
          <div role="status" aria-label="Loading scans" className="space-y-5">
            <Skeleton className="h-56 w-full" />
            <div className="sheet"><TableSkeleton rows={5} cols={7} /></div>
          </div>
        ) : rows.length === 0 ? (
          <div className="sheet">
            <EmptyState
              icon={ScanSearch}
              title="No scan has run yet"
              action={canStart ? <Button variant="primary" icon={RefreshCw} loading={live.starting} onClick={start}>Start the first scan</Button> : null}
            >
              A scan reads every open ticket in HubSpot, classifies it and drafts a proposal. Nothing is written to HubSpot until a Team Lead applies approved proposals.
            </EmptyState>
          </div>
        ) : (
          <>
            {selected && <ScanDetail scan={selected} latest={latestSelected} onShowLatest={() => setSelectedId(null)} />}

            <section aria-labelledby="history-title" className="sheet overflow-hidden">
              <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4">
                <h2 id="history-title" className="text-section font-semibold text-ink">Past scans</h2>
                <p className="text-meta text-mute">The last {rows.length}, newest first. Pick one to see what it found.</p>
              </header>
              <TableWrap bare label="Past scans" className="border-t border-line">
                <Table caption="Past scans, newest first" className="min-w-[860px]">
                  <thead>
                    <tr>
                      <Th className="pl-5">Scan</Th>
                      <Th>Started</Th>
                      <Th>Started by</Th>
                      <Th>Took</Th>
                      <Th>Result</Th>
                      <Th className="text-right">Tickets read</Th>
                      <Th className="text-right">Classified</Th>
                      <Th className="text-right">Need a person</Th>
                      <Th className="pr-5 text-right">Proposals drafted</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => {
                      const chosen = selected?.id === s.id;
                      return (
                        <tr key={s.id} className={cx("transition-colors", chosen ? "bg-medium-soft/45" : "hover:bg-paper")}>
                          <Td className="pl-5">
                            <button type="button" aria-pressed={chosen} onClick={() => setSelectedId(s.id)} className="rounded-sm font-semibold tabular-nums text-primary hover:underline">
                              Scan {s.id}
                            </button>
                          </Td>
                          <Td className="whitespace-nowrap">
                            <span className="tabular-nums">{formatDateTime(s.started_at)}</span>
                            <span className="block text-meta text-mute">{formatSince(s.started_at)}</span>
                          </Td>
                          <Td className="max-w-[12rem] truncate" title={s.started_by_email || "Started by the system"}>{starterName(s)}</Td>
                          <Td className="whitespace-nowrap tabular-nums">{s.status === "running" ? <span className="text-mute">Running</span> : formatDuration(s.started_at, s.finished_at)}</Td>
                          <Td><ScanStatusBadge status={s.status} /></Td>
                          <Td className="text-right tabular-nums">{figure(s.counts?.tickets_read)}</Td>
                          <Td className="text-right tabular-nums">{figure(s.status === "running" ? s.counts?.triaged_so_far : s.counts?.triaged)}</Td>
                          <Td className="text-right tabular-nums">{figure(needPerson(s.counts))}</Td>
                          <Td className="pr-5 text-right tabular-nums">{figure(s.counts?.proposals_drafted)}</Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
