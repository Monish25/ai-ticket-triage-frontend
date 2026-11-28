import { Fragment, memo, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Ban, Check, ChevronDown, Copy, Lightbulb, ListChecks, Loader2, Search, SearchX, Sparkles, Square } from "lucide-react";
import { Notice } from "../ui/controls";
import { useAuth } from "../../context/AuthContext";
import { cx } from "../../lib/cx";
import { MESSAGE_MAX, messageLength, tooLongMessage } from "../../services/chatService";
import { TOOL_LABELS, activitySummary, isAppLookup, thinkingTitle, ticketCount, timelineOf } from "./chatState";
import { Markdown } from "./Markdown";
import { useChatContext } from "./chatContext";

// Example questions per role: the HubSpot tickets, and the help desk's own records (proposals,
// the team) that each role can see.
const EXAMPLES = {
  team_lead: [
    "Which proposals did I approve this week?",
    "Who in my department is on leave or over capacity?",
    "How many urgent or high priority tickets are still open?",
  ],
  support_agent: [
    "Which tickets are proposed for me, and when should I start them?",
    "Which of my open tickets has waited the longest?",
    "What is my load against my capacity?",
  ],
  default: [
    "How many urgent or high priority tickets are still open?",
    "Which proposals are still waiting for a decision?",
    "Who is on leave this week?",
  ],
};

const count = (value) => Number(value ?? 0).toLocaleString("en-IN");
// Space kept above a new question when it is scrolled to the top of the conversation.
const TOP_GAP = 16;

// The same limit as the review queue; the backend applies it to every search.
function scopeNote(user) {
  if (user?.role === "support_agent") return "It sees only the tickets and proposals that are yours.";
  if (user?.role === "team_lead") {
    const department = user.department_label ? `the ${user.department_label} department` : "your department";
    return `It sees ${department}, and tickets with no department yet.`;
  }
  return "It sees every department.";
}

// For screen readers: one short line when something changes, never the answer token by token.
function announcement(turns, phase, notSent) {
  if (notSent) return `Your question was not sent. ${notSent.message}`;
  if (phase === "connecting") return "Sending your question.";
  if (phase === "streaming") return "The assistant is answering.";
  const last = turns[turns.length - 1];
  if (last?.status === "done") return "The assistant has answered.";
  if (last?.status === "error") return last.error;
  if (last?.status === "stopped") return "Answer stopped.";
  return "";
}

