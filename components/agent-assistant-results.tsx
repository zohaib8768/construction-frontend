"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { AssistantEvidence } from "@/components/assistant-evidence";
import { AssistantResults } from "@/components/assistant-results";
import type { AgentEvent } from "@/lib/agent-types";
import type { AssistantHistory, AssistantInteraction, EvidenceBundle } from "@/lib/assistant-types";

// Rich views only interpret successful, complete responses from the assistant's
// typed routes. Other tools (and truncated/error responses) retain generic JSON.
export function AgentAssistantResult({ event, projectId, canWrite }: {event: AgentEvent; projectId: string; canWrite: boolean}) {
  const result = event.result;
  if (!projectId || event.state !== "completed" || result?.status !== "completed" || result.truncated || !result.data || typeof result.data !== "object") return null;
  const path = event.tool?.path;
  const prefix = "/api/v1/projects/{project_id}/assistant/";
  const isInteraction = (event.tool?.method === "POST" && (path === prefix || path === `${prefix}briefs/`)) || (event.tool?.method === "GET" && path === `${prefix}{interaction_id}/`);
  if (isInteraction) {
    const value = result.data as AssistantInteraction;
    if (value.project_id === projectId && (value.kind === "answer" || value.kind === "brief") && Array.isArray(value.claims) && Array.isArray(value.warnings) && value.provider) return <AssistantResults key={value.id} interaction={value} canWrite={canWrite} />;
  }
  if (event.tool?.method === "GET" && path === `${prefix}evidence/`) {
    const value = result.data as EvidenceBundle;
    if (value.source && Array.isArray(value.facts) && Array.isArray(value.warnings) && typeof value.evidence_hash === "string") return <AssistantEvidence projectId={projectId} evidence={value} />;
  }
  return null;
}

export function SavedAssistantHistory({ projectId, initialInteraction, initialEvidence, initialOffset = 0, canWrite = false }: {projectId: string; initialInteraction: AssistantInteraction | null; initialEvidence: EvidenceBundle | null; initialOffset?: number; canWrite?: boolean}) {
  const [history, setHistory] = useState<AssistantHistory | null>(null);
  const [interaction, setInteraction] = useState(initialInteraction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function read(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await operation(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Saved interactions could not be loaded."); } finally { setBusy(false); }
  }
  function load(offset: number) { void read(async () => setHistory(await api<AssistantHistory>(`/projects/${projectId}/assistant/?offset=${offset}&limit=20`))); }
  return <section className="card" aria-label="Saved answers and briefs"><h2>Saved answers and briefs</h2><p>Earlier saved interactions remain available here. Use the conversation above for new questions and tasks.</p>
    <button type="button" className="secondary" disabled={busy} onClick={() => load(initialOffset)}>Load saved answers and briefs</button>
    {error && <p role="alert">{error}</p>}
    {history && <><p>{history.total} saved interactions</p><nav className="version-history" aria-label="Saved interaction history">{history.items.map(item => <button className="secondary" type="button" key={item.id} disabled={busy} aria-pressed={interaction?.id === item.id} onClick={() => {void read(async () => setInteraction(await api<AssistantInteraction>(`/projects/${projectId}/assistant/${item.id}/`)));}}>{item.kind === "brief" ? "Brief" : "Answer"} · {item.question.slice(0, 100)}</button>)}</nav><nav className="pagination" aria-label="Saved interaction pages">{history.offset > 0 && <button className="secondary" type="button" disabled={busy} onClick={() => load(Math.max(0, history.offset - history.limit))}>Newer interactions</button>}{history.offset + history.limit < history.total && <button className="secondary" type="button" disabled={busy} onClick={() => load(history.offset + history.limit)}>Older interactions</button>}</nav></>}
    {interaction?.project_id === projectId && <AssistantResults key={interaction.id} interaction={interaction} canWrite={canWrite} />}
    {initialEvidence && <AssistantEvidence projectId={projectId} evidence={initialEvidence} />}
  </section>;
}
