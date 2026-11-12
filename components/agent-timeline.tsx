"use client";

import {useState} from "react";
import {AgentIcon} from "@/components/agent-icons";
import {AgentAssistantResult} from "@/components/agent-assistant-results";
import type {AgentEvent, AgentFact} from "@/lib/agent-types";

function safeLink(value?: string) { return !!value && /^\/api\/v1\/projects\/(?:[0-9a-f-]{36}\/|\?)/i.test(value) && !value.includes("\\") && !value.includes("//") && !value.includes(".."); }
function FactTable({ facts, source }: {facts?: AgentFact[]; source?: string}) { return !!facts?.length && <div className="table-scroll"><table><thead><tr><th>Saved field</th><th>Exact value</th><th>Source</th></tr></thead><tbody>{facts.map(fact => <tr key={`${fact.pointer}-${fact.index}`}><td><code>{fact.pointer}</code></td><td>{JSON.stringify(fact.value)}</td><td>{safeLink(fact.source || source) ? <a href={fact.source || source} target="_blank" rel="noreferrer">Source</a> : "Tool response"}{fact.source_hash && <small className="agent-hash">SHA-256 {fact.source_hash}</small>}</td></tr>)}</tbody></table></div>; }
function acknowledgementLabel(value: string) {
  if (value === "delete") return "I understand that this deletes the selected data";
  if (value.includes("hosted_image_transfer")) return "I consent to sending the selected photo thumbnail to the hosted AI provider";
  if (value.includes("preview_coordinates")) return "I checked the labelled coordinates against the canonical photo preview";
  if (value.endsWith("/decision")) return "I am explicitly recording the approval or verification decision shown in these inputs";
  return `I have reviewed and confirm ${value.replace(/^\/body\//, "").replaceAll("_", " ")}`;
}

function Action({ event, busy, onConfirm, onCancel }: { event: AgentEvent; busy: boolean; onConfirm: (event: AgentEvent, acknowledgements: string[]) => void; onCancel: (event: AgentEvent) => void }) {
  const [reviewed, setReviewed] = useState(false); const [checks, setChecks] = useState<string[]>([]);
  const required = event.acknowledgements || [];
  const args = event.arguments as {body?: Record<string, unknown>} | undefined;
  const fields = args?.body && typeof args.body === "object" && !Array.isArray(args.body) ? Object.entries(args.body).filter(([key, value]) => !key.endsWith("_id") && value !== null && ["string", "number", "boolean"].includes(typeof value)).slice(0, 8) : [];
  return <section className="agent-proposal" aria-label={`Review ${event.tool?.title || "action"}`}><div className="agent-review-heading"><span className="agent-step-icon"><AgentIcon name="shield" /></span><div><h3>Review proposed action</h3><strong>{event.tool?.title}</strong><small>Review the inputs before making this change</small></div><span className="agent-review-badge">Needs approval</span></div>{fields.length > 0 && <dl className="agent-review-fields">{fields.map(([key, value]) => <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{String(value)}</dd></div>)}</dl>}<details className="agent-exact-inputs"><summary>Exact inputs and source</summary><p>{event.tool?.method} <code>{event.tool?.path}</code></p>{event.body_source && <p>JSON attachment: <strong>{event.body_source.name}</strong>{event.body_source.field && <> · field <code>{event.body_source.field}</code></>}<small className="agent-hash">Source SHA-256 {event.body_source.sha256}</small></p>}<pre className="agent-json" aria-label="Exact proposed inputs">{JSON.stringify(event.arguments, null, 2)}</pre><p><small>Expires {event.expires_at ? new Date(event.expires_at).toLocaleString() : "soon"}. Any project or permission change requires a new proposal.</small></p></details><label className="check-label"><input type="checkbox" checked={reviewed} disabled={busy} onChange={e => setReviewed(e.target.checked)} />I reviewed these exact inputs and want to run this action</label>{required.map(value => <label className="check-label" key={value}><input type="checkbox" checked={checks.includes(value)} disabled={busy} onChange={e => setChecks(old => e.target.checked ? [...old, value] : old.filter(item => item !== value))} />{acknowledgementLabel(value)}</label>)}<div className="actions"><button type="button" disabled={busy || !reviewed || required.some(value => !checks.includes(value))} onClick={() => onConfirm(event, checks)}>Confirm action</button><button className="secondary" type="button" disabled={busy} onClick={() => onCancel(event)}>Cancel action</button></div><small className="agent-hash">Input SHA-256 {event.input_hash}</small></section>;
}


const states: Record<string, string> = {completed: "Done", failed: "Failed", pending: "Needs approval", cancelled: "Cancelled", working: "Working", uncertain: "Check saved records"};

