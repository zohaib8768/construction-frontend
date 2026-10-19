"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { FormError } from "@/components/form-error";
import type { SiteObservation } from "@/lib/site-observation-types";
import type { IfcModel } from "@/lib/ifc-types";
import type { SitePosePreview, SiteCornerSuggestions, SiteRegistration, SiteMatchPreview } from "@/lib/site-registration-types";
import { SiteRegistrationOverlay } from "@/components/site-registration-overlay";
import { SitePhotoMatchPreview } from "@/components/site-match-preview";
import { SiteCornerSuggestionPreview } from "@/components/site-corner-suggestions";

function explicitNumber(value: FormDataEntryValue | null, label: string) {
  const text = String(value ?? "").trim();
  if (!text || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(Number(text))) throw new Error(`Enter an explicit finite number for ${label}.`);
  return Number(text);
}
function numericJson(value: FormDataEntryValue | null, matrix: boolean) {
  let parsed: unknown; try { parsed = JSON.parse(String(value ?? "")); } catch { throw new Error(`Enter the supplied ${matrix ? "3 × 3 rotation matrix" : "3-value translation"} as JSON.`); }
  const row = (item: unknown) => Array.isArray(item) && item.length === 3 && item.every(number => typeof number === "number" && Number.isFinite(number));
  if (matrix ? !Array.isArray(parsed) || parsed.length !== 3 || !parsed.every(row) : !row(parsed)) throw new Error(`The supplied ${matrix ? "rotation must be a 3 × 3 matrix" : "translation must contain 3 values"} of finite JSON numbers.`);
  return parsed;
}

