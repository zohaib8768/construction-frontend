"use client";

import {useState} from "react";
import Link from "next/link";
import {AgentIcon} from "@/components/agent-icons";
import {AgentAssistantResult} from "@/components/agent-assistant-results";
import {AgentMarkdown, AgentSources} from "@/components/agent-markdown";
import type {LiveReply} from "@/lib/agent-stream";
import type {AgentEvent, AgentFact} from "@/lib/agent-types";
import {reviewSections} from "@/lib/agent-review";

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
  const sections = reviewSections(event.arguments);
  const scope = event.tool?.path?.includes("{project_id}") ? "It acts on the project selected in this chat." : "";
  return <section className="agent-proposal" aria-label={`Review ${event.tool?.title || "action"}`}><div className="agent-review-heading"><span className="agent-step-icon"><AgentIcon name="shield" /></span><div><h3>Review proposed action</h3><strong>{event.tool?.title}</strong><small>Check these details before anything is changed.</small></div><span className="agent-review-badge">Needs approval</span></div>{sections.length > 0 ? <div className="agent-review-details" aria-label="Details to review">{sections.map(section => <dl className="agent-review-fields" key={section.title || "main"}>{section.title && <dt className="agent-review-section">{section.title}</dt>}{section.rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>)}</div> : <p className="agent-review-empty">No further inputs. {scope}</p>}<details className="agent-exact-inputs"><summary>Technical details</summary><p>{event.tool?.method} <code>{event.tool?.path}</code></p>{event.body_source && <p>JSON attachment: <strong>{event.body_source.name}</strong>{event.body_source.field && <> · field <code>{event.body_source.field}</code></>}<small className="agent-hash">Source SHA-256 {event.body_source.sha256}</small></p>}<pre className="agent-json" aria-label="Exact proposed inputs">{JSON.stringify(event.arguments, null, 2)}</pre><p><small>Expires {event.expires_at ? new Date(event.expires_at).toLocaleString() : "soon"}. Any project or permission change requires a new proposal.</small></p><small className="agent-hash">Input SHA-256 {event.input_hash}</small></details><label className="check-label"><input type="checkbox" checked={reviewed} disabled={busy} onChange={e => setReviewed(e.target.checked)} />I reviewed these details and want to run this action</label>{required.map(value => <label className="check-label" key={value}><input type="checkbox" checked={checks.includes(value)} disabled={busy} onChange={e => setChecks(old => e.target.checked ? [...old, value] : old.filter(item => item !== value))} />{acknowledgementLabel(value)}</label>)}<div className="actions"><button type="button" disabled={busy || !reviewed || required.some(value => !checks.includes(value))} onClick={() => onConfirm(event, checks)}>Confirm action</button><button className="secondary" type="button" disabled={busy} onClick={() => onCancel(event)}>Cancel action</button></div></section>;
}


const states: Record<string, string> = {completed: "Done", failed: "Failed", pending: "Needs approval", cancelled: "Cancelled", working: "Working", uncertain: "Check saved records"};

type TimelineProps = {
  events: AgentEvent[]; compact: boolean; projectId: string; canWrite: boolean; busy: boolean; live?: LiveReply | null;
  onConfirm: (event: AgentEvent, checks: string[]) => void; onCancel: (event: AgentEvent) => void; onCheckJob: (event: AgentEvent) => void;
};

type ProjectRow = {id: string; name: string; region?: string; currency?: string};

function isProjectRow(value: unknown): value is ProjectRow {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string"
    && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item.id)
    && typeof item.name === "string"
    && (item.region === undefined || typeof item.region === "string")
    && (item.currency === undefined || typeof item.currency === "string");
}

function projectList(event: AgentEvent) {
  if (event.tool?.method !== "GET" || event.tool.path !== "/api/v1/projects/" || event.result?.status !== "completed" || event.result.truncated) return null;
  const data = event.result.data as {items?: unknown[]; total?: number} | undefined;
  if (!data || !Array.isArray(data.items) || !data.items.every(isProjectRow)) return null;
  return {id: event.id, items: data.items, total: data.total};
}

function ProjectsReply({pages, showHeading}: {pages: NonNullable<ReturnType<typeof projectList>>[]; showHeading: boolean}) {
  const projects = [...new Map(pages.flatMap(page => page.items.map(project => [project.id, project] as const))).values()];
  const total = pages.at(-1)?.total;
  return <section className="agent-project-results" aria-label="Your projects">
    {showHeading && <h3>Your projects</h3>}
    {projects.length === 0 ? <p>No projects found. <Link href="/projects/new" prefetch={false}>Create a project</Link> to get started.</p> : <ul>
      {projects.map(project => {
        const metadata = [project.region, project.currency].filter(Boolean).join(" · ");
        return <li key={project.id}><Link className="agent-project-link" href={`/projects/${project.id}/overview`} aria-label={project.name} prefetch={false}>
          <span><strong>{project.name}</strong>{metadata && <small>{metadata}</small>}</span>
          <AgentIcon name="arrow" />
        </Link></li>;
      })}
    </ul>}
    {typeof total === "number" && total > projects.length && <p>Showing {projects.length} of {total} projects. Ask for the next page to see more.</p>}
  </section>;
}

