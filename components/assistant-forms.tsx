"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { AssistantEvidence } from "@/components/assistant-evidence";
import { assistantProviderName, type AssistantInteraction, type AssistantSource, type AssistantSourceChoice, type AssistantStatus, type EvidenceBundle } from "@/lib/assistant-types";

const sourceKey = (source: AssistantSource) => `${source.kind}:${source.id ?? ""}`;

export function AssistantForms({ projectId, status: initialStatus, choices, initialSource, initialEvidence }: {
  projectId: string; status: AssistantStatus; choices: AssistantSourceChoice[]; initialSource: AssistantSource;
  initialEvidence: EvidenceBundle | null;
}) {
  const router = useRouter(); const [status, setStatus] = useState(initialStatus);
  const [selected, setSelected] = useState(sourceKey(initialSource)); const [evidence, setEvidence] = useState(initialEvidence);
  const [question, setQuestion] = useState(""); const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState<"answer" | "brief" | "evidence" | "status" | null>(null); const [error, setError] = useState("");
  const selectedSource = choices.find(choice => sourceKey(choice) === selected);
  const available = status.enabled && status.available;
  async function request(kind: "answer" | "brief" | "evidence" | "status") {
    setError(""); setBusy(kind);
    try {
      if (kind === "status") { setStatus(await api<AssistantStatus>(`/projects/${projectId}/assistant/status/`)); return; }
      if (kind === "brief") {
        const result = await api<AssistantInteraction>(`/projects/${projectId}/assistant/briefs/`, { method: "POST", body: JSON.stringify({ brief: brief.trim() }) });
        router.push(`/projects/${projectId}/assistant?interaction=${result.id}`); router.refresh(); return;
      }
      if (!selectedSource) throw new Error("Choose a saved source before continuing.");
      const source: AssistantSource = { kind: selectedSource.kind, id: selectedSource.id };
      if (kind === "evidence") {
        const params = new URLSearchParams({ kind: source.kind }); if (source.id) params.set("id", source.id);
        setEvidence(await api<EvidenceBundle>(`/projects/${projectId}/assistant/evidence/?${params}`)); return;
      }
      const result = await api<AssistantInteraction>(`/projects/${projectId}/assistant/`, { method: "POST", body: JSON.stringify({ question: question.trim(), source }) });
      router.push(`/projects/${projectId}/assistant?interaction=${result.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "The assistant request failed. Please try again."); }
    finally { setBusy(null); }
  }
  function submit(event: FormEvent<HTMLFormElement>, kind: "answer" | "brief") { event.preventDefault(); void request(kind); }
  return <>
    <section className="panel" aria-label="AI provider status"><div className="section-title"><h2>AI provider</h2><span className="badge" data-testid="assistant-status">{!status.enabled ? "Disabled" : status.available ? status.provider === "openai" ? "Ready" : "Available" : "Unavailable"}</span></div>
      <p>{status.message}</p><p data-testid="assistant-configured-provider">Provider: {assistantProviderName(status.provider)} · Model: {status.model}. Core design, estimates, schedules and saved evidence remain available independently.</p>
      <p className="notice">{status.provider === "openai" ? "Questions send your question and selected saved evidence to OpenAI. Brief extraction sends your brief to OpenAI." : "Ollama processes questions, selected saved evidence and briefs locally."}</p>
      <button type="button" className="secondary" disabled={busy !== null} onClick={() => void request("status")}>Check AI status</button>
    </section>
    {error && <p role="alert" className="error">{error}</p>}
    <section className="panel"><form aria-label="Ask project assistant" onSubmit={event => submit(event, "answer")}>
      <h2>Ask about saved evidence</h2><p>Choose one project or immutable source version. Answers preserve cited values and missingness; they do not calculate, approve or change project data.</p>
      <label>Assistant evidence source<select name="source" required value={selected} disabled={busy !== null} onChange={event => { setSelected(event.target.value); setEvidence(null); }}>{choices.map(choice => <option key={sourceKey(choice)} value={sourceKey(choice)}>{choice.label}</option>)}</select></label>
      <button type="button" className="secondary" disabled={busy !== null || !selectedSource} onClick={() => void request("evidence")}>{busy === "evidence" ? "Reading saved evidence…" : "View saved evidence"}</button>
      <label className="assistant-question">Assistant question<textarea name="question" required maxLength={2000} rows={4} value={question} onChange={event => setQuestion(event.target.value)} placeholder="Ask about quantities, cost coverage, a saved schedule or scenario changes" /></label>
      <button disabled={!available || busy !== null || !selectedSource}>{busy === "answer" ? "Reading AI response…" : "Ask project assistant"}</button>
      {!available && <p className="notice">AI is {status.enabled ? "unavailable" : "disabled"}. You can still inspect saved evidence and earlier interactions.</p>}
    </form>{evidence && <AssistantEvidence projectId={projectId} evidence={evidence} />}</section>
    <section className="panel"><form aria-label="Structure concept brief" onSubmit={event => submit(event, "brief")}>
      <h2>Structure a conceptual building brief</h2><p>Extract only values stated in your brief. Missing inputs remain blank. An editor must review, complete and explicitly preview or save the normal rectangular concept form.</p>
      <label>Concept brief<textarea name="brief" required maxLength={4000} rows={6} value={brief} onChange={event => setBrief(event.target.value)} placeholder="State a concept name, plot and footprint dimensions and units, storeys, floor height and rectangular template. Slab thickness is optional." /></label>
      <button disabled={!available || busy !== null}>{busy === "brief" ? "Structuring brief…" : "Structure concept brief"}</button>
    </form></section>
  </>;
}
