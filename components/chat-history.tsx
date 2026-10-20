"use client";

import { useEffect, useRef, useState } from "react";
import { AgentIcon } from "@/components/agent-icons";
import { api } from "@/lib/api";
import { applyConversationChange, type AgentConversation, type ConversationSummary } from "@/lib/agent-types";
import { useAgentWorkspace, type AgentLaunch } from "@/lib/agent-workspace";
import type { Project } from "@/lib/types";

export function ChatHistory({launch}: {launch: AgentLaunch}) {
  const workspace = useAgentWorkspace();
  const change = workspace?.historyChange;
  const [items, setItems] = useState(launch.conversations);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => {if (change) setItems(old => applyConversationChange(old, change));}, [change]);
  useEffect(() => {setItems(launch.conversations);}, [launch.conversations]);
  useEffect(() => {if (editing) nameInput.current?.focus();}, [editing]);

  async function run(operation: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true; setWorking(true); setError(""); setNotice("");
    try {await operation();} catch (cause) {setError(cause instanceof Error ? cause.message : "The chat could not be updated. Please try again.");}
    finally {inFlight.current = false; setWorking(false);}
  }
  function open(item: ConversationSummary) {void run(async () => {
    const conversation = await api<AgentConversation>(`/agent/conversations/${item.id}/`);
    const projects = [...launch.projects];
    if (conversation.project_id && !projects.some(p => p.id === conversation.project_id)) projects.push(await api<Project>(`/projects/${conversation.project_id}/`));
    workspace?.notifyHistoryChange({kind: "saved", conversation});
    workspace?.openAgent({...launch, projects, conversations: items, initialProject: conversation.project_id || "", initialConversation: conversation}, true);
  });}
  function rename(id: string) {void run(async () => {
    const conversation = await api<AgentConversation>(`/agent/conversations/${id}/`, {method: "PUT", body: JSON.stringify({title: title.trim()})});
    setItems(old => applyConversationChange(old, {kind: "saved", conversation}));
    workspace?.notifyHistoryChange({kind: "saved", conversation});
    setEditing(null); setNotice("Chat renamed.");
  });}
  function remove(id: string) {void run(async () => {
    await api(`/agent/conversations/${id}/`, {method: "DELETE"});
    setItems(old => old.filter(item => item.id !== id));
    workspace?.notifyHistoryChange({kind: "deleted", id});
    setDeleting(null); setNotice("Chat deleted. Saved project records are unchanged.");
  });}
  const matches = items.filter(item => item.title.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="chat-history-page" aria-label="Your chats">
    <div className="chat-history-toolbar"><label className="chat-history-search"><AgentIcon name="search" /><span className="sr-only">Search chat history</span><input type="search" aria-label="Search chat history" placeholder="Search your chats…" value={search} onChange={e => setSearch(e.target.value)} /></label><div className="actions"><button type="button" className="secondary" disabled={working} onClick={() => {void run(async () => setItems((await api<{items: ConversationSummary[]}>("/agent/conversations/")).items));}}>Refresh</button><button type="button" disabled={working || !workspace} onClick={() => workspace?.openAgent({...launch, conversations: items, initialProject: "", initialConversation: undefined, initialInteraction: null, initialEvidence: null}, true)}><AgentIcon name="plus" />New chat</button></div></div>
    {error && <p className="error" role="alert">{error}</p>}
    <p className="chat-history-notice" role="status">{notice || `${items.length} saved ${items.length === 1 ? "chat" : "chats"} · Only visible to you`}</p>
    {!items.length ? <div className="empty"><span className="agent-avatar"><AgentIcon name="chat" /></span><h2>No chats yet</h2><p>Start a conversation with the agent. Your chats will appear here so you can return to them anytime.</p></div> : !matches.length ? <div className="empty"><h2>No matching chats</h2><p>Try another name or clear your search.</p></div> : <ul className="chat-history-list">{matches.map(item => <li key={item.id}>
      <article className="chat-history-card" aria-label={item.title}>
        <span className="agent-avatar"><AgentIcon name="chat" /></span>
        <div className="chat-history-details"><h2><button type="button" className="subtle" disabled={working || !workspace} onClick={() => open(item)}>{item.title}</button></h2><p>{launch.projects.find(project => project.id === item.project_id)?.name || (item.project_id ? "Project conversation" : "Workspace conversation")}</p></div>
        <div className="actions chat-history-actions"><button type="button" className="secondary" disabled={working || !workspace} onClick={() => open(item)}>Open chat</button><button type="button" className="secondary" disabled={working} onClick={() => {setDeleting(null); setEditing(item.id); setTitle(item.title); setError("");}}>Rename</button><button type="button" className="subtle chat-delete-button" disabled={working} onClick={() => {setEditing(null); setDeleting(item.id); setError("");}}>Delete</button></div>
        {editing === item.id && <form className="chat-history-edit" aria-label="Rename chat" onSubmit={e => {e.preventDefault(); if (title.trim()) rename(item.id);}}><label>Chat name<input ref={nameInput} value={title} maxLength={120} required disabled={working} onChange={e => setTitle(e.target.value)} onKeyDown={e => {if (e.key === "Escape" && !working) setEditing(null);}} /></label><div className="actions"><button disabled={working || !title.trim()}>Save name</button><button type="button" className="secondary" disabled={working} onClick={() => setEditing(null)}>Cancel</button></div></form>}
        {deleting === item.id && <section className="chat-history-delete" role="alertdialog" aria-labelledby={`delete-chat-${item.id}`}><h3 id={`delete-chat-${item.id}`}>Delete “{item.title}”?</h3><p>This permanently removes the chat and its local attachments. Saved project records remain.</p><div className="actions"><button type="button" className="danger" disabled={working} onClick={() => remove(item.id)}>Delete chat</button><button type="button" className="secondary" disabled={working} onClick={() => setDeleting(null)}>Keep chat</button></div></section>}
      </article>
    </li>)}</ul>}
  </section>;
}
