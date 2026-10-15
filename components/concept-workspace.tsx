"use client";
import { useState } from "react";
import { ConceptForm } from "@/components/concept-form";
import { ConceptViewer } from "@/components/concept-viewer";
import type { ConceptVersion, DesignPreview } from "@/lib/concept-types";

const labels: Record<string, string> = { footprint: "Footprint", gross_floor_area: "Gross floor area", gross_envelope_wall_area: "Gross envelope wall area", slab_volume: "Slab volume" };
export function ConceptWorkspace({ projectId, version, canWrite, unit }: { projectId: string; version: ConceptVersion | null; canWrite: boolean; unit: "m" | "ft" }) {
  const [preview, setPreview] = useState<DesignPreview | null>(null);
  const [edited, setEdited] = useState(false);
  const design = preview || version?.snapshot;
  return <>
    <div className="notice concept-notice"><strong>Conceptual massing · human review required</strong><p>Rectangular geometry and gross quantities only. No structural design or building-code assessment.</p></div>
    <div className={`concept-layout ${canWrite ? "" : "read-only"}`}>
      {canWrite && <ConceptForm projectId={projectId} version={version} unit={unit} onEdit={() => { setEdited(true); setPreview(null); }} onPreview={result => { setPreview(result); setEdited(false); }} />}
      <section className="panel concept-results" id="concept-snapshot">
        <div className="section-title"><h2>{preview ? "Unsaved preview" : version ? `Saved version ${version.ordinal}` : "Concept preview"}</h2><span className="badge">Conceptual</span></div>
        {edited && <p role="status">{version ? "Inputs changed. Preview or save to apply them; shown results belong to the saved version." : "Inputs changed. Preview or save to calculate them."}</p>}
        {!design ? <p>Enter dimensions and choose Preview concept to calculate the massing and quantities.</p> : <>
          <ConceptViewer design={design} />
          <dl className="details concept-dimensions"><div><dt>Footprint dimensions</dt><dd>{design.parameters.footprint_width_m} × {design.parameters.footprint_depth_m} m</dd></div><div><dt>Storeys / floor height</dt><dd>{design.parameters.storeys} / {design.parameters.floor_height_m} m</dd></div><div><dt>Slab thickness</dt><dd>{design.parameters.slab_thickness_m ? `${design.parameters.slab_thickness_m} m` : "Not provided"}</dd></div></dl>
          <h2 className="quantity-heading">Normalized quantities</h2>
          <div className="quantity-list">{design.quantities.map(q => <details key={q.kind} id={q.id ? `quantity-${q.id}` : undefined} data-testid={`quantity-${q.kind}`}>
            <summary><span>{labels[q.kind] || q.kind}</span><strong>{q.status === "available" ? `${q.value} ${q.unit === "m2" ? "m²" : "m³"}` : "Unavailable"}</strong></summary>
            <div className="provenance"><p>Method: <code>{q.method}</code> · Source: {q.source_type}</p><dl>{Object.entries(q.inputs).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value ?? "Not provided"}</dd></div>)}</dl>{q.warnings.map(w => <p key={w}>{w}</p>)}<small>Element: {q.element_key}{q.element_id ? ` · ${q.element_id}` : " (preview)"}{q.id ? ` · Quantity: ${q.id}` : ""}</small></div>
          </details>)}</div>
          <details className="concept-provenance"><summary>Assumptions, exclusions and provenance</summary><ul>{design.assumptions.map(a => <li key={a}>{a}</li>)}</ul><p>Excluded: {design.exclusions.join("; ")}.</p><small>Engine: {design.engine_version}<br />Content hash: <code>{design.content_hash}</code>{!preview && version && <><br />Snapshot: {version.snapshot.id}<br />Model version: {version.id}{version.parent_version_id && <><br />Parent version: {version.parent_version_id}</>}</>}</small></details>
          <details className="concept-provenance"><summary>Canonical elements ({design.elements.length})</summary><ul>{design.elements.map(e => <li key={e.key}><strong>{e.name}</strong> · {e.geometry.size_m.join(" × ")} m · center ({e.geometry.center_m.join(", ")}) m{e.id && <small> · {e.id}</small>}</li>)}</ul></details>
        </>}
      </section>
    </div>
  </>;
}
