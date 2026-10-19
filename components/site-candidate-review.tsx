"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import type { IfcModel } from "@/lib/ifc-types";
import type { SiteObservation } from "@/lib/site-observation-types";
import type { SiteCandidatePreview } from "@/lib/site-candidate-types";
import { FormError } from "@/components/form-error";

const assessmentLabels = {
  appearance_consistent: "Appearance compatible; identity unverified",
  appearance_inconsistent: "Appearance differs from the proposed class",
  possible_obstruction: "Possible photo obstruction",
  uncertain: "Uncertain; inspect manually",
  not_assessed: "Not assessed by AI",
  ambiguous: "Competing model projections; identity ambiguous",
};

function number(form: FormData, name: string) {
  const text = String(form.get(name) ?? "").trim();
  if (!text || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(Number(text))) throw new Error("Enter explicit finite camera numbers.");
  return Number(text);
}

export function SiteCandidateReview({ projectId, observation, model }: { projectId: string; observation: SiteObservation; model: IfcModel }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [result, setResult] = useState<SiteCandidatePreview | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const lifecycle = useRef({ generation: 0, controller: null as AbortController | null });
  const sourceKey = `${projectId}:${observation.id}:${model.id}:${observation.content_hash}:${model.snapshot.content_hash}`;
  const [resultSource, setResultSource] = useState("");
  useEffect(() => {
    const current = lifecycle.current;
    formRef.current?.reset(); setResult(null); setError(""); setBusy(false);
    return () => { current.generation++; current.controller?.abort(); };
  }, [sourceKey]);
  function invalidate() { lifecycle.current.generation++; lifecycle.current.controller?.abort(); setResult(null); setError(""); setBusy(false); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); invalidate();
    const generation = lifecycle.current.generation; const controller = new AbortController(); lifecycle.current.controller = controller;
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      if (form.get("candidate-consent") !== "on") throw new Error("Confirm that OpenAI may receive this photo thumbnail for this request.");
      if (form.get("candidate-coordinates") !== "on") throw new Error("Confirm the camera uses the sanitized preview coordinates.");
      const ids = form.getAll("candidate-elements").map(String);
      if (!ids.length || ids.length > 8) throw new Error("Select one to eight native IFC elements.");
      const rotation: unknown = JSON.parse(String(form.get("candidate-rotation") ?? ""));
      const translation: unknown = JSON.parse(String(form.get("candidate-translation") ?? ""));
      const vector = (value: unknown): value is number[] => Array.isArray(value) && value.length === 3 && value.every(item => typeof item === "number" && Number.isFinite(item));
      if (!Array.isArray(rotation) || rotation.length !== 3 || !rotation.every(vector) || !vector(translation)) throw new Error("Supply a finite 3 × 3 rotation matrix and three-value translation as JSON.");
      const provenance = String(form.get("candidate-provenance") ?? "").trim();
      if (!provenance) throw new Error("Explain the source and limitations of the candidate camera.");
      const response = await api<SiteCandidatePreview>(`/projects/${projectId}/site-registrations/review-candidates/`, {
        method: "POST", signal: controller.signal,
        body: JSON.stringify({ observation_id: observation.id, model_version_id: model.id, element_ids: ids, confirm_hosted_image_transfer: true, calibration: {
          model: "rectified_pinhole", fx_px: number(form, "candidate-fx"), fy_px: number(form, "candidate-fy"), cx_px: number(form, "candidate-cx"), cy_px: number(form, "candidate-cy"),
          rotation_world_to_camera: rotation, translation_world_to_camera_m: translation, provenance, confirm_preview_coordinates: true,
        } }),
      });
      if (lifecycle.current.generation === generation) { setResult(response); setResultSource(sourceKey); }
    } catch (err) { if (lifecycle.current.generation === generation) setError(err instanceof Error ? err.message : "Unable to review photo candidates."); }
    finally { if (lifecycle.current.generation === generation) setBusy(false); }
  }
  return <section className="panel site-candidate-review" aria-label="First-photo IFC candidate review">
    <h2>Review IFC candidates in a first photo</h2>
    <p>Supply a camera and select up to eight elements. No reference photo or manually labelled pixels are required. Local geometry checks sampled visibility; optional OpenAI image review checks whether the appearance in each projected region fits the IFC class. Similar objects and incorrect cameras can give misleading suggestions.</p>
    <form ref={formRef} aria-label="Review photo candidates" onSubmit={submit} onChange={invalidate}>
      <label>Candidate IFC elements<select name="candidate-elements" multiple required size={Math.min(6, Math.max(2, model.snapshot.elements.length))}>{model.snapshot.elements.map(element => <option key={element.id} value={element.id}>{element.element_type} · {element.name} · {element.key}</option>)}</select></label>
      <div className="field-grid">{[["fx", "Candidate focal length fx (px)"], ["fy", "Candidate focal length fy (px)"], ["cx", "Candidate principal point u (px)"], ["cy", "Candidate principal point v (px)"]].map(([key, label]) => <label key={key}>{label}<input name={`candidate-${key}`} required inputMode="decimal" /></label>)}</div>
      <label>Candidate rotation matrix (JSON)<textarea name="candidate-rotation" required rows={3} /></label>
      <label>Candidate translation in metres (JSON)<textarea name="candidate-translation" required rows={2} /></label>
      <label>Candidate camera source and limitations<textarea name="candidate-provenance" required maxLength={2000} rows={2} /></label>
      <label className="scope-confirm"><input type="checkbox" name="candidate-coordinates" required />I confirm this camera uses the {observation.photo.width} × {observation.photo.height} sanitized, rectified preview coordinates.</label>
      <p>This request can send a metadata-free PNG thumbnail (at most 512 × 512), selected IFC classes and projected boxes to OpenAI using the configured model. Original files, IFC files, element names and project details are excluded. The configured local text model does not support this feature; no provider fallback is used.</p>
      <label className="scope-confirm"><input type="checkbox" name="candidate-consent" required />I authorize OpenAI to receive this photo thumbnail for this request.</label>
      <FormError message={error} id="candidate-review-error" />
      <button type="submit" disabled={busy}>{busy ? "Reviewing photo candidates…" : "Review appearance with OpenAI"}</button>
    </form>
    {result && resultSource === sourceKey && <section aria-label="Unsaved photo candidate review">
      <h3>Suggestions · Not saved · Needs human review</h3>
      <p>{result.provider ? `${result.provider.model} · ${result.thumbnail_width} × ${result.thumbnail_height} thumbnail sent` : "No image sent: no unambiguous, supported, sampled-visible candidates."}</p>
      <div className="boq-table" role="region" aria-label="Candidate review results" tabIndex={0}><table><thead><tr><th>Native element</th><th>Model geometry</th><th>Photo appearance</th><th>Projected preview box (px)</th></tr></thead><tbody>{result.candidates.map(candidate => <tr key={candidate.element_id}>
        <td><Link href={`/projects/${projectId}/site-registrations?${new URLSearchParams({ observation: observation.id, model: model.id, element: candidate.element_id })}`}>Inspect {candidate.ifc_class} native vertices</Link></td>
        <td>{candidate.geometry_status.replaceAll("_", " ")} · {candidate.visible_sample_count}/{candidate.sampled_count} samples</td>
        <td>{assessmentLabels[candidate.assessment] ?? "Unsupported assessment; inspect manually"}</td>
        <td>{candidate.projected_bounds_px?.map(value => value.toFixed(2)).join(", ") ?? "Unavailable"}</td>
      </tr>)}</tbody></table></div>
      <ul>{result.limitations.map(item => <li key={item}>{item}</li>)}</ul>
      <details className="site-provenance"><summary>Candidate evidence and provider provenance</summary><pre>{JSON.stringify({ engine_version: result.engine_version, calibration: result.calibration, provenance: result.provenance, provider: result.provider, thumbnail_hash: result.thumbnail_hash }, null, 2)}</pre></details>
    </section>}
  </section>;
}
