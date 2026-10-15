import { citationHref, type EvidenceBundle, type EvidenceFact } from "@/lib/assistant-types";

export function AssistantFacts({ projectId, facts, scope }: { projectId: string; facts: EvidenceFact[]; scope: string }) {
  return <ul className="assistant-facts">{facts.map(fact => {
    const href = citationHref(projectId, fact.citation);
    return <li key={fact.id} data-testid={`assistant-${scope}-${fact.id}`}>
      <div className="assistant-fact-heading"><strong>{fact.label}</strong><span className="badge">{fact.status}</span></div>
      <p className="assistant-fact-value">{fact.value === null ? "Unavailable" : String(fact.value)}{fact.value !== null && fact.unit ? ` ${fact.unit}` : ""}</p>
      <p>{fact.method}</p>{href ? <a href={href} aria-label={`View source for ${fact.label}`}>View saved source</a> : <span>Source link unavailable</span>}
      <details className="concept-provenance"><summary>Exact source reference</summary><p>Source: {fact.citation.kind} · {fact.citation.id}<br />Field: {fact.citation.field}<br />Source hash: {fact.citation.source_hash ?? "Not available"}</p></details>
    </li>;
  })}</ul>;
}

export function AssistantEvidence({ projectId, evidence }: { projectId: string; evidence: EvidenceBundle }) {
  return <section className="assistant-evidence" aria-label="Saved source evidence"><h2>Saved source evidence</h2>
    <p>Values below come from saved project records. Unavailable data remains unavailable.</p>
    {evidence.truncated && <p role="status" className="notice">Evidence is truncated. The selected source contains more records than this bounded evidence bundle.</p>}
    {evidence.warnings.map((warning, index) => <p key={index} className="notice">{warning}</p>)}
    {evidence.facts.length ? <AssistantFacts projectId={projectId} facts={evidence.facts} scope="evidence" /> : <p>No supported facts are available for this source.</p>}
    <details className="concept-provenance"><summary>Evidence provenance</summary><p>Tool: {evidence.tool_version}<br />Evidence hash: {evidence.evidence_hash}<br />Source: {evidence.source.kind} · {evidence.source.id ?? "Current project"}</p></details>
  </section>;
}