// A conversation in a centred reading column: your questions as bubbles on the right, each answer
// as a card with three layers that never blur together. On top, a quiet strip for what the
// assistant did (live while it works, one line once it is done); in the middle, the answer; at the
// foot, the HubSpot searches the answer rests on. `className` sets the height.
export default function ChatAssistant({ className }) {
  const { user } = useAuth();
  const chat = useChatContext();
  const bodyRef = useRef(null);
  const spacerRef = useRef(null);
  const inputRef = useRef(null);
  // Set when a question is sent: the next render scrolls that question to the top of the view.
  const anchorRef = useRef(false);
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  const hasTurns = chat.turns.length > 0;

  // Arriving on the screen puts the cursor in the question box and shows the newest message.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return undefined;
    const onScroll = () => setAwayFromEnd(body.scrollHeight - body.scrollTop - body.clientHeight > 48);
    body.addEventListener("scroll", onScroll, { passive: true });
    // An answer growing below the view moves the end without a scroll event, so watch its size
    // too: "Jump to the latest" appears as soon as there is more below.
    const grows = new ResizeObserver(onScroll);
    if (body.firstElementChild) grows.observe(body.firstElementChild);
    if (body.querySelector("ol")) body.scrollTop = body.scrollHeight;
    inputRef.current?.focus({ preventScroll: true });
    return () => {
      body.removeEventListener("scroll", onScroll);
      grows.disconnect();
    };
  }, []);

  // Like a chat app: a new question moves to the top of the view and its answer grows below it,
  // so a long answer is read from its start instead of being chased to the bottom. The spacer
  // under the list leaves room for that while the answer is still shorter than the view.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const spacer = spacerRef.current;
    if (!body || !spacer) return;
    const questions = body.querySelectorAll("[data-question]");
    const question = questions[questions.length - 1];
    if (!question) {
      spacer.style.height = "0px";
      return;
    }
    // Measured without the spacer, and without collapsing it first: shrinking it for a moment
    // could pull the reader's scroll position back while they read.
    const below = body.scrollHeight - spacer.offsetHeight - question.offsetTop;
    spacer.style.height = `${Math.max(0, body.clientHeight - below - TOP_GAP)}px`;
    if (anchorRef.current) {
      anchorRef.current = false;
      body.scrollTop = question.offsetTop - TOP_GAP;
    }
    // The answer may now reach below the view: let the scroll handler decide whether
    // "Jump to the latest" shows, as it does when the reader scrolls.
    body.dispatchEvent(new Event("scroll"));
  }, [chat.turns]);

  const toLatest = () => {
    const body = bodyRef.current;
    if (!body) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    body.scrollTo({ top: body.scrollHeight, behavior: calm ? "auto" : "smooth" });
  };

  const submit = (event) => {
    event?.preventDefault();
    anchorRef.current = true;
    chat.send();
  };

  const pickExample = (question) => {
    chat.changeDraft(question);
    inputRef.current?.focus();
  };

  return (
    <section aria-label="Conversation with the assistant" className={cx("relative flex min-h-0 flex-col", className)}>
      {/* `relative` keeps the screen-reader-only labels inside this scroll box; without it they
          are placed against the section and stretch the whole page as the conversation grows. */}
      <div ref={bodyRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cx("mx-auto flex w-full max-w-4xl flex-col px-4 sm:px-6", hasTurns ? "pt-6" : "min-h-full justify-center py-10")}>
          {hasTurns ? (
            <ol aria-label="Conversation" className="space-y-7 pb-6">
              {chat.turns.map((turn) =>
                turn.role === "user" ? <UserTurn key={turn.id} text={turn.text} /> : <AssistantTurn key={turn.id} turn={turn} />,
              )}
            </ol>
          ) : (
            <Welcome user={user} onPick={pickExample} />
          )}
          <div ref={spacerRef} aria-hidden="true" />
        </div>
      </div>
      {awayFromEnd && hasTurns && (
        <div className="pointer-events-none absolute inset-x-0 bottom-32 flex justify-center">
          <button type="button" onClick={toLatest} className="stock fade-in pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-cell font-semibold">
            <ArrowDown size={15} aria-hidden="true" />
            Jump to the latest
          </button>
        </div>
      )}
      <div className="px-4 pb-2 pt-2 sm:px-6">
        <div className="mx-auto w-full max-w-4xl">
          <Composer chat={chat} inputRef={inputRef} onSubmit={submit} />
          <p className="mt-2 text-center text-meta text-mute">
            The assistant can be wrong. Open the ticket before acting on anything important.
          </p>
        </div>
      </div>
      <p role="status" className="sr-only">{announcement(chat.turns, chat.phase, chat.notSent)}</p>
    </section>
  );
}

// Dashed blue, the house mark for something an AI wrote.
function AiMark({ className }) {
  return (
    <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-full border border-dashed border-ai bg-ai-soft text-ai", className)}>
      <Sparkles size={15} />
    </span>
  );
}

