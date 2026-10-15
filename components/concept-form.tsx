"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { ConceptFormDraft, ConceptInput, ConceptVersion, DesignPreview } from "@/lib/concept-types";

export function ConceptForm({ projectId, version, unit, onPreview, onEdit, draft }: {
  projectId: string; version: ConceptVersion | null; unit: "m" | "ft";
  onPreview: (preview: DesignPreview) => void; onEdit: () => void; draft?: ConceptFormDraft;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const initial = draft ?? version?.snapshot.original_input;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      if (draft && form.get("reviewed") !== "on") throw new Error("Review the source quotes, dimensions and units before previewing or saving the concept.");
      const text = (key: string) => String(form.get(key) || "").trim();
      const payload: ConceptInput = {
        name: text("name"), plot: { width: text("plot_width"), depth: text("plot_depth"), unit: text("plot_unit") as "m" | "ft" },
        building: { footprint_width: text("width"), footprint_depth: text("depth"), storeys: Number(text("storeys")), floor_to_floor_height: text("height"), slab_thickness: text("thickness") || null, unit: text("building_unit") as "m" | "ft", template: draft ? text("template") as "rectangular" : "rectangular" },
        parent_version_id: version?.id || null,
      };
      const save = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "save";
      if (save) {
        const result = await api<ConceptVersion>(`/projects/${projectId}/concept-models/`, { method: "POST", body: JSON.stringify(payload) });
        router.push(`/projects/${projectId}/concept?version=${result.id}`); router.refresh();
      } else {
        onPreview(await api<DesignPreview>(`/projects/${projectId}/concept-models/preview/`, { method: "POST", body: JSON.stringify(payload) }));
      }
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="panel concept-form" onSubmit={submit} onChange={onEdit}>
    <h2>{draft ? "Review extracted concept inputs" : version ? `Revise version ${version.ordinal}` : "New rectangular concept"}</h2>
    <p>Each save creates an immutable version. Dimensions are required; slab thickness is optional.</p>
    <label>Concept name<input name="name" required maxLength={200} defaultValue={initial?.name} /></label>
    <fieldset><legend>Plot</legend>
      <label>Plot units<select name="plot_unit" required defaultValue={initial?.plot?.unit || (draft ? "" : unit)}>{draft && <option value="">Choose plot units</option>}<option value="m">Metres (m)</option><option value="ft">Feet (ft)</option></select></label>
      <div className="field-grid"><label>Plot width<input name="plot_width" type="number" min="0.0001" max="10000" step="0.0001" required defaultValue={initial?.plot?.width} /></label><label>Plot depth<input name="plot_depth" type="number" min="0.0001" max="10000" step="0.0001" required defaultValue={initial?.plot?.depth} /></label></div>
    </fieldset>
    <fieldset><legend>Building</legend>
      {draft && <label>Building template<select name="template" required defaultValue={initial?.building?.template ?? ""}><option value="">Choose a supported template</option><option value="rectangular">Rectangular conceptual massing</option></select></label>}
      <label>Building units<select name="building_unit" required defaultValue={initial?.building?.unit || (draft ? "" : unit)}>{draft && <option value="">Choose building units</option>}<option value="m">Metres (m)</option><option value="ft">Feet (ft)</option></select></label>
      <small>Changing units reinterprets the entered numbers. Results are normalized to SI.</small>
      <div className="field-grid"><label>Footprint width<input name="width" type="number" min="0.0001" max="10000" step="0.0001" required defaultValue={initial?.building?.footprint_width} /></label><label>Footprint depth<input name="depth" type="number" min="0.0001" max="10000" step="0.0001" required defaultValue={initial?.building?.footprint_depth} /></label></div>
      <div className="field-grid"><label>Storeys<input name="storeys" type="number" min="1" max="8" step="1" required defaultValue={initial?.building?.storeys ?? (draft ? "" : 1)} /></label><label>Floor-to-floor height<input name="height" type="number" min="0.0001" max="10000" step="0.0001" required defaultValue={initial?.building?.floor_to_floor_height} /></label></div>
      <label>Slab thickness (optional)<input name="thickness" type="number" min="0.0001" max="10000" step="0.0001" defaultValue={initial?.building?.slab_thickness || ""} /></label>
    </fieldset>
    {draft && <label className="scope-confirm"><input name="reviewed" type="checkbox" required checked={reviewed} onChange={event => setReviewed(event.target.checked)} />I reviewed the source quotes, dimensions and units. This is a conceptual model only.</label>}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="concept-actions"><button type="submit" value="preview" className="secondary" disabled={busy || (draft !== undefined && !reviewed)}>Preview concept</button><button type="submit" value="save" disabled={busy || (draft !== undefined && !reviewed)}>{busy ? "Calculating…" : "Save new version"}</button></div>
  </form>;
}