/** The reply as it streams: tool steps with progress, then the answer text as it arrives. */
export function LiveReplyView({live}: {live: LiveReply}) {
  const active = !live.text && (live.thinking || live.searching);
  const status = live.searching ? "Searching the web…" : live.steps.length ? "Working…" : "Thinking…";
  return <div className="agent-live" aria-busy="true">
    {live.steps.length > 0 && <ol className="agent-live-steps" aria-label="Progress">{live.steps.map((step, index) => {
      const current = active && index === live.steps.length - 1;
      return <li key={index} className={current ? "is-active" : "is-done"}>
        {current ? <span className="agent-live-spinner" aria-hidden="true" /> : <AgentIcon name={step === "Searched the web" ? "globe" : "check"} />}
        <span>{step}</span>
      </li>;
    })}</ol>}
    {live.text ? <AgentMarkdown text={live.text} streaming /> : <p className="agent-live-status" role="status"><span className="agent-thinking-dots" aria-hidden="true"><i /><i /><i /></span>{status}</p>}
  </div>;
}

function isActivity(event: AgentEvent) {
  return event.kind === "tool" || event.kind === "inspect";
}

function conversationTurns(events: AgentEvent[]) {
  const turns: {message?: AgentEvent; entries: AgentEvent[]}[] = [];
  for (const event of events) {
    const last = turns.at(-1);
    if (event.kind === "message") turns.push({message: event, entries: []});
    else if (last) last.entries.push(event);
    else turns.push({entries: [event]});
  }
  return turns;
}

function replyContent(events: AgentEvent[]) {
  const activity: AgentEvent[] = [];
  const replies: AgentEvent[] = [];
  const sources: AgentFact[] = [];
  const projectPages: NonNullable<ReturnType<typeof projectList>>[] = [];
  let lastToolIsProjectList = false;
  for (const event of events) {
    if (isActivity(event)) {
      activity.push(event);
      if (event.kind === "tool") {
        const page = projectList(event);
        lastToolIsProjectList = page !== null;
        if (page) projectPages.push(page);
      }
    } else if (event.kind !== "context") {
      sources.push(...(event.facts ?? []));
      if (!(lastToolIsProjectList && event.guidance_only === false
        && event.message === "Exact saved tool evidence is shown below.")) replies.push(event);
    }
  }
  return {activity, replies, sources, projectPages};
}

function UserMessage({event, compact}: {event: AgentEvent; compact: boolean}) {
  return <article className="agent-event agent-message" aria-label="Your message">
    {!compact && <div className="agent-person"><strong>You</strong><span className="agent-user-avatar"><AgentIcon name="user" /></span></div>}
    <p className="agent-user-text">{event.text}</p>
    {event.message && <div className="agent-request-feedback"><AgentIcon name="spark" /><p>{event.message}</p></div>}
  </article>;
}

function ResultLinks({event, busy, onCheckJob}: {event: AgentEvent} & Pick<TimelineProps, "busy" | "onCheckJob">) {
  const result = event.result;
  if (!result) return null;
  const hasJob = result.status === "completed" && /\/ifc-(uploads|jobs\/[^/]+\/retry)\/$|\/ifc-models\/[^/]+\/edits\/$/.test(event.tool?.path || "");
  return <>
    {safeLink(result.artifact_url) && <a href={result.artifact_url} target="_blank" rel="noreferrer">Open authenticated download</a>}
    {hasJob && <button type="button" className="secondary" disabled={busy} onClick={() => onCheckJob(event)}>Check import job</button>}
  </>;
}

function ToolStep({event, compact, busy, onCheckJob}: {event: AgentEvent} & Pick<TimelineProps, "compact" | "busy" | "onCheckJob">) {
  const result = event.result;
  return <details className={"agent-tool-step agent-state-" + event.state} open={!compact || event.state === "uncertain"}>
    <summary><span className="agent-step-icon"><AgentIcon name={event.kind === "inspect" ? "search" : "tool"} /></span><strong>{event.tool?.title || (event.kind === "inspect" ? "Checked available tools" : "Project activity")}</strong><span className="agent-step-status">{states[event.state] || event.state}</span><AgentIcon name="chevron" /></summary>
    <div className="agent-step-details">
      {event.message && <p>{event.message}</p>}
      {event.kind === "inspect" && <details><summary>Inspected tool information</summary><pre className="agent-json">{JSON.stringify(event.inspection, null, 2)}</pre></details>}
      {result && <section aria-label="Saved tool result">
        <p>{result.message || "Tool " + result.status} {result.http_status && <small>HTTP {result.http_status}</small>}</p>
        {!compact && <ResultLinks event={event} busy={busy} onCheckJob={onCheckJob} />}
        <FactTable facts={result.facts} source={result.source} />
        {result.data !== undefined && <details><summary>Exact tool response</summary><pre className="agent-json">{JSON.stringify(result.data, null, 2)}</pre></details>}
        {result.sha256 && <small className="agent-hash">Response SHA-256 {result.sha256}</small>}
      </section>}
    </div>
  </details>;
}

