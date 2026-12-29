import { ApiError, errorFrom, requestHeaders } from "@/lib/api";
import type { AgentConversation } from "@/lib/agent-types";

// Live view of a turn while it streams. The saved conversation (from "done") replaces it.
export type LiveReply = {
  text: string;        // The answer streaming in now.
  steps: string[];     // Tool steps already started, in order ("List projects", …).
  searching: boolean;  // A web search is running.
  thinking: boolean;   // Waiting for the model's next output.
};

export const emptyLive: LiveReply = { text: "", steps: [], searching: false, thinking: true };

export type StreamEvent =
  | { kind: "status" | "step" | "reset" | "search"; value: unknown }
  | { kind: "text" | "tool" | "call"; value: string }
  | { kind: "done"; value: AgentConversation | { deleted: true } }
  | { kind: "error"; value: { status: number; message: string } };

export function applyStreamEvent(live: LiveReply, event: StreamEvent): LiveReply {
  switch (event.kind) {
    case "status": return { ...live, thinking: true };
    case "text": return { ...live, text: live.text + event.value, thinking: false, searching: false };
    case "reset": return { ...live, text: "" };
    // Text before tool calls is working commentary; the answer comes after the tools.
    case "step": return { ...live, text: "", thinking: true };
    case "tool": return { ...live, steps: [...live.steps, event.value], thinking: true, searching: false };
    case "search": return live.searching ? live : { ...live, searching: true, thinking: false, steps: live.steps.includes("Searched the web") ? live.steps : [...live.steps, "Searched the web"] };
    default: return live;
  }
}

/** Splits a server-sent event stream into events; keeps any partial block for the next chunk. */
export function parseEvents(buffer: string): { events: StreamEvent[]; rest: string } {
  const blocks = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: StreamEvent[] = [];
  for (const block of blocks) {
    let kind = "";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) kind = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (!kind || !data.length) continue; // Comments and keep-alives.
    try {
      events.push({ kind, value: JSON.parse(data.join("\n")) } as StreamEvent);
    } catch { /* A malformed event is skipped; "done" carries the authoritative state. */ }
  }
  return { events, rest };
}

/**
 * POSTs to an agent streaming endpoint and relays its events. Resolves with the saved
 * conversation (or {deleted: true} after an approved delete of the conversation's data).
 * Errors before streaming (busy, rate limit, stale approval) reject with the API's message.
 */
export async function streamAgent(
  path: string,
  body: unknown,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<AgentConversation | { deleted: true }> {
  const options: RequestInit = { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) };
  const response = await fetch(`/api/v1${path}`, {
    ...options, headers: requestHeaders(options), credentials: "same-origin", cache: "no-store", signal,
  });
  if (!response.ok) throw await errorFrom(response);
  if (!response.body) throw new ApiError("Streaming is not available in this browser.", 0);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parsed = parseEvents(buffer + value);
    buffer = parsed.rest;
    for (const event of parsed.events) {
      if (event.kind === "done") return event.value as AgentConversation | { deleted: true };
      if (event.kind === "error") throw new ApiError(event.value.message, event.value.status);
      onEvent(event);
    }
  }
  throw new ApiError("The live connection closed before the reply finished. Refresh to see saved progress.", 0);
}

export async function streamMessage(
  conversationId: string,
  body: { text: string; client_request_id: string },
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<AgentConversation> {
  const value = await streamAgent(`/agent/conversations/${conversationId}/messages/stream/`, body, onEvent, signal);
  if ("deleted" in value) throw new ApiError("This conversation is no longer available.", 404);
  return value;
}
