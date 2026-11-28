import { useCallback, useEffect, useRef, useState } from "react";
import { ChatRequestError, checkMessage, streamChat } from "../../services/chatService";
import { CONNECTION_LOST, CUT_OFF, applyStreamEvent, isOpen, newReply } from "./chatState";

// One conversation with the assistant. `phase` is "idle", "connecting" (sent, not yet accepted)
// or "streaming". The thread_id from the first answer goes back with every follow-up, so the
// assistant remembers the conversation until "New conversation" drops it.
export function useChat() {
  const [turns, setTurns] = useState([]);
  const [threadId, setThreadId] = useState(null);
  const [draft, setDraft] = useState("");
  const [inputError, setInputError] = useState(null);
  const [notSent, setNotSent] = useState(null);
  const [phase, setPhase] = useState("idle");
  const controllerRef = useRef(null);
  const nextId = useRef(1);

  // Signing out unmounts the panel: stop reading an answer nobody will see.
  useEffect(() => {
    const controllers = controllerRef;
    return () => controllers.current?.abort();
  }, []);

  const changeDraft = useCallback((text) => {
    setDraft(text);
    setInputError(null);
  }, []);

  const send = useCallback(async () => {
    if (controllerRef.current) {
      setInputError("Wait for this answer to finish, or stop it.");
      return;
    }
    const problem = checkMessage(draft);
    if (problem) {
      setInputError(problem);
      return;
    }

    const message = draft.trim();
    const askedId = nextId.current++;
    const reply = newReply(nextId.current++);
    setTurns((list) => [...list, { id: askedId, role: "user", text: message }, reply]);
    setDraft("");
    setInputError(null);
    setNotSent(null);
    setPhase("connecting");

    const controller = new AbortController();
    controllerRef.current = controller;
    const update = (change) => setTurns((list) => list.map((t) => (t.id === reply.id ? change(t) : t)));
    // Put the question back for another try, unless a new one is already being typed.
    const giveBack = () => setDraft((current) => (current.trim() ? current : message));
    let finished = false;

    try {
      await streamChat({
        message,
        threadId,
        signal: controller.signal,
        onOpen: () => setPhase("streaming"),
        onEvent: (event, data) => {
          if ((event === "thread" || event === "done") && data.thread_id) setThreadId(data.thread_id);
          if (event === "done" || event === "error") finished = true;
          if (event === "error") giveBack();
          update((turn) => applyStreamEvent(turn, event, data));
        },
      });
      if (!finished) {
        update((turn) => (isOpen(turn) ? { ...turn, status: "error", error: CUT_OFF } : turn));
        giveBack();
      }
    } catch (error) {
      if (controller.signal.aborted) {
        update((turn) => (isOpen(turn) ? { ...turn, status: "stopped" } : turn));
      } else if (error instanceof ChatRequestError) {
        // Refused before the answer started (422, 503 and so on): the question never reached the
        // model, so it leaves the conversation and goes back into the box with the reason.
        setTurns((list) => list.filter((t) => t.id !== askedId && t.id !== reply.id));
        giveBack();
        setNotSent({ message: error.message, threadProblem: Boolean(error.fieldErrors.thread_id) });
      } else {
        update((turn) => (isOpen(turn) ? { ...turn, status: "error", error: CONNECTION_LOST } : turn));
        giveBack();
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setPhase("idle");
      }
    }
  }, [draft, threadId]);

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  const newConversation = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setTurns([]);
    setThreadId(null);
    setNotSent(null);
    setInputError(null);
    setPhase("idle");
  }, []);

  return {
    turns, threadId, draft, inputError, notSent, phase,
    busy: phase !== "idle",
    changeDraft, send, stop, newConversation,
  };
}
