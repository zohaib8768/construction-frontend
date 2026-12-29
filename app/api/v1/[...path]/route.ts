import type { NextRequest } from "next/server";

async function proxy(request: NextRequest, context: { params: Promise<{path: string[]}> }) {
  const { path } = await context.params;
  const maxBody = Number(process.env.MAX_UPLOAD_BYTES || 10485760) + 65536;
  if (Number(request.headers.get("content-length") || 0) > maxBody) return Response.json({message: "Request body too large"}, {status: 413});
  if (path.some((part) => part === ".." || part === ".")) return new Response(null, {status: 400});
  const projectId = path[1] ?? "";
  const assistantPost = request.method === "POST" && path[0] === "projects"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId)
    && path[2] === "assistant" && (path.length === 3 || (path.length === 4 && path[3] === "briefs"))
    && request.nextUrl.pathname === `/api/v1/projects/${projectId}/assistant/${path.length === 4 ? "briefs/" : ""}`;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const exactProjectPost = request.method === "POST" && path[0] === "projects" && uuid.test(projectId)
    && request.nextUrl.pathname === `/api/v1/${path.join("/")}/`;
  const nativeEditPost = exactProjectPost && path.length === 5 && path[2] === "ifc-models"
    && uuid.test(path[3]) && ["edit-preview", "edits"].includes(path[4]);
  const candidateReviewPost = exactProjectPost && path.length === 4
    && path[2] === "site-registrations" && path[3] === "review-candidates";
  const agentPost = request.method === "POST" && path[0] === "agent" && path[1] === "conversations" && uuid.test(path[2] || "")
    && request.nextUrl.pathname === `/api/v1/${path.join("/")}/`
    && ((path.length === 4 && ["messages", "tools"].includes(path[3])) || (path.length === 5 && path[3] === "messages" && path[4] === "stream")
      || ((path.length === 6 || (path.length === 7 && path[6] === "stream")) && path[3] === "actions" && uuid.test(path[4]) && ["confirm", "cancel"].includes(path[5])));
  const target = `${process.env.API_INTERNAL_URL || "http://api:8000"}/api/v1/${path.map(encodeURIComponent).join("/")}${request.nextUrl.pathname.endsWith("/") ? "/" : ""}${request.nextUrl.search}`;
  const headers = new Headers();
  for (const name of ["cookie", "content-type", "origin", "x-csrf-token", "content-length"]) {
    const value = request.headers.get(name); if (value) headers.set(name, value);
  }
  try {
    // Stream bodies rather than buffering uploads in the frontend process.
    const upstream = await fetch(target, {
      method: request.method, headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      duplex: "half",
      redirect: "manual", cache: "no-store", // Agent turns run a multi-step tool loop (bounded server-side at AGENT_TURN_SECONDS).
      signal: AbortSignal.timeout(agentPost ? 210000 : assistantPost || nativeEditPost || candidateReviewPost ? 130000 : 30000),
    } as RequestInit & {duplex: string});
    const output = new Headers({"Cache-Control": "no-store"});
    for (const name of ["content-type", "content-disposition", "content-security-policy", "x-request-id", "x-content-type-options", "x-report-sha256", "x-content-sha256"]) {
      const value = upstream.headers.get(name); if (value) output.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) output.append("Set-Cookie", cookie);
    if (upstream.headers.get("content-type")?.startsWith("text/event-stream")) {
      // Live agent replies: no-transform stops response compression from buffering events.
      output.set("Cache-Control", "no-store, no-transform");
      output.set("X-Accel-Buffering", "no");
    }
    return new Response(upstream.body, {status: upstream.status, headers: output});
  } catch {
    return Response.json({message: "The local API is unavailable. Check Docker Compose."}, {status: 502});
  }
}
export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
