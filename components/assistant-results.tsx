"use client";
import { useState } from "react";
import { ConceptForm } from "@/components/concept-form";
import { ConceptViewer } from "@/components/concept-viewer";
import { AssistantEvidence, AssistantFacts } from "@/components/assistant-evidence";
import { assistantProviderName, briefFieldLabels, type AssistantInteraction, type BriefDraft } from "@/lib/assistant-types";
import type { ConceptFormDraft, DesignPreview } from "@/lib/concept-types";

function conceptDraft(brief: BriefDraft): ConceptFormDraft {
  const value = (key: keyof BriefDraft["fields"]) => brief.fields[key]?.value;
  const unit = (key: "plot_unit" | "building_unit") => { const raw = value(key); return raw === "m" || raw === "ft" ? raw : undefined; };
  return {
    name: value("name"), plot: { width: value("plot_width"), depth: value("plot_depth"), unit: unit("plot_unit") },
    building: { footprint_width: value("footprint_width"), footprint_depth: value("footprint_depth"), storeys: value("storeys"), floor_to_floor_height: value("floor_to_floor_height"), slab_thickness: value("slab_thickness"), unit: unit("building_unit"), template: value("template") === "rectangular" ? "rectangular" : undefined },
  };
}

export function AssistantResults({ interaction, canWrite }: { interaction: AssistantInteraction; canWrite: boolean }) {
  const [review, setReview] = useState(false); const [preview, setPreview] = useState<DesignPreview | null>(null);
  const brief = interaction.brief;
  return <section className="panel assistant-results" aria-label="Saved assistant interaction" data-testid="assistant-result">
    <div className="section-title"><h2>Saved {interaction.kind === "brief" ? "brief extraction" : "grounded answer"}</h2><span className="badge">Immutable interaction</span></div>
    <p className="assistant-input" data-testid="assistant-saved-question">{interaction.question}</p>
    <p className="notice">Human review required. AI selects source-backed facts or extracts quoted inputs; deterministic engines remain responsible for quantities, costs, geometry and schedule arithmetic.</p>
    {interaction.warnings.map((warning, index) => <p className="notice" key={index}>{warning}</p>)}
    {interaction.answer !== null && <p className="assistant-answer" data-testid="assistant-answer">{interaction.answer}</p>}
    {interaction.claims.length > 0 && <section aria-label="Cited answer claims"><h2>Cited saved facts</h2><AssistantFacts projectId={interaction.project_id} facts={interaction.claims} scope="claim" /></section>}
    {brief && <section aria-label="Extracted concept brief"><h2>Quoted concept inputs</h2>
      <p>These fields are proposals verified against the saved brief. Missing inputs require explicit human entries.</p>
      <dl className="assistant-brief-fields">{Object.entries(brief.fields).map(([key, field]) => field && <div key={key} data-testid={`assistant-brief-${key}`}><dt>{briefFieldLabels[key as keyof typeof briefFieldLabels]}</dt><dd>{field.value}<blockquote>{field.quote}</blockquote></dd></div>)}</dl>
      <h2>Missing inputs</h2>{brief.missing_fields.length > 0 ? <ul>{brief.missing_fields.map(key => <li key={key}>{briefFieldLabels[key] ?? key}</li>)}</ul> : <p>Essential concept inputs are present. Review source quotes and validation before saving.</p>}
      {brief.warnings.map((warning, index) => <p key={index} className="notice">{warning}</p>)}
      {canWrite ? <>{!review ? <button type="button" className="secondary" onClick={() => setReview(true)}>Review concept draft</button> : <div className="assistant-draft-review">
        <ConceptForm projectId={interaction.project_id} version={null} unit="m" draft={conceptDraft(brief)} onEdit={() => setPreview(null)} onPreview={setPreview} />
        {preview && <section className="panel" aria-label="Reviewed concept preview"><h2>Unsaved deterministic concept preview</h2><ConceptViewer design={preview} /><div className="quantity-list">{preview.quantities.map(quantity => <details key={quantity.kind} data-testid={`quantity-${quantity.kind}`}><summary><span>{quantity.kind.replaceAll("_", " ")}</span><strong>{quantity.value === null ? "Unavailable" : `${quantity.value} ${quantity.unit === "m2" ? "m²" : quantity.unit === "m3" ? "m³" : quantity.unit}`}</strong></summary><p>{quantity.method}</p><pre>{JSON.stringify(quantity.inputs, null, 2)}</pre></details>)}</div>{[...preview.assumptions, ...preview.exclusions].map((text, index) => <p key={index}>{text}</p>)}</section>}
      </div>}</> : <p className="notice">A project editor must review, complete and explicitly save any proposed concept. Your current access allows reading and asking questions.</p>}
    </section>}
    {interaction.evidence && <details className="concept-provenance"><summary>Full retained evidence bundle</summary><AssistantEvidence projectId={interaction.project_id} evidence={interaction.evidence} /></details>}
    <details className="concept-provenance"><summary>Provider trace and saved provenance</summary><p>Interaction: {interaction.id}<br />Saved: {interaction.created_at}<br />Provider: {assistantProviderName(interaction.provider.provider)}<br />Model: {interaction.provider.model}<br />Model digest: {interaction.provider.model_digest ?? "Unavailable"}<br />Server version: {interaction.provider.server_version ?? "Unavailable"}<br />Response ID: {typeof interaction.provider.options.response_id === "string" ? interaction.provider.options.response_id : "Unavailable"}<br />Prompt version: {interaction.provider.prompt_version}<br />Input tokens: {interaction.provider.input_tokens ?? "Unavailable"}<br />Output tokens: {interaction.provider.output_tokens ?? "Unavailable"}<br />Response duration: {interaction.provider.duration_ms} ms</p><pre>{JSON.stringify(interaction.provider.options, null, 2)}</pre></details>
  </section>;
}
