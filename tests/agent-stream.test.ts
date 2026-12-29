import {afterEach, expect, test, vi} from "vitest";
import {applyStreamEvent, emptyLive, parseEvents, streamAgent, type StreamEvent} from "@/lib/agent-stream";

afterEach(() => vi.unstubAllGlobals());

function sse(...events: [string, unknown][]) {
 return events.map(([kind, value]) => `event: ${kind}\ndata: ${JSON.stringify(value)}\n\n`).join("");
}

function streamed(chunks: string[], status = 200) {
 const body = new ReadableStream<Uint8Array>({start(controller) {
  for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
  controller.close();
 }});
 return new Response(body, {status, headers: {"content-type": "text/event-stream"}});
}

test("parses events across chunk boundaries and skips comments", () => {
 const text = ": stream open\n\n" + sse(["text", "Hel"], ["text", "lo"]);
 const first = parseEvents(text.slice(0, 30));
 const second = parseEvents(first.rest + text.slice(30));
 expect([...first.events, ...second.events]).toEqual([{kind: "text", value: "Hel"}, {kind: "text", value: "lo"}]);
 expect(second.rest).toBe("");
});

test("live state follows tools, commentary resets, searches and streamed text", () => {
 const events: StreamEvent[] = [
  {kind: "status", value: "thinking"}, {kind: "text", value: "Let me check."}, {kind: "step", value: null},
  {kind: "tool", value: "List projects"}, {kind: "search", value: null}, {kind: "search", value: null},
  {kind: "text", value: "You have "}, {kind: "text", value: "one project."},
 ];
 const live = events.reduce(applyStreamEvent, emptyLive);
 expect(live).toEqual({text: "You have one project.", steps: ["List projects", "Searched the web"], searching: false, thinking: false});
 expect(applyStreamEvent(live, {kind: "reset", value: null}).text).toBe("");
});

test("streamAgent relays events and resolves with the saved conversation", async () => {
 const saved = {id: "c", title: "Chat", project_id: null, revision: 1, busy: false, events: [], attachments: []};
 const fetch = vi.fn().mockResolvedValue(streamed([sse(["tool", "List projects"], ["text", "Hi"]).slice(0, 20), sse(["tool", "List projects"], ["text", "Hi"]).slice(20) + sse(["done", saved])]));
 vi.stubGlobal("fetch", fetch);
 document.cookie = "csrf=token-1";
 const seen: StreamEvent[] = [];
 await expect(streamAgent("/agent/conversations/c/messages/stream/", {text: "hi"}, event => seen.push(event))).resolves.toEqual(saved);
 expect(seen).toEqual([{kind: "tool", value: "List projects"}, {kind: "text", value: "Hi"}]);
 const [url, init] = fetch.mock.calls[0];
 expect(url).toBe("/api/v1/agent/conversations/c/messages/stream/");
 expect(new Headers(init.headers).get("X-CSRF-Token")).toBe("token-1");
});

test("streamAgent rejects with the API message before streaming and with stream errors", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({message: "This conversation is busy"}, {status: 409})));
 await expect(streamAgent("/x/", {}, () => {})).rejects.toMatchObject({message: "This conversation is busy", status: 409});
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamed([sse(["error", {status: 503, message: "Out of credits"}])])));
 await expect(streamAgent("/x/", {}, () => {})).rejects.toMatchObject({message: "Out of credits", status: 503});
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamed([sse(["text", "partial"])])));
 await expect(streamAgent("/x/", {}, () => {})).rejects.toThrow(/closed before the reply finished/);
});