export function SiteRegistrationForm({ projectId, observation, model, referenceRegistrations = [] }: { projectId: string; observation: SiteObservation; model: IfcModel; referenceRegistrations?: SiteRegistration[] }) {
  const router = useRouter(); const [rows, setRows] = useState([0, 1, 2, 3]); const [nextRow, setNextRow] = useState(4); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const formRef = useRef<HTMLFormElement>(null); const request = useRef({ generation: 0, controller: null as AbortController | null });
  const copiedIntrinsicsSource = useRef<string | null>(null);
  const reviewedIntrinsicsSource = useRef<string | null>(null);
  const [estimating, setEstimating] = useState(false); const [preview, setPreview] = useState<SitePosePreview | null>(null); const [poseApplied, setPoseApplied] = useState(false);
  const [cameraNotice, setCameraNotice] = useState("");
  const [suggesting, setSuggesting] = useState(false); const [suggestions, setSuggestions] = useState<SiteCornerSuggestions | null>(null);
  const [matching, setMatching] = useState(false); const [matches, setMatches] = useState<SiteMatchPreview | null>(null);
  const [referenceId, setReferenceId] = useState("");
  const [loadedReferences, setLoadedReferences] = useState<Record<number, { label: string; element_id: string; vertex_index: number }>>({});
  const eligibleReferences = referenceRegistrations.filter(item => item.review_status === "verified" && item.model_version_id === model.id && item.observation_id !== observation.id);
  const matchingReferenceCurrent = matches && eligibleReferences.some(item => item.id === matches.reference.registration_id && item.latest_review_id === matches.reference.review_id);
  const [rotation, setRotation] = useState(""); const [translation, setTranslation] = useState(""); const [provenance, setProvenance] = useState(""); const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    const lifecycle = request.current;
    // This stable object holds the latest request, including controllers created after the effect ran.
    // Capturing its generation value or its initial controller would leave later requests alive.
    formRef.current?.reset(); copiedIntrinsicsSource.current = null; reviewedIntrinsicsSource.current = null;
    setPreview(null); setSuggestions(null); setEstimating(false); setSuggesting(false); setMatches(null); setMatching(false); setReferenceId(""); setLoadedReferences({});
    setRotation(""); setTranslation(""); setProvenance(""); setConfirmed(false); setPoseApplied(false); setCameraNotice(""); setError("");
    return () => { lifecycle.generation++; lifecycle.controller?.abort(); };
  }, [projectId, observation.id, model.id]);
  function invalidatePreview(inputName?: string) {
    request.current.generation++; request.current.controller?.abort(); setPreview(null); setEstimating(false); setSuggestions(null); setSuggesting(false); setMatches(null); setMatching(false);
    if (inputName === "provenance") reviewedIntrinsicsSource.current = null;
    if (!inputName || inputName === "name" || inputName === "confirmation") return;
    setPoseApplied(false);
    if (copiedIntrinsicsSource.current !== null) {
      const source = copiedIntrinsicsSource.current; copiedIntrinsicsSource.current = null; setConfirmed(false);
      if (["rotation", "translation", "provenance"].includes(inputName)) {
        if (inputName !== "provenance") setProvenance(`${source} Camera manually edited after an estimated pose; review and document the camera source.`);
        setCameraNotice("Camera inputs were manually changed. Review the camera source and renew coordinate confirmation before saving.");
      } else {
        setRotation(""); setTranslation(""); setProvenance(source);
        setCameraNotice("The fitted camera was cleared because its intrinsics or reference points changed. Estimate again or explicitly supply a camera.");
      }
    }
  }
  function readReferences(form: FormData) {
    const points = rows.map((id, index) => {
      const label = String(form.get(`label-${id}`) ?? "").trim(); const elementId = String(form.get(`element-${id}`) ?? ""); const vertexIndex = explicitNumber(form.get(`vertex-${id}`), `point ${index + 1} vertex index`);
      if (!label || !model.snapshot.elements.some(element => element.id === elementId) || !Number.isSafeInteger(vertexIndex) || vertexIndex < 0) throw new Error(`Point ${index + 1} needs a label, selected IFC element and non-negative integer vertex index.`);
      return { label, element_id: elementId, vertex_index: vertexIndex };
    });
    if (new Set(points.map(point => point.label)).size !== points.length || new Set(points.map(point => `${point.element_id}:${point.vertex_index}`)).size !== points.length) throw new Error("Each reference point needs a unique label and element/vertex pair.");
    return points;
  }
  function readCorrespondences(form: FormData) {
    return readReferences(form).map((point, index) => ({ ...point, observed_pixel: [explicitNumber(form.get(`u-${rows[index]}`), `point ${index + 1} observed u`), explicitNumber(form.get(`v-${rows[index]}`), `point ${index + 1} observed v`)] }));
  }
  function readIntrinsics(form: FormData) {
    if (form.get("confirmation") !== "on") throw new Error("Confirm that the calibration and observed pixels refer to this sanitized preview.");
    const source = String(form.get("provenance") ?? "").trim(); if (!source) throw new Error("Enter the source and limitations of the supplied intrinsics.");
    return { model: "rectified_pinhole", fx_px: explicitNumber(form.get("fx_px"), "horizontal focal length"), fy_px: explicitNumber(form.get("fy_px"), "vertical focal length"), cx_px: explicitNumber(form.get("cx_px"), "principal point u"), cy_px: explicitNumber(form.get("cy_px"), "principal point v"), provenance: source, confirm_preview_coordinates: true };
  }
  async function estimatePose() {
    invalidatePreview(); setError(""); setCameraNotice(""); const generation = ++request.current.generation; const abort = new AbortController(); request.current.controller = abort; setEstimating(true);
    try {
      if (rows.length < 6) throw new Error("Camera estimation needs 6–24 non-coplanar IFC reference points. Manual supplied-camera registration still accepts four points.");
      const form = new FormData(formRef.current!); const intrinsics = readIntrinsics(form); intrinsics.provenance = copiedIntrinsicsSource.current ?? reviewedIntrinsicsSource.current ?? intrinsics.provenance; const points = readCorrespondences(form);
      const estimated = await api<SitePosePreview>(`/projects/${projectId}/site-registrations/estimate-pose/`, { method: "POST", body: JSON.stringify({ observation_id: observation.id, model_version_id: model.id, intrinsics, points }), signal: abort.signal });
      if (request.current.generation === generation) setPreview(estimated);
    } catch (err) { if (request.current.generation === generation) setError(err instanceof Error ? err.message : "Unable to estimate a camera from these reference points."); }
    finally { if (request.current.generation === generation) setEstimating(false); }
  }
  function useEstimatedCamera() {
    if (!preview) return;
    copiedIntrinsicsSource.current ??= reviewedIntrinsicsSource.current ?? provenance; reviewedIntrinsicsSource.current = null;
    setCameraNotice("");
    setRotation(JSON.stringify(preview.calibration.rotation_world_to_camera)); setTranslation(JSON.stringify(preview.calibration.translation_world_to_camera_m)); setProvenance(preview.calibration.provenance); setConfirmed(false); setPoseApplied(true);
  }
  async function suggestPixels() {
    invalidatePreview(); setError(""); const generation = ++request.current.generation; const abort = new AbortController(); request.current.controller = abort; setSuggesting(true);
    try {
      const form = new FormData(formRef.current!);
      const calibration = { ...readIntrinsics(form), rotation_world_to_camera: numericJson(form.get("rotation"), true), translation_world_to_camera_m: numericJson(form.get("translation"), false) };
      const response = await api<SiteCornerSuggestions>(`/projects/${projectId}/site-registrations/suggest-pixels/`, { method: "POST", body: JSON.stringify({ observation_id: observation.id, model_version_id: model.id, calibration, points: readReferences(form) }), signal: abort.signal });
      if (request.current.generation === generation) setSuggestions(response);
    } catch (err) { if (request.current.generation === generation) setError(err instanceof Error ? err.message : "Unable to suggest image corners for these references."); }
    finally { if (request.current.generation === generation) setSuggesting(false); }
  }
  function copyReferenceLabels() {
    const selected = eligibleReferences.find(item => item.id === referenceId); if (!selected) return;
    invalidatePreview("points"); setConfirmed(false);
    const ids = selected.result.points.map((_, index) => nextRow + index);
    setLoadedReferences(Object.fromEntries(selected.result.points.map((point, index) => [ids[index], point])));
    setRows(ids); setNextRow(nextRow + ids.length);
    setCameraNotice("Reference labels and IFC vertices copied. Target observed pixels remain blank. Supply or review the target camera and renew coordinate confirmation before matching.");
  }
  async function matchPixels() {
    invalidatePreview(); setError(""); const generation = ++request.current.generation; const abort = new AbortController(); request.current.controller = abort; setMatching(true);
    try {
      if (!eligibleReferences.some(item => item.id === referenceId)) throw new Error("Choose a human-verified registration from a different photo of this IFC version.");
      const form = new FormData(formRef.current!);
      const calibration = { ...readIntrinsics(form), rotation_world_to_camera: numericJson(form.get("rotation"), true), translation_world_to_camera_m: numericJson(form.get("translation"), false) };
      const response = await api<SiteMatchPreview>(`/projects/${projectId}/site-registrations/match-pixels/`, { method: "POST", body: JSON.stringify({ reference_registration_id: referenceId, observation_id: observation.id, model_version_id: model.id, calibration, points: readReferences(form) }), signal: abort.signal });
      if (request.current.generation === generation) setMatches(response);
    } catch (err) { if (request.current.generation === generation) setError(err instanceof Error ? err.message : "Unable to match reference photo patches."); }
    finally { if (request.current.generation === generation) setMatching(false); }
  }
  function choosePixel(label: string, pixel: number[], matchNote?: string) {
    const form = formRef.current; if (!form) return;
    const id = rows.find(id => (form.elements.namedItem(`label-${id}`) as HTMLInputElement | null)?.value.trim() === label); if (id === undefined) return;
    invalidatePreview(); setPoseApplied(false); setConfirmed(false);
    const source = copiedIntrinsicsSource.current ?? reviewedIntrinsicsSource.current ?? provenance; copiedIntrinsicsSource.current = null; reviewedIntrinsicsSource.current = source;
    const reviewedSource = `${source} ${matchNote ?? "Camera retained for review after an image-corner candidate was manually selected; no pose was fitted to the updated pixels."}`;
    setProvenance(reviewedSource);
    setCameraNotice(`Candidate pixel copied only to the chosen point. The camera was retained for manual review; no pose was fitted to the updated pixels. Review the correspondence and camera source, then renew coordinate confirmation or estimate again.${reviewedSource.length > 2000 ? " The calibration source and review note exceed 2000 characters; edit the source explicitly before saving or requesting more image analysis. No source text was removed." : ""}`);
    for (const [axis, value] of [pixel[0], pixel[1]].entries()) { const input = form.elements.namedItem(`${axis === 0 ? "u" : "v"}-${id}`) as HTMLInputElement | null; if (input) input.value = String(value); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      if (form.get("confirmation") !== "on") throw new Error("Confirm that the supplied calibration and observed pixels refer to this sanitized preview.");
      const name = String(form.get("name") ?? "").trim(); const provenance = String(form.get("provenance") ?? "").trim();
      if (!name || !provenance) throw new Error("Enter a registration name and the source of the supplied calibration.");
      const calibration = { ...readIntrinsics(form), rotation_world_to_camera: numericJson(form.get("rotation"), true), translation_world_to_camera_m: numericJson(form.get("translation"), false), provenance };
      const points = readCorrespondences(form);
      const saved = await api<{ id: string }>(`/projects/${projectId}/site-registrations/`, { method: "POST", body: JSON.stringify({ observation_id: observation.id, model_version_id: model.id, name, calibration, points }) });
      router.push(`/projects/${projectId}/site-registrations?registration=${saved.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to calculate and save the supplied calibration registration."); } finally { setBusy(false); }
  }
  return <form ref={formRef} className="panel site-registration-form" aria-label="Create supplied calibration registration" onSubmit={submit} onChange={event => { const target = event.target; invalidatePreview(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement ? target.name : undefined); }}>
    <h2>Supply calibration and corresponding points</h2><p>Photo observation {observation.ordinal} · IFC {model.ordinal}. Supply a camera or explicitly estimate its pose from known intrinsics and manually labelled IFC points. Optionally inspect image-corner candidates near supplied-camera projections and choose each pixel yourself. Review before using or saving. Reference-photo patch matching can propose pixels for human review; semantic IFC/image identity recognition remains unsupported.</p>
    <p>Coordinates refer to the sanitized, orientation-applied preview: {observation.photo.width} × {observation.photo.height} pixels. Pixel origin is the top-left; u increases right and v increases down. IFC world coordinates are metres with Z up; camera coordinates are X right, Y down, Z forward.</p>
    <fieldset disabled={busy}><legend>Supplied rectified pinhole calibration</legend>
      <label>Registration name<input name="name" required maxLength={200} /></label>
      <div className="field-grid">{[["fx_px", "Horizontal focal length fx (px)"], ["fy_px", "Vertical focal length fy (px)"], ["cx_px", "Principal point u (px)"], ["cy_px", "Principal point v (px)"]].map(([name, label]) => <label key={name}>{label}<input name={name} required type="text" inputMode="decimal" /></label>)}</div>
      <label>World-to-camera rotation matrix (JSON)<textarea name="rotation" required rows={4} placeholder="Paste the supplied 3 × 3 rotation matrix as JSON numbers" value={rotation} onChange={event => setRotation(event.target.value)} /></label>
      <label>World-to-camera translation in metres (JSON)<textarea name="translation" required rows={2} placeholder="Paste the supplied 3-value translation as JSON numbers" value={translation} onChange={event => setTranslation(event.target.value)} /></label>
      <label>Calibration source and limitations<textarea name="provenance" required maxLength={2000} rows={3} value={provenance} onChange={event => setProvenance(event.target.value)} /></label>
      <p>Intrinsics must be supplied for an already rectified image. Lens distortion correction and automatic intrinsic calibration are unsupported. Estimated poses use deterministic geometry, require non-coplanar correspondences and do not establish real-world accuracy.</p>
      <h3>Labelled reference correspondences</h3><p>Enter 4–24 unique saved element/vertex pairs from the catalogue and their reviewed observed preview pixels. Reference labels can be copied explicitly from a reviewed registration; observed pixels require manual entry or an explicitly selected proposal.</p>
      {rows.map((id, index) => <fieldset key={id} className="registration-point"><legend>Reference point {index + 1}</legend><label>Point {index + 1} label<input name={`label-${id}`} defaultValue={loadedReferences[id]?.label ?? ""} required maxLength={100} /></label><label>Point {index + 1} IFC element<select name={`element-${id}`} required defaultValue={loadedReferences[id]?.element_id ?? ""}><option value="">Choose the saved element</option>{model.snapshot.elements.map(element => <option key={element.id} value={element.id}>{element.name} · {element.id}</option>)}</select></label><div className="field-grid"><label>Point {index + 1} vertex index<input name={`vertex-${id}`} defaultValue={loadedReferences[id]?.vertex_index ?? ""} type="text" inputMode="numeric" required /></label><label>Point {index + 1} observed u (px)<input name={`u-${id}`} type="text" inputMode="decimal" required /></label><label>Point {index + 1} observed v (px)<input name={`v-${id}`} type="text" inputMode="decimal" required /></label></div><button type="button" className="secondary" disabled={rows.length <= 4} onClick={() => { invalidatePreview("points"); setRows(current => current.filter(row => row !== id)); }}>Remove reference point {index + 1}</button></fieldset>)}
      <button type="button" className="secondary" disabled={rows.length >= 24} onClick={() => { invalidatePreview("points"); setRows(current => [...current, nextRow]); setNextRow(current => current + 1); }}>Add reference point</button>
      <label className="scope-confirm"><input name="confirmation" type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm that the supplied calibration inputs and manually observed points use this sanitized preview coordinate system, and I will review any estimated pose before saving.</label>
      <h3>Match from a reviewed reference photo</h3>
      <label>Verified reference registration<select name="reference_registration_id" value={referenceId} onChange={event => setReferenceId(event.target.value)}><option value="">Choose a reviewed reference photo</option>{eligibleReferences.map(item => <option key={item.id} value={item.id}>Registration {item.ordinal} · {item.name}</option>)}</select></label>
      <button type="button" className="secondary" disabled={!referenceId || estimating || suggesting || matching} onClick={copyReferenceLabels}>Copy reference labels</button>
      <p>Select a human-verified registration for a different photo of this same IFC version. Use registration history pagination to find older sources. Copying labels replaces the form's reference rows and clears their observed pixels. Supply a close target camera; matching compares 15 px grayscale patches within 12 px of its projections. Large view changes and occlusions are unsupported; similarity scores are not confidence.</p>
      <button type="button" className="secondary" disabled={!referenceId || estimating || suggesting || matching} onClick={matchPixels}>{matching ? "Matching reference patches…" : "Preview reference photo matches"}</button>
      {matches && matchingReferenceCurrent && <SitePhotoMatchPreview projectId={projectId} observationId={observation.id} matches={matches} onChoose={choosePixel} />}
      {matches && !matchingReferenceCurrent && <p role="status">The reference review has changed. Refresh the registration sources before using a proposal.</p>}
      <button type="button" className="secondary" disabled={suggesting || estimating || matching} onClick={suggestPixels}>{suggesting ? "Finding image corners…" : "Suggest image pixels"}</button>
      <p>Optional local corner detection requires a complete supplied camera, confirmed preview coordinates and labelled IFC vertex references. Observed pixels can remain blank. Candidates within 12 px of each projection are unselected suggestions; the nearest feature is not a confirmed match.</p>
      {suggestions && <SiteCornerSuggestionPreview projectId={projectId} observationId={observation.id} suggestions={suggestions} onChoose={choosePixel} />}
      <button type="button" className="secondary" disabled={estimating || suggesting || matching || rows.length < 6} onClick={estimatePose}>{estimating ? "Estimating camera pose…" : "Preview estimated camera pose"}</button>
      <p>Optional pose estimation needs 6–24 non-coplanar reference points and the supplied intrinsics. It does not use the rotation or translation fields and saves nothing.</p>
      {preview && <section aria-label="Unsaved camera pose preview"><h3>Estimated camera preview · human review required</h3><p>Not saved. {preview.fit_point_count} manually supplied points fitted this camera. Residuals are fitting diagnostics, not independent accuracy measurements.</p>
        <SiteRegistrationOverlay preview registration={{ project_id: projectId, observation_id: observation.id, result: preview.result, provenance: preview.provenance }} />
        <p>Fitting RMSE: {preview.result.rmse_px === null ? "Unavailable" : `${preview.result.rmse_px} px`}. Maximum residual: {preview.result.max_residual_px === null ? "Unavailable" : `${preview.result.max_residual_px} px`}. Unsupported points: {preview.result.unsupported_count}.</p>
        <div className="boq-table" role="region" aria-label="Estimated camera point residuals" tabIndex={0}><table><caption>Unsaved fitting-point projections</caption><thead><tr><th>Point</th><th>Observed u, v (px)</th><th>Projected u, v (px)</th><th>Residual (px)</th><th>Status</th></tr></thead><tbody>{preview.result.points.map((point, index) => <tr key={point.label}><td>{index + 1} · {point.label}</td><td>{point.observed_pixel.join(", ")}</td><td>{point.projected_pixel?.join(", ") ?? "Unavailable"}</td><td>{point.residual_px ?? "Unavailable"}</td><td>{point.status.replaceAll("_", " ")}</td></tr>)}</tbody></table></div>
        <details><summary>Estimated calibration, diagnostics and source hashes</summary><p>Engine: {preview.engine_version}. Review status: {preview.review_status.replaceAll("_", " ")}.</p><p>{preview.calibration.provenance}</p><p>World-to-camera rotation:</p><pre>{JSON.stringify(preview.calibration.rotation_world_to_camera)}</pre><p>World-to-camera translation (m):</p><pre>{JSON.stringify(preview.calibration.translation_world_to_camera_m)}</pre><pre>{JSON.stringify(preview.diagnostics, null, 2)}</pre><pre>{JSON.stringify(preview.provenance, null, 2)}</pre></details>
        <ul>{preview.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul><button type="button" className="secondary" onClick={useEstimatedCamera}>Use estimated camera</button>
      </section>}
      {poseApplied && <p role="status">Estimated camera copied into the form. Review the camera and renew coordinate confirmation, then explicitly save the registration.</p>}{cameraNotice && <p role="status">{cameraNotice}</p>}
    </fieldset><FormError id="registration-create-error" message={error} /><button disabled={busy || estimating || suggesting || matching}>{busy ? "Projecting and saving registration…" : "Project and save registration"}</button>
  </form>;
}
