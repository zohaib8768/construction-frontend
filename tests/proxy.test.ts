// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/v1/[...path]/route";

const projectId = "a1234567-89ab-4cde-8fab-0123456789ab";
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test.each([
  ["POST", ["projects", projectId, "assistant"], 130000],
  ["POST", ["projects", projectId, "assistant", "briefs"], 130000],
  ["POST", ["projects", projectId, "ifc-models", projectId, "edit-preview"], 130000],
  ["POST", ["projects", projectId, "ifc-models", projectId, "edits"], 130000],
  ["POST", ["projects", projectId, "site-registrations", "review-candidates"], 130000],
  ["GET", ["projects", projectId, "ifc-models", projectId, "edits"], 30000],
  ["POST", ["projects", projectId, "ifc-models", "invalid", "edits"], 30000],
  ["POST", ["projects", projectId, "ifc-models", projectId, "edits", "extra"], 30000],
  ["POST", ["projects", projectId, "site-registrations", "review-candidates", "extra"], 30000],
  ["POST", ["agent", "conversations", projectId, "messages"], 210000],
  ["POST", ["agent", "conversations", projectId, "tools"], 210000],
  ["POST", ["agent", "conversations", projectId, "actions", projectId, "confirm"], 210000],
  ["POST", ["agent", "conversations", projectId, "actions", projectId, "cancel"], 210000],
  ["POST", ["agent", "conversations", "invalid", "messages"], 30000],
  ["POST", ["agent", "conversations", projectId, "messages", "extra"], 30000],
  ["GET", ["agent", "conversations", projectId, "messages"], 30000],
  ["GET", ["projects", projectId, "assistant"], 30000],
  ["POST", ["projects", projectId, "assistant", "status"], 30000],
  ["POST", ["projects", projectId, "assistant", "unknown"], 30000],
  ["POST", ["projects", projectId, "assistant", "briefs", "extra"], 30000],
  ["POST", ["projects", "invalid-id", "assistant"], 30000],
  ["POST", ["projects", projectId, "concept-models"], 30000],
  ["POST", ["other", projectId, "assistant"], 30000],
] as const)("%s %j uses only its allowed proxy timeout", async (method, path, milliseconds) => {
  const signal = new AbortController().signal; const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(signal);
  const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } })); vi.stubGlobal("fetch", fetcher);
  const request = new NextRequest(`http://localhost:3000/api/v1/${path.join("/")}/`, { method, ...(method === "POST" ? { body: "{}" } : {}) });
  const response = await (method === "POST" ? POST : GET)(request, { params: Promise.resolve({ path: [...path] }) });
  expect(response.status).toBe(200); expect(timeout).toHaveBeenCalledExactlyOnceWith(milliseconds); expect(fetcher.mock.calls[0][1].signal).toBe(signal);
});

test("noncanonical assistant URL spellings retain the ordinary timeout", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(new AbortController().signal);
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("{}")));
  const path = ["projects", projectId, "assistant"];
  for (const pathname of [`/api/v1/projects/${projectId}/assistant`, `/api/v1/projects/${projectId}/%61ssistant/`]) {
    await POST(new NextRequest(`http://localhost:3000${pathname}`, { method: "POST", body: "{}" }), { params: Promise.resolve({ path }) });
  }
  expect(timeout.mock.calls).toEqual([[30000], [30000]]);
});

test("long-running assistant proxy keeps streamed payload, CSRF/session headers and upstream response headers", async () => {
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(new AbortController().signal);
  const upstreamHeaders = new Headers({ "Content-Type": "application/json", "Content-Disposition": "inline", "Content-Security-Policy": "default-src 'none'", "X-Request-ID": "request-reference", "X-Content-Type-Options": "nosniff", "X-Report-SHA256": "report-byte-hash", "X-Content-SHA256": "content-byte-hash", "X-Untrusted-Header": "omit" });
  upstreamHeaders.append("Set-Cookie", "session=renewed-test-session; HttpOnly; Path=/"); upstreamHeaders.append("Set-Cookie", "csrf=renewed-test-token; Path=/");
  const fetcher = vi.fn().mockResolvedValue(new Response('{"id":"saved-interaction"}', { status: 201, headers: upstreamHeaders })); vi.stubGlobal("fetch", fetcher);
  const request = new NextRequest(`http://localhost:3000/api/v1/projects/${projectId}/assistant/briefs/?context=local`, {
    method: "POST", body: '{"brief":"Quoted dimensions"}', headers: { Cookie: "session=test-session", "Content-Type": "application/json", Origin: "http://localhost:3000", "X-CSRF-Token": "test-token", "Content-Length": "29", "X-Untrusted-Header": "omit" },
  });
  const response = await POST(request, { params: Promise.resolve({ path: ["projects", projectId, "assistant", "briefs"] }) });
  const [target, options] = fetcher.mock.calls[0];
  expect(target).toBe(`http://api:8000/api/v1/projects/${projectId}/assistant/briefs/?context=local`);
  expect(options).toMatchObject({ method: "POST", duplex: "half", redirect: "manual", cache: "no-store" }); expect(options.body).toBe(request.body);
  for (const name of ["cookie", "content-type", "origin", "x-csrf-token", "content-length"]) expect(options.headers.get(name)).toBe(request.headers.get(name)); expect(options.headers.has("x-untrusted-header")).toBe(false);
  expect(response.status).toBe(201); expect(await response.json()).toEqual({ id: "saved-interaction" }); expect(response.headers.get("Cache-Control")).toBe("no-store");
  for (const name of ["content-type", "content-disposition", "content-security-policy", "x-request-id", "x-content-type-options", "x-report-sha256", "x-content-sha256"]) expect(response.headers.get(name)).toBe(upstreamHeaders.get(name)); expect(response.headers.getSetCookie()).toEqual(upstreamHeaders.getSetCookie()); expect(response.headers.has("x-untrusted-header")).toBe(false);
});