function ProjectListResult({ event }: {event: AgentEvent}) {
  if (event.tool?.method !== "GET" || event.tool.path !== "/api/v1/projects/" || event.result?.status !== "completed" || event.result.truncated) return null;
  const data = event.result.data as {items?: unknown[]; total?: number} | undefined;
  if (!data || !Array.isArray(data.items)) return null;
  const projects = data.items.filter((item): item is {id: string; name: string; region?: string; currency?: string} => {
    if (!item || typeof item !== "object") return false;
    const project = item as Record<string, unknown>;
    return typeof project.id === "string" && /^[0-9a-f-]{36}$/i.test(project.id) && typeof project.name === "string";
  });
  return <section className="agent-project-results" aria-label="Your projects"><h3>Your projects</h3>
    {data.items.length === 0 ? <p>No projects found. <a href="/projects/new">Create a project</a> to get started.</p> : <ul>{projects.map(project => <li key={project.id}><a href={`/projects/${project.id}/overview`}>{project.name}</a><small>{[project.region, project.currency].filter(value => typeof value === "string").join(" · ")}</small></li>)}</ul>}
    {typeof data.total === "number" && data.total > data.items.length && <p>Showing {data.items.length} of {data.total} saved projects. Ask for the next page to see more.</p>}
  </section>;
}

export function AgentTimeline({events, compact, projectId, canWrite, busy, onConfirm, onCancel, onCheckJob}: {
  events: AgentEvent[]; compact: boolean; projectId: string; canWrite: boolean; busy: boolean;
  onConfirm: (event: AgentEvent, checks: string[]) => void; onCancel: (event: AgentEvent) => void; onCheckJob: (event: AgentEvent) => void;
}) {
  const [copied, setCopied] = useState("");
  async function copy(event: AgentEvent) {
    try {await navigator.clipboard.writeText(event.message || ""); setCopied(event.id);} catch {setCopied("");}
  }
  return <div className="agent-events" aria-live="polite">{events.map((event, index) => {
    const projectAnswer = compact && event.kind === "guidance" && event.guidance_only === false && events.slice(0, index).findLast(item => item.kind === "tool")?.tool?.path === "/api/v1/projects/";
    const result = event.result;
    const resultView = result && <section aria-label="Saved tool result"><p>{result.message || "Tool " + result.status} {result.http_status && <small>HTTP {result.http_status}</small>}</p>{safeLink(result.artifact_url) && <a href={result.artifact_url} target="_blank" rel="noreferrer">Open authenticated download</a>}<FactTable facts={result.facts} source={result.source} />{result.data !== undefined && <details><summary>Exact tool response</summary><pre className="agent-json">{JSON.stringify(result.data, null, 2)}</pre></details>}{result.sha256 && <small className="agent-hash">Response SHA-256 {result.sha256}</small>}{result.status === "completed" && /\/ifc-(uploads|jobs\/[^/]+\/retry)\/$|\/ifc-models\/[^/]+\/edits\/$/.test(event.tool?.path || "") && <button type="button" className="secondary" disabled={busy} onClick={() => onCheckJob(event)}>Check import job</button>}</section>;
    const activity = event.kind === "tool" || event.kind === "inspect";
    return <article className={"agent-event agent-" + event.kind + (activity ? " agent-activity" : "")} key={event.id}>
      {event.kind === "message" ? <>
        <div className="agent-person"><strong>You</strong><span className="agent-user-avatar"><AgentIcon name="user" /></span></div><p className="agent-user-text">{event.text}</p>
        {event.message && <div className="agent-request-feedback"><AgentIcon name="spark" /><p>{event.message}</p></div>}
      </> : activity ? <>
        <details className={"agent-tool-step agent-state-" + event.state} open={!compact || event.state === "uncertain"}>
          <summary><span className="agent-step-icon"><AgentIcon name={event.kind === "inspect" ? "search" : "tool"} /></span><strong>{event.tool?.title || (event.kind === "inspect" ? "Checked available tools" : "Project activity")}</strong><span className="agent-step-status">{states[event.state] || event.state}</span><AgentIcon name="chevron" /></summary>
          <div className="agent-step-details">{event.message && <p>{event.message}</p>}{event.kind === "inspect" && <details><summary>Inspected tool information</summary><pre className="agent-json">{JSON.stringify(event.inspection, null, 2)}</pre></details>}{resultView}</div>
        </details>
        {compact && <ProjectListResult event={event} />}
        {event.state === "pending" && event.tool && <Action key={event.id + "-" + event.input_hash} event={event} busy={busy} onConfirm={onConfirm} onCancel={onCancel} />}
        <AgentAssistantResult event={event} projectId={projectId} canWrite={canWrite} />
      </> : <>
        <div className="agent-person"><span className="agent-avatar"><AgentIcon name="spark" /></span><strong>Construction AI</strong></div>
        <div className="agent-answer">{event.message && <p>{event.guidance_only && <small className="agent-guidance-label">Planning guidance</small>}{projectAnswer ? "Your saved projects are listed above. Select a project to open it." : event.message}</p>}{projectAnswer ? <details><summary>Sources and exact values</summary><FactTable facts={event.facts} /></details> : <FactTable facts={event.facts} />}{event.message && <button type="button" className="agent-copy-button" aria-label={copied === event.id ? "Response copied" : "Copy response"} onClick={() => void copy(event)}><AgentIcon name={copied === event.id ? "check" : "copy"} />{copied === event.id ? "Copied" : "Copy"}</button>}</div>
      </>}
      {event.state === "uncertain" && <p className="alert">Inspect saved records or job status before proposing another action. This operation will not be replayed.</p>}
    </article>;
  })}</div>;
}
