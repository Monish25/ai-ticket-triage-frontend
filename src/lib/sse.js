// Server-Sent Events read by hand, because the browser's EventSource can only GET and
// POST /chat/stream needs a body. Follows the WHATWG event-stream rules: a line ends in \n,
// \r\n or \r; a blank line sends the event; a line starting with ":" is a comment (a keep-alive
// ping); an event with no data line is dropped. `id` and `retry` are ignored, because a chat
// answer is never resumed.
export function createEventStreamParser(onMessage) {
  let buffer = "";
  let type = "";
  let data = [];
  let hasData = false;

  function readLine(line) {
    if (line === "") {
      if (hasData) onMessage({ event: type || "message", data: data.join("\n") });
      type = "";
      data = [];
      hasData = false;
      return;
    }
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") type = value;
    else if (field === "data") {
      data.push(value);
      hasData = true;
    }
  }

  return {
    push(chunk) {
      buffer += chunk;
      let start = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        const ch = buffer[i];
        if (ch !== "\n" && ch !== "\r") continue;
        // A \r at the very end may be the first half of \r\n: wait for the next chunk.
        if (ch === "\r" && i === buffer.length - 1) break;
        readLine(buffer.slice(start, i));
        if (ch === "\r" && buffer[i + 1] === "\n") i += 1;
        start = i + 1;
      }
      buffer = buffer.slice(start);
    },
    // At the end of the stream: an event that no blank line closed is dropped, as the rules say.
    end() {
      if (buffer.endsWith("\r")) readLine(buffer.slice(0, -1));
      buffer = "";
    },
  };
}

// Reads a fetch() response body to the end, calling onMessage({ event, data }) for each event.
// Rejects when the connection drops or the request's AbortSignal fires.
export async function readEventStream(body, onMessage) {
  const parser = createEventStreamParser(onMessage);
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      parser.push(value);
    }
    parser.end();
  } finally {
    reader.releaseLock();
  }
}
