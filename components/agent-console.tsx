"use client";

import { useEffect, useRef, useState } from "react";
import { SavedAssistantHistory } from "@/components/agent-assistant-results";
import type { AssistantInteraction, EvidenceBundle } from "@/lib/assistant-types";
import { AgentIcon } from "@/components/agent-icons";
import { AgentTimeline } from "@/components/agent-timeline";
import { api } from "@/lib/api";
import { applyStreamEvent, emptyLive, streamAgent, streamMessage, type LiveReply, type StreamEvent } from "@/lib/agent-stream";
import type { Project } from "@/lib/types";
import { applyConversationChange, type AgentCatalog, type AgentConversation, type AgentEvent, type AgentTool, type ConversationSummary } from "@/lib/agent-types";
import { useAgentWorkspace } from "@/lib/agent-workspace";

export type AgentConsoleProps = { projects: Project[]; conversations: ConversationSummary[]; catalog: AgentCatalog; initialProject?: string; initialConversation?: AgentConversation; initialInteraction?: AssistantInteraction | null; initialEvidence?: EvidenceBundle | null; historyOffset?: number; maxUploadBytes?: number; embedded?: boolean; pageProject?: string; onClose?: () => void };

export function AgentConsole({ onClose, embedded = false, pageProject = "", projects: initialProjects, conversations: initialConversations, catalog, initialProject = "", initialConversation, initialInteraction = null, initialEvidence = null, historyOffset = 0, maxUploadBytes = 10485760 }: AgentConsoleProps) {
  const workspace = useAgentWorkspace();
  const historyChange = workspace?.historyChange;
  const [projects, setProjects] = useState(initialProjects);
  const [conversations, setConversations] = useState(initialConversations); const [conversation, setConversation] = useState<AgentConversation | null>(initialConversation || null);
  const [project, setProject] = useState(initialConversation?.project_id || initialProject); const [title, setTitle] = useState(""); const [text, setText] = useState(""); const [working, setWorking] = useState(false); const [error, setError] = useState("");
  const [toolName, setToolName] = useState(""); const [filter, setFilter] = useState(""); const [schema, setSchema] = useState<unknown>(null); const [argumentsText, setArgumentsText] = useState('{"path":{},"query":{},"body":{}}');
  const messageRetry = useRef<{text: string; id: string} | null>(null); const toolRetry = useRef<{input: string; id: string} | null>(null);
  const [chatSearch, setChatSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false); const [showTools, setShowTools] = useState(false); const [showLegacy, setShowLegacy] = useState(!!(initialInteraction || initialEvidence));
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false); const bottom = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const [pendingMessage, setPendingMessage] = useState<AgentEvent | null>(null);
  const [progressError, setProgressError] = useState("");
  const [live, setLive] = useState<LiveReply | null>(null);
  const streaming = live !== null;
  const conversationId = conversation?.id;
  const savedBusy = !!conversation?.busy;
  useEffect(() => {
    // A streaming turn reports its own progress; poll only for turns we are not streaming.
    if (!conversationId || (!working && !savedBusy) || streaming) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const value = await api<AgentConversation>(`/agent/conversations/${conversationId}/`, {signal: controller.signal});
        if (controller.signal.aborted) return;
        setConversation(value); setProject(value.project_id || ""); setProgressError("");
      } catch {
        if (controller.signal.aborted) return;
        setProgressError("Live updates disconnected. Refresh status to check saved progress.");
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 2000);
    }
    timer = setTimeout(poll, 1000);
    return () => {controller.abort(); clearTimeout(timer);};
  }, [conversationId, working, savedBusy, streaming]);
  useEffect(() => {
    if (embedded && followLatest.current) bottom.current?.scrollIntoView?.({block: "nearest"});
  }, [conversationId, conversation?.events.length, pendingMessage?.id, embedded, live]);
  useEffect(() => {const input = composerInput.current; if (embedded && input) {input.style.height = "auto"; input.style.height = Math.min(128, Math.max(36, input.scrollHeight)) + "px";}}, [embedded, text]);
  useEffect(() => {
    if (!historyChange) return;
    setConversations(items => applyConversationChange(items, historyChange));
    if (historyChange.kind === "saved") {
      setConversation(current => current?.id === historyChange.conversation.id ? {...current, title: historyChange.conversation.title} : current);
    } else {
      setConversation(current => current?.id === historyChange.id ? null : current);
      if (conversation?.id === historyChange.id) {
        setProject(pageProject); setText(""); setSchema(null); setShowTools(false); setShowLegacy(false);
        messageRetry.current = null; toolRetry.current = null;
      }
    }
  }, [historyChange, conversation?.id, pageProject]);
  const busy = working || !!conversation?.busy;
  const base = conversation ? `/agent/conversations/${conversation.id}` : "";
  async function run(operation: () => Promise<void>) { if (inFlight.current) return; inFlight.current = true; setWorking(true); setError(""); try { await operation(); } catch (cause) { setError(cause instanceof Error ? cause.message : "The request failed. Refresh the saved conversation before retrying."); } finally { inFlight.current = false; setWorking(false); } }
  function update(value: AgentConversation | {deleted: true}) { if ("deleted" in value) { setConversation(null); setConversations(old => old.filter(item => item.id !== conversation?.id)); if (conversation) workspace?.notifyHistoryChange({kind: "deleted", id: conversation.id}); return; } setConversation(value); setProject(value.project_id || ""); setConversations(old => applyConversationChange(old, {kind: "saved", conversation: value})); workspace?.notifyHistoryChange({kind: "saved", conversation: {id: value.id, title: value.title, project_id: value.project_id}}); const created = value.events.findLast(event => event.tool?.method === "POST" && event.tool.path === "/api/v1/projects/" && event.state === "completed")?.result?.data as Project | undefined; if (created?.id) setProjects(old => old.some(item => item.id === created.id) ? old : [...old, created]); }
  function open(id: string) { void run(async () => { const value = await api<AgentConversation>(`/agent/conversations/${id}/`); if (value.project_id && !projects.some(item => item.id === value.project_id)) { const related = await api<Project>(`/projects/${value.project_id}/`); setProjects(old => old.some(item => item.id === related.id) ? old : [...old, related]); } followLatest.current = true; update(value); setShowHistory(false); setShowLegacy(false); setText(""); setSchema(null); messageRetry.current = null; toolRetry.current = null; }); }
  function refreshStatus() { if (conversation) void run(async () => {update(await api<AgentConversation>(`/agent/conversations/${conversation.id}/`)); setProgressError("");}); }
  function create() { void run(async () => { const value = await api<AgentConversation>("/agent/conversations/", {method: "POST", body: JSON.stringify({title: title.trim() || "Project conversation", project_id: project || null})}); update(value); setConversations(old => [value, ...old.filter(item => item.id !== value.id)]); setTitle(""); setSchema(null); messageRetry.current = null; toolRetry.current = null; }); }
  function newChat() { followLatest.current = true; setChatSearch(""); setProgressError(""); setPendingMessage(null); setConversation(null); setProject(pageProject); setText(""); setShowHistory(false); setShowTools(false); setShowLegacy(false); setError(""); setSchema(null); messageRetry.current = null; toolRetry.current = null; }
  function send(message: string) { if (!message.trim() || inFlight.current || savedBusy) return;
    const id = messageRetry.current?.text === message ? messageRetry.current.id : crypto.randomUUID();
    messageRetry.current = {text: message, id};
    followLatest.current = true;
    setText(""); setProgressError("");
    setPendingMessage({id: `sending-${id}`, client_request_id: id, kind: "message", state: "working", text: message, created_at: new Date().toISOString()});
    void run(async () => {
    let current = conversation;
    try {
    if (!current) {
      current = await api<AgentConversation>("/agent/conversations/", {method: "POST", body: JSON.stringify({title: message.trim().slice(0, 120), project_id: project || null})});
      update(current); setConversations(old => [current!, ...old.filter(item => item.id !== current!.id)]);
    }
    setLive(emptyLive);
    const value = await streamMessage(current.id, {text: message, client_request_id: id}, event => setLive(old => applyStreamEvent(old ?? emptyLive, event)), AbortSignal.timeout(215000));
    update(value); messageRetry.current = null;
    if (value.project_id && !projects.some(item => item.id === value.project_id)) {try {const related = await api<Project>(`/projects/${value.project_id}/`); setProjects(old => old.some(item => item.id === related.id) ? old : [...old, related]);} catch { /* The message is already saved; missing display metadata must not turn it into a retry. */ }}
    } catch (cause) {
      setText(draft => draft || message);
      if (current) {
        try {update(await api<AgentConversation>(`/agent/conversations/${current.id}/`));} catch { /* Keep the draft and idempotency key; never resend automatically. */ }
      }
      throw cause;
    } finally {setPendingMessage(null); setLive(null);}
  }); }
  /** Approve or decline a proposal; the agent's continuation streams into the same turn. */
  function decide(action: AgentEvent, choice: "confirm" | "cancel", body?: unknown) {
    followLatest.current = true;
    void run(async () => {
      setLive(emptyLive);
      try {
        update(await streamAgent(`${base}/actions/${action.id}/${choice}/stream/`, body, (event: StreamEvent) => setLive(old => applyStreamEvent(old ?? emptyLive, event)), AbortSignal.timeout(215000)));
      } catch (cause) {
        if (conversation) {try {update(await api<AgentConversation>(`${base}/`));} catch { /* Keep the error; saved state is refreshed on the next read. */ }}
        throw cause;
      } finally {setLive(null);}
    });
  }
  const events = [...(conversation?.events || [])];
  if (pendingMessage && !events.some(event => event.client_request_id === pendingMessage.client_request_id)) events.push(pendingMessage);
  const lastMessage = conversation?.events.findLast(event => event.kind === "message");
  const lastGuidance = conversation?.events.findLast(event => event.kind === "guidance");
  const canContinue = lastMessage?.state !== "failed" && (lastGuidance?.decision === "continue" || lastGuidance?.message?.startsWith("Step limit reached."));
  const composer = <form className="agent-composer" aria-label="Send agent message" onSubmit={e => {e.preventDefault(); send(text);}}>
    <label className={embedded ? "sr-only" : undefined} htmlFor={embedded ? "floating-agent-message" : "agent-message"}>Message</label>
    <div className="agent-input-box"><textarea ref={composerInput} id={embedded ? "floating-agent-message" : "agent-message"} aria-label="Message" rows={embedded ? 1 : 3} maxLength={4000} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => {if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {e.preventDefault(); if (!busy) send(text);}}} placeholder="Ask Construction AI…" /><button aria-label="Send message" title="Send message" disabled={busy || !text.trim()}><AgentIcon name="send" />{!embedded && "Send message"}</button></div>
    {conversation && canContinue && <button className="agent-continue" type="button" disabled={busy} onClick={() => send("Continue the requested workflow using the saved results. Do not repeat completed actions.")}>Continue workflow <AgentIcon name="arrow" /></button>}
    {lastMessage?.state === "failed" && <button className="agent-continue" type="button" disabled={busy} onClick={() => send(lastMessage.text || "")}>Retry request <AgentIcon name="arrow" /></button>}
    <small className="agent-transfer-note">Messages and selected evidence go to your AI provider. OpenAI runs remotely. Changes need confirmation.</small>
  </form>;
  function propose(tool: AgentTool, args: unknown) { if (!conversation) return; void run(async () => { const input = JSON.stringify({tool: tool.name, arguments: args}); const id = toolRetry.current?.input === input ? toolRetry.current.id : crypto.randomUUID(); toolRetry.current = {input, id}; update(await api<AgentConversation>(`${base}/tools/`, {method: "POST", body: JSON.stringify({tool: tool.name, arguments: args, client_request_id: id})})); toolRetry.current = null; }); }
  function checkJob(event: AgentEvent) { const data = event.result?.data as {id?: string} | undefined; const tool = catalog.tools.find(t => t.method === "GET" && t.path.endsWith("/ifc-jobs/{job_id}/")); if (data?.id && tool) propose(tool, {path: {job_id: data.id}}); }
  const selected = catalog.tools.find(tool => tool.name === toolName);
  const filteredTools = catalog.tools.filter(tool => `${tool.title} ${tool.group} ${tool.path}`.toLowerCase().includes(filter.toLowerCase()));
  return <div className={`agent-console${embedded ? " agent-embedded" : ""}`}>{embedded && <header className="agent-widget-header">
      <div className="agent-header-identity"><button type="button" className="agent-icon-button" disabled={working} aria-label="Chat history" title="Chat history" aria-expanded={showHistory} onClick={() => {setShowHistory(value => !value); if (!showHistory) void run(async () => setConversations((await api<{items: ConversationSummary[]}>("/agent/conversations/")).items));}}><AgentIcon name="menu" /></button><span className="agent-avatar"><AgentIcon name="spark" /></span><div className="agent-header-title"><strong>Construction AI</strong><small><span className={busy ? "agent-status-dot is-working" : "agent-status-dot"} /><span className="agent-status-label">{busy ? "Working on your request" : "Ready to help"}</span></small></div></div>
      <div className="agent-header-actions"><button type="button" className="agent-icon-button" disabled={busy} aria-label="New chat" title="New chat" onClick={newChat}><AgentIcon name="plus" /></button><button type="button" className="agent-icon-button" aria-label="More" title="More options" aria-expanded={showTools} onClick={() => {setShowHistory(false); setShowTools(value => !value);}}><AgentIcon name="more" /></button>{onClose && <button type="button" className="agent-icon-button" aria-label="Minimize agent chat" title="Close panel" onClick={onClose}><AgentIcon name="close" /></button>}</div>
    </header>}
    <div className="agent-chat-body">
    {embedded && showHistory && <><button className="agent-history-backdrop" type="button" aria-label="Close chat history" onClick={() => setShowHistory(false)} /><nav className="agent-chat-history" aria-label="Previous chats"><button type="button" className="agent-history-new" disabled={busy} onClick={newChat}><AgentIcon name="plus" />New chat</button><label className="agent-history-search"><AgentIcon name="search" /><input aria-label="Search chats" placeholder="Search chats…" value={chatSearch} onChange={e => setChatSearch(e.target.value)} /></label><h3>Recent chats</h3>{!conversations.length && <p>No previous chats yet.</p>}{!!conversations.length && !conversations.some(item => item.title.toLowerCase().includes(chatSearch.toLowerCase())) && <p>No matching conversations.</p>}{conversations.filter(item => item.title.toLowerCase().includes(chatSearch.toLowerCase())).map(item => <button type="button" className="agent-history-item" aria-label={item.title} key={item.id} disabled={busy} aria-current={conversation?.id === item.id ? "true" : undefined} onClick={() => open(item.id)}><AgentIcon name="chat" /><span>{item.title}<small>{projects.find(p => p.id === item.project_id)?.name || "Workspace conversation"}</small></span><AgentIcon name="arrow" /></button>)}</nav></>}
    <div className="agent-chat-scroll" onScroll={event => {
      const {scrollHeight, scrollTop, clientHeight} = event.currentTarget;
      followLatest.current = scrollHeight - scrollTop - clientHeight <= 80;
    }}><section hidden={embedded && !showTools} className="card agent-controls" aria-label="Conversation controls"><label>Saved conversation<select aria-label="Saved conversation" value={conversation?.id || ""} disabled={working} onChange={e => { if (e.target.value) open(e.target.value); }}><option value="">Choose a conversation</option>{conversations.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label>Project context<select aria-label="Project context" value={project} disabled={busy} onChange={e => {const next = e.target.value; if (!conversation) setProject(next); else void run(async () => {update(await api<AgentConversation>(`${base}/context/`, {method: "PUT", body: JSON.stringify({project_id: next || null})})); setSchema(null);});}}><option value="">Workspace · list or create projects</option>{projects.map(item => <option key={item.id} value={item.id}>{item.name} · {item.currency}</option>)}</select></label><label hidden={embedded}>New conversation title<input aria-label="New conversation title" maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></label>{(!embedded || !conversation) && <button type="button" disabled={busy} onClick={create}>{embedded ? "Start tool session" : "New conversation"}</button>}{conversation && <button className="secondary" type="button" disabled={working} onClick={refreshStatus}>Refresh saved conversation</button>}</section>
    {(error || progressError) && <div className="alert error" role="alert">{error || progressError}{conversation && <button type="button" className="secondary" disabled={working} onClick={refreshStatus}>Refresh status</button>}</div>}
    {conversation || pendingMessage ? <><section className="card" aria-label="Agent conversation"><div className="agent-heading">
      <h2 className={embedded ? "sr-only" : undefined}>{conversation?.title || "New conversation"}</h2>
      {(!embedded || project) && <span className="badge">{projects.find(item => item.id === project)?.name || (project ? "Project selected" : "Workspace")}</span>}
    </div><p hidden={embedded} className="muted">Messages and selected saved evidence are sent to your configured AI provider. OpenAI processes them remotely; photo transfer needs separate consent.</p><p hidden={embedded} className="muted">Exact saved values come from application tools. AI planning guidance can be mistaken; inspect inputs and evidence.</p>{events.length === 0 && <p className="agent-empty-conversation">Describe what you need. I’ll ask for any missing details.</p>}<AgentTimeline events={events} live={live} compact={embedded} projectId={project} canWrite={["admin", "manager", "editor"].includes(projects.find(item => item.id === project)?.role || "")} busy={busy} onConfirm={(action, checks) => decide(action, "confirm", {input_hash: action.input_hash, confirm: true, acknowledgements: checks})} onCancel={action => decide(action, "cancel")} onCheckJob={checkJob} />{!embedded && composer}</section>
    <section hidden={embedded && !showTools} className="card" aria-label="Local attachments"><h2>Local attachments</h2><p>Upload files for a specific tool. File bytes stay out of text planning; hosted photo review requires separate consent.</p><label>Add local attachment<input aria-label="Add local attachment" type="file" accept=".csv,.json,.ifc,.txt,.jpg,.jpeg,.png" disabled={busy} onChange={e => {const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; if (file.size > maxUploadBytes) {setError("File exceeds the configured upload limit"); return;} void run(async () => {const data = new FormData(); data.set("file", file); await api(`${base}/attachments/`, {method: "POST", body: data}); update(await api<AgentConversation>(`${base}/`));});}} /></label><ul>{conversation?.attachments.map(item => <li key={item.id}>{item.name} · {item.size} bytes <code>{item.id}</code><small className="agent-hash">SHA-256 {item.sha256}</small></li>)}</ul></section>
    <section hidden={embedded && !showTools} className="card"><details><summary>Explicit tool panel · works without AI planning</summary><p>Inspect the schema and supply explicit inputs. Reads run immediately; other operations create reviewable proposals.</p><label>Find a tool<input aria-label="Find a tool" value={filter} onChange={e => setFilter(e.target.value)} /></label><label>Application tool<select aria-label="Application tool" value={toolName} disabled={busy} onChange={e => {setToolName(e.target.value); setSchema(null);}}><option value="">Select a tool</option>{filteredTools.map(tool => <option key={tool.name} value={tool.name}>{tool.group} · {tool.title} · {tool.method}</option>)}</select></label><button type="button" className="secondary" disabled={busy || !selected} onClick={() => {void run(async () => {const value = await api<AgentCatalog>(`/agent/tools/?tool=${encodeURIComponent(toolName)}`); setSchema(value.tools[0]);});}}>Inspect tool schema</button>{schema !== null && <pre className="agent-json" aria-label="Tool schema">{JSON.stringify(schema, null, 2)}</pre>}<form aria-label="Explicit tool request" onSubmit={e => {e.preventDefault(); if (!selected) return; let args: unknown; try {args = JSON.parse(argumentsText);} catch {setError("Tool inputs must be valid JSON"); return;} propose(selected, args);}}><label>Tool inputs JSON<textarea aria-label="Tool inputs JSON" rows={8} maxLength={32768} value={argumentsText} disabled={busy} onChange={e => setArgumentsText(e.target.value)} /></label><button disabled={busy || !selected || schema === null}>{selected?.confirmation_required ? "Propose tool action" : "Run read tool"}</button></form></details></section><div hidden={embedded && !showTools} className="actions"><button type="button" className="secondary" disabled={busy} onClick={() => {if (!window.confirm("Delete this private conversation and its attachments? Saved project records remain.")) return; void run(async () => {await api(`${base}/`, {method: "DELETE"}); setConversations(old => old.filter(item => item.id !== conversation!.id)); setConversation(null); workspace?.notifyHistoryChange({kind: "deleted", id: conversation!.id});});}}>Delete conversation and attachments</button></div></> : <section className="card agent-welcome"><div className="agent-welcome-icon" aria-hidden="true"><AgentIcon name="spark" /></div><h2>{embedded ? "How can I help?" : "Start with a conversation"}</h2><p>Your project assistant, from first concept to the next decision.</p><div className="agent-starters">{["Show my projects", "Help me create a building concept", "Explain my estimate and schedule", "What can you help me with?"].map(prompt => <button type="button" className="agent-starter" key={prompt} onClick={() => {setText(prompt); document.getElementById(embedded ? "floating-agent-message" : "agent-message")?.focus();}}><AgentIcon name="spark" /><span>{prompt}</span><AgentIcon name="arrow" /></button>)}</div><small className="agent-welcome-note">Start anywhere. I’ll ask for the details I need.</small>{!embedded && composer}</section>}
    {project && <div hidden={embedded && !showTools && !showLegacy}><SavedAssistantHistory key={`${project}:${showLegacy ? "saved-source" : "history"}`} projectId={project} canWrite={["admin", "manager", "editor"].includes(projects.find(item => item.id === project)?.role || "")} initialInteraction={project === initialProject && showLegacy ? initialInteraction : null} initialEvidence={project === initialProject && showLegacy ? initialEvidence : null} initialOffset={project === initialProject ? historyOffset : 0} /></div>}
    <div ref={bottom} /></div>{embedded && composer}</div>{busy && !embedded && <div className="agent-working" role="status"><span className="agent-thinking-dots" aria-hidden="true"><i /><i /><i /></span>Working on your request. You can minimize and come back.</div>}</div>;
}