function ToolOutcome({event, compact, projectId, canWrite, busy, onConfirm, onCancel, onCheckJob}: {event: AgentEvent} & Omit<TimelineProps, "events">) {
  if (event.kind !== "tool") return null;
  return <>
    {event.state === "pending" && event.tool && <Action key={event.id + "-" + event.input_hash} event={event} busy={busy} onConfirm={onConfirm} onCancel={onCancel} />}
    {event.state === "uncertain" && <p className="alert">Inspect saved records or job status before proposing another action. This operation will not be replayed.</p>}
    {compact && event.state === "failed" && <p className="alert">{event.tool?.title || "Tool"} failed. {event.result?.message}</p>}
    {compact && <ResultLinks event={event} busy={busy} onCheckJob={onCheckJob} />}
    <AgentAssistantResult event={event} projectId={projectId} canWrite={canWrite} />
  </>;
}

export function AgentTimeline({events, ...options}: TimelineProps) {
  const [copied, setCopied] = useState("");
  async function copy(event: AgentEvent) {
    try {await navigator.clipboard.writeText(event.message || ""); setCopied(event.id);} catch {setCopied("");}
  }
  function answer(event: AgentEvent) {
    return <>
      {event.message && <>{!options.compact && event.guidance_only && <small className="agent-guidance-label">Planning guidance</small>}<AgentMarkdown text={event.message} /></>}
      {!!event.sources?.length && <AgentSources sources={event.sources} />}
      {!options.compact && <FactTable facts={event.facts} />}
      {event.message && <button type="button" className="agent-copy-button" aria-label={copied === event.id ? "Response copied" : "Copy response"} onClick={() => void copy(event)}>
        <AgentIcon name={copied === event.id ? "check" : "copy"} />{copied === event.id ? "Copied" : "Copy"}
      </button>}
    </>;
  }
  if (!options.compact) return <div className="agent-events" aria-live="polite">{events.map(event => {
    if (event.kind === "message") return <UserMessage key={event.id} event={event} compact={false} />;
    if (isActivity(event)) return <article className={"agent-event agent-" + event.kind + " agent-activity"} key={event.id}>
      <ToolStep event={event} {...options} />
      <ToolOutcome event={event} {...options} />
    </article>;
    return <article className={"agent-event agent-" + event.kind} key={event.id}>
      <div className="agent-person"><span className="agent-avatar"><AgentIcon name="spark" /></span><strong>Construction AI</strong></div>
      <div className="agent-answer">{answer(event)}</div>
    </article>;
  })}{options.live && <article className="agent-event agent-guidance" aria-label="Assistant reply in progress">
      <div className="agent-person"><span className="agent-avatar"><AgentIcon name="spark" /></span><strong>Construction AI</strong></div>
      <div className="agent-answer"><LiveReplyView live={options.live} /></div>
    </article>}</div>;

  const turns = conversationTurns(events);
  return <div className="agent-events" aria-live="polite">{turns.map(({message, entries}, index) => {
    const {activity, replies, sources, projectPages} = replyContent(entries);
    // A streamed continuation (after an approval) belongs to the latest turn.
    const streamingHere = !!options.live && index === turns.length - 1;
    const thinking = streamingHere || (options.busy && message?.state === "working");
    return <div className="agent-turn" key={message?.client_request_id ?? message?.id ?? entries[0].id}>
      {message && <UserMessage event={message} compact />}
      {(entries.length > 0 || thinking) && <article className="agent-reply" aria-label="Assistant reply">
        <span className="agent-avatar" aria-hidden="true"><AgentIcon name="spark" /></span>
        <div className="agent-reply-content">
          {replies.map(event => <div className="agent-reply-text" key={event.id}>{answer(event)}</div>)}
          {projectPages.length > 0 && <ProjectsReply pages={projectPages} showHeading={replies.length === 0} />}
          {activity.map(event => <ToolOutcome key={event.id} event={event} {...options} />)}
          {thinking && (streamingHere && options.live ? <LiveReplyView live={options.live} /> : <p className="agent-reply-progress">Working…</p>)}
          {(activity.length > 0 || sources.length > 0) && <details className="agent-turn-activity">
            <summary>{sources.length > 0 ? (activity.length > 0 ? "Activity and sources" : "Sources") : "Activity"}</summary>
            <div className="agent-turn-details">
              <FactTable facts={sources} />
              {activity.map(event => <ToolStep key={event.id} event={event} {...options} />)}
            </div>
          </details>}
        </div>
      </article>}
    </div>;
  })}</div>;
}