function Welcome({ user, onPick }) {
  return (
    <div className="text-center">
      <AiMark className="mx-auto h-11 w-11" />
      <h2 className="mt-4 text-title font-semibold tracking-[-0.03em] text-ink">What would you like to know?</h2>
      <p className="mx-auto mt-2 max-w-xl text-body text-ink-2">
        Ask in plain words about HubSpot tickets, proposals and the team. The assistant looks them up and answers from what it finds. {scopeNote(user)}
      </p>
      <ul aria-label="Example questions" className="mt-6 flex flex-wrap justify-center gap-2">
        {(EXAMPLES[user?.role] || EXAMPLES.default).map((question) => (
          <li key={question}>
            <button type="button" onClick={() => onPick(question)} className="stock rounded-full px-3.5 py-2 text-cell font-medium text-ink-2 hover:text-ink">
              {question}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The composer: a rounded box that grows with the question, a round send button inside it that
// turns into Stop while an answer streams. Enter sends; Shift+Enter starts a new line.
function Composer({ chat, inputRef, onSubmit }) {
  const { draft, inputError, notSent, phase, busy } = chat;
  const length = messageLength(draft.trim());
  const tooLong = length > MESSAGE_MAX;
  const nearLimit = length > MESSAGE_MAX * 0.8;
  const error = inputError || (tooLong ? tooLongMessage(length) : null);

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      {notSent && (
        <Notice tone="danger" title="Your question was not sent">
          {notSent.message}
          {notSent.threadProblem && " Start a new conversation to carry on."}
        </Notice>
      )}
      <div
        className={cx(
          "rounded-[22px] border bg-card shadow-[0_1px_2px_oklch(20%_0.014_255/0.05),0_8px_24px_-12px_oklch(20%_0.014_255/0.22)] transition-[border-color] duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
          error ? "border-danger" : "border-line-strong",
        )}
      >
        <label htmlFor="assistant-question" className="sr-only">Your question</label>
        <textarea
          id="assistant-question"
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(event) => chat.changeDraft(event.target.value)}
          onKeyDown={onKeyDown}
          readOnly={phase === "connecting"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "assistant-question-error" : "assistant-question-hint"}
          placeholder="Ask about tickets, for example: how many urgent tickets are still open?"
          className="block max-h-48 min-h-[3.25rem] w-full resize-none bg-transparent px-4 pt-3.5 text-body text-ink outline-none placeholder:text-mute [field-sizing:content]"
        />
        <div className="flex items-center justify-between gap-3 px-3 pb-2.5">
          <p id="assistant-question-hint" className={cx("pl-1 text-meta tabular-nums", tooLong ? "text-danger" : "text-mute")}>
            {nearLimit ? count(length) + " of " + count(MESSAGE_MAX) + " characters" : "Enter to send, Shift+Enter for a new line"}
          </p>
          {busy ? (
            <button type="button" onClick={chat.stop} aria-label="Stop the answer" title="Stop" className="stock stock--ink grid h-9 w-9 shrink-0 place-items-center rounded-full">
              <Square size={13} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" aria-label="Send" title="Send" disabled={length === 0 || tooLong || phase === "connecting"} className="stock stock--primary grid h-9 w-9 shrink-0 place-items-center rounded-full">
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {error && <p id="assistant-question-error" className="px-3 text-meta text-danger">{error}</p>}
    </form>
  );
}

const UserTurn = memo(function UserTurn({ text }) {
  return (
    <li data-question className="flex justify-end">
      <div className="max-w-[80%] rounded-3xl rounded-br-md bg-paper-3 px-4 py-2.5 text-body text-ink">
        <span className="sr-only">You asked: </span>
        <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</span>
      </div>
    </li>
  );
});

const AssistantTurn = memo(function AssistantTurn({ turn }) {
  const { status, steps, answer, usage, error } = turn;
  const live = status === "connecting" || status === "streaming";
  const items = timelineOf(steps);
  // While it streams, everything the model has written so far is the answer; the searches and
  // thinking go to the strip above. Once done, the backend's own answer replaces it.
  const streamed = items.filter((i) => i.kind === "text").map((i) => i.text).join("\n\n");
  const body = status === "done" ? answer : streamed;

  return (
    <li className="flex gap-3">
      <AiMark className="mt-1 h-8 w-8" />
      <div className="min-w-0 flex-1">
        <p className="mb-1.5 flex items-baseline gap-2 text-meta">
          <span className="font-semibold text-ink">Assistant</span>
          <span className="text-mute">{live ? "working" : "AI answer"}</span>
        </p>
        <article className="sheet overflow-hidden">
          <Activity turn={turn} items={items} />
          {(body || status === "error" || status === "stopped") && (
            <div className="space-y-3 px-4 py-3.5">
              {body && <Markdown className="text-body text-ink">{body}</Markdown>}
              {status === "error" && <Notice tone="danger" title="The answer did not finish">{error}</Notice>}
              {status === "stopped" && <p className="text-cell text-mute">You stopped this answer, so it may be incomplete.</p>}
            </div>
          )}
          {status === "done" && <Sources steps={steps} answer={answer} usage={usage} />}
        </article>
      </div>
    </li>
  );
});

// ---------------------------------------------------------------------------
// The strip above the answer: what the assistant did
// ---------------------------------------------------------------------------

function Activity({ turn, items }) {
  const { status, steps, usage } = turn;
  const live = status === "connecting" || status === "streaming";
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const process = items.filter((i) => i.kind !== "text");

  if (live) {
    const last = steps[steps.length - 1];
    const waiting = status === "connecting" || !last || last.type === "search" || last.type === "search_refused";
    return (
      <ol aria-label="What the assistant is doing" className="space-y-1.5 bg-rail/70 px-4 py-2.5">
        {process.map((item) => (
          <li key={item.key}>
            {item.kind === "thinking"
              ? <LiveThinking text={item.text} active={item.index === steps.length - 1} />
              : <SearchLine tool={item.call?.tool ?? item.result?.tool} result={item.result} settled={false} />}
          </li>
        ))}
        {waiting && (
          <li><Line icon={Loader2} spin>{status === "connecting" ? "Sending your question…" : "Thinking…"}</Line></li>
        )}
        {!waiting && last?.type === "text" && <li><Line icon={Loader2} spin>Writing the answer…</Line></li>}
      </ol>
    );
  }

  return (
    <div className="border-b border-line bg-rail/70">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-2 text-left text-cell text-ink-2 transition-colors hover:bg-paper-3/60 hover:text-ink"
      >
        <ListChecks size={15} className="shrink-0 text-ai" aria-hidden="true" />
        <span className="min-w-0 flex-1">{activitySummary(steps)}</span>
        {usage?.seconds !== undefined && <span className="hidden text-meta tabular-nums text-mute sm:inline">{Number(usage.seconds).toFixed(1)} s</span>}
        <span className="text-meta font-semibold text-ink-2">{open ? "Hide steps" : "Show steps"}</span>
        <ChevronDown size={15} className={cx("shrink-0 text-mute transition-transform duration-150", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="fade-in space-y-4 border-t border-line bg-card px-4 py-3.5">
          {process.length ? (
            <ol className="relative space-y-3.5 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-px before:bg-line-strong">
              {process.map((item, index) => <StepDetail key={item.key} item={item} number={index + 1} />)}
            </ol>
          ) : (
            <p className="text-cell text-mute">It answered straight away, without searching HubSpot.</p>
          )}
          {usage && <Usage usage={usage} />}
        </div>
      )}
    </div>
  );
}

function Line({ icon: Icon, spin = false, iconClassName = "text-mute", children }) {
  return (
    <p className="flex items-start gap-2 text-cell text-ink-2">
      <Icon size={14} className={cx("mt-[3px] shrink-0", spin && "animate-spin motion-reduce:animate-none", iconClassName)} aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

// While the model thinks, one line names what it is thinking about; the full text is in the steps.
function LiveThinking({ text, active }) {
  const title = thinkingTitle(text);
  return (
    <Line icon={active ? Loader2 : Lightbulb} spin={active} iconClassName="text-ai">
      {title ? <>Thinking: <span className="text-ink">{title}</span></> : active ? "Thinking…" : "Thought it over"}
    </Line>
  );
}

function SearchLine({ tool, result, settled }) {
  const app = isAppLookup(result ?? { tool });
  if (!result) {
    if (settled) return <Line icon={SearchX}>The search did not finish.</Line>;
    const doing = app ? "Checking the help desk records…" : tool === "get_ticket" ? "Reading a ticket in HubSpot…" : "Searching HubSpot…";
    return <Line icon={Loader2} spin iconClassName="text-ai">{doing}</Line>;
  }
  if (result.type === "search_refused") {
    return <Line icon={Ban} iconClassName="text-warning">{app ? "Look-up not run" : "Search not sent to HubSpot"}</Line>;
  }
  const found = ticketCount(result.total, result.tool);
  return (
    <Line icon={app ? ListChecks : Search}>
      {app ? "Checked " : "Searched HubSpot for "}<span className="text-ink">{result.query}</span>{" "}
      <span className="whitespace-nowrap text-mute">({found ?? "HubSpot could not run it"})</span>
    </Line>
  );
}

// The backend's reason already opens with "The search was not sent to HubSpot:"; say it once.
const refusedReason = (reason) => String(reason || "").replace(/^the search was not sent to hubspot:\s*/i, "");

function Json({ label, value }) {
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-meta font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronDown size={13} className="-rotate-90 text-mute transition-transform duration-150 group-open:rotate-0" aria-hidden="true" />
        {label}
      </summary>
      <pre className="mt-1 max-h-56 overflow-auto rounded-ctl bg-rail p-2 font-mono text-meta text-ink-2">
        {JSON.stringify(value ?? {}, null, 2)}
      </pre>
    </details>
  );
}

// One step of the timeline: a thought, or a search with what it found. The raw request sits one
// more click away, so the steps read as sentences first.
function StepDetail({ item, number }) {
  let icon = Search;
  let title;
  let body;
  if (item.kind === "thinking") {
    icon = Lightbulb;
    title = thinkingTitle(item.text) || "Thought it over";
    body = <Markdown className="text-cell text-ink-2">{item.text}</Markdown>;
  } else {
    const { call, result } = item;
    const tool = TOOL_LABELS[call?.tool ?? result?.tool] ?? call?.tool ?? "Search";
    if (!result) {
      icon = SearchX;
      title = `${tool}: did not finish`;
    } else if (result.type === "search_refused") {
      icon = Ban;
      title = "Search not sent to HubSpot";
      body = <p className="text-cell text-ink-2">{refusedReason(result.reason)}</p>;
    } else {
      title = `${tool}: ${ticketCount(result.total, result.tool) ?? "HubSpot could not run it"}`;
      body = (
        <>
          <p className="text-cell text-ink">{result.query}</p>
          {result.error && <p className="text-cell text-danger">{result.error}</p>}
        </>
      );
    }
    body = (
      <div className="space-y-1.5">
        {body}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {call?.args && <Json label="What it asked for" value={call.args} />}
          {result?.request && <Json label={isAppLookup(result) ? "Exact look-up" : "Exact request sent to HubSpot"} value={result.request} />}
        </div>
      </div>
    );
  }
  const Icon = icon;
  return (
    <li className="relative flex gap-3">
      <span className="relative z-[1] grid h-5 w-5 shrink-0 place-items-center rounded-full bg-card text-ai ring-1 ring-line-strong">
        <Icon size={11} strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-cell font-semibold text-ink"><span className="sr-only">Step {number}: </span>{title}</p>
        {body}
      </div>
    </li>
  );
}

function Usage({ usage }) {
  const rows = [
    ["Model", usage.model || "Not reported"],
    ["Model calls", count(usage.model_calls)],
    ["Input tokens", `${count(usage.input_tokens)} (${count(usage.cached_tokens)} from the prompt cache)`],
    ["Output tokens", `${count(usage.output_tokens)} (${count(usage.reasoning_tokens)} of them thinking)`],
    ["Total tokens", count(usage.total_tokens)],
    ["Time", `${Number(usage.seconds ?? 0).toFixed(1)} s`],
  ];
  return (
    <div className="border-t border-line pt-3">
      <p className="text-meta font-semibold text-ink-2">What this answer took</p>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-cell">
        {rows.map(([label, value]) => (
          <Fragment key={label}>
            <dt className="text-mute">{label}</dt>
            <dd className="tabular-nums text-ink-2">{value}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The foot of the answer: what it rests on
// ---------------------------------------------------------------------------

function Sources({ steps, answer }) {
  const searches = steps.filter((s) => s.type === "search" || s.type === "search_refused");
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
      {searches.length ? (
        <>
          <span className="text-meta text-mute">Based on</span>
          {searches.map((s, index) => (
            <span
              key={s.tool_call_id ?? index}
              title={s.type === "search_refused" ? refusedReason(s.reason) : s.query}
              className={cx(
                "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-meta",
                s.type === "search_refused" ? "border-warning/35 bg-warning-soft text-warning" : "border-line bg-paper text-ink-2",
              )}
            >
              {s.type === "search_refused" ? <Ban size={12} aria-hidden="true" /> : <Search size={12} className="shrink-0 text-mute" aria-hidden="true" />}
              <span className="truncate">{s.type === "search_refused" ? "A search that was not sent" : s.query}</span>
              {s.type === "search" && <span className="shrink-0 font-semibold tabular-nums text-ink">{ticketCount(s.total, s.tool) ?? "failed"}</span>}
            </span>
          ))}
        </>
      ) : (
        <span className="text-meta text-mute">Answered without a search</span>
      )}
      <CopyAnswer text={answer} />
    </div>
  );
}

function CopyAnswer({ text }) {
  const [copied, setCopied] = useState(false);
  if (!text) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" onClick={copy} className="stock stock--flat ml-auto inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-meta font-semibold text-ink-2 hover:text-ink">
      {copied ? <Check size={13} className="text-success" aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}
