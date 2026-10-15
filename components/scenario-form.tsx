"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Baseline, DimensionChange, Scenario, ScenarioChange, ScenarioInput } from "@/lib/scenario-types";

const dimensionFields = [
  { key: "footprint_width", label: "footprint width" }, { key: "footprint_depth", label: "footprint depth" },
  { key: "storeys", label: "storeys" }, { key: "floor_to_floor_height", label: "floor-to-floor height" },
  { key: "slab_thickness", label: "slab thickness" },
] as const;

export function ScenarioForm({ projectId, baseline }: { projectId: string; baseline: Baseline }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const toggle = (key: string, checked: boolean) => setEnabled(current => ({ ...current, [key]: checked }));
  const dimensions = baseline.concept.snapshot.parameters;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget); const changes: ScenarioChange[] = [];
    if (enabled.dimensions) {
      const change: DimensionChange = { operation: "concept_dimension_update", unit: String(form.get("unit")) as "m" | "ft", reason: String(form.get("dimension-reason")) };
      for (const field of dimensionFields) if (enabled[field.key]) {
        if (field.key === "storeys") change.storeys = Number(form.get(field.key));
        else change[field.key] = String(form.get(field.key));
      }
      if (!dimensionFields.some(field => enabled[field.key])) { setError("Choose at least one dimension to change."); setBusy(false); return; }
      changes.push(change);
    }
    for (const rate of baseline.library.items) if (enabled[`rate-${rate.id}`]) changes.push({ operation: "rate_override", rate_item_id: rate.id, unit_rate: String(form.get(`value-rate-${rate.id}`)), reason: String(form.get(`reason-rate-${rate.id}`)) });
    for (const activity of baseline.graph.activities) if (enabled[`duration-${activity.id}`]) changes.push({ operation: "activity_duration_override", activity_id: activity.id, duration_workdays: Number(form.get(`value-duration-${activity.id}`)), reason: String(form.get(`reason-duration-${activity.id}`)) });
    if (changes.length > 20) { setError("Choose at most 20 changes for one scenario."); setBusy(false); return; }
    const payload: ScenarioInput = { name: String(form.get("name")), baseline_id: baseline.id, changes };
    try { const scenario = await api<Scenario>(`/projects/${projectId}/scenarios/`, { method: "POST", body: JSON.stringify(payload) }); router.push(`/projects/${projectId}/scenarios?scenario=${scenario.id}&baseline=${baseline.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel scenario-form" aria-label="Simulate scenario" onSubmit={submit}>
    <h2>Simulate a new scenario</h2><p>Baseline {baseline.ordinal} · {baseline.name}. Only checked changes are submitted. Unchanged inputs retain the frozen baseline values; an empty change set records a zero-change comparison.</p>
    <label>Scenario name<input name="name" required maxLength={200} /></label>
    <fieldset><legend>Concept dimensions</legend><p>Baseline SI dimensions: {dimensions.footprint_width_m} × {dimensions.footprint_depth_m} m; {dimensions.storeys} storeys; floor height {dimensions.floor_height_m} m; slab {dimensions.slab_thickness_m ?? "Unavailable"}{dimensions.slab_thickness_m !== null && " m"}.</p>
      <label className="scope-confirm"><input type="checkbox" checked={!!enabled.dimensions} onChange={e => toggle("dimensions", e.target.checked)} />Change concept dimensions</label>
      {enabled.dimensions && <><label>Dimension units<select name="unit" defaultValue={baseline.concept.snapshot.original_input.building.unit}><option value={baseline.concept.snapshot.original_input.building.unit}>{baseline.concept.snapshot.original_input.building.unit === "m" ? "Metres (m)" : "Feet (ft)"}</option></select></label><p><small>Entered changes use the baseline's original building units. Storeys are a count. Save a new source concept and baseline to change units. The original plot remains unchanged.</small></p>
        <div className="field-grid">{dimensionFields.filter(f => f.key !== "slab_thickness" || dimensions.slab_thickness_m !== null).map(f => <div key={f.key}>
          <label className="scope-confirm"><input type="checkbox" checked={!!enabled[f.key]} onChange={e => toggle(f.key, e.target.checked)} />Change {f.label}</label>
          {enabled[f.key] && <label>Proposed {f.label}<input name={f.key} required {...(f.key === "storeys" ? { type: "number", min: 1, max: 8, step: 1 } : { inputMode: "decimal", pattern: "[0-9]{1,5}(\\.[0-9]{1,4})?" })} /></label>}
        </div>)}</div>
        {dimensions.slab_thickness_m === null && <p>Adding slab thickness is unsupported when the baseline has no slab thickness.</p>}
        <label>Dimension change reason<input name="dimension-reason" required maxLength={500} /></label>
      </>}
    </fieldset>
    <fieldset><legend>Unit price overrides</legend><p>Overrides retain the pinned currency, units and scope mappings. A catalog rate can affect more than one mapped line. No currency conversion or quantity conversion.</p>
      {baseline.library.items.map(rate => <div key={rate.id} className="scenario-change"><label className="scope-confirm"><input type="checkbox" checked={!!enabled[`rate-${rate.id}`]} onChange={e => toggle(`rate-${rate.id}`, e.target.checked)} />Override {rate.cost_code} rate</label><p>{rate.description} · {rate.unit_rate} {baseline.library.currency}/{rate.unit}{rate.is_demo_data && " · Synthetic demonstration rate"}</p>
        {enabled[`rate-${rate.id}`] && <div className="field-grid"><label>{rate.cost_code} proposed unit rate ({baseline.library.currency}/{rate.unit})<input name={`value-rate-${rate.id}`} required inputMode="decimal" pattern="[0-9]{1,18}(\.[0-9]{1,6})?" /></label><label>{rate.cost_code} rate reason<input name={`reason-rate-${rate.id}`} required maxLength={500} /></label></div>}
      </div>)}
    </fieldset>
    <fieldset><legend>Activity duration overrides</legend><p>Enter explicit working days, including zero for a milestone. Overrides replace the selected activity duration for this scenario only; dependencies and calendar remain pinned. A productivity-derived override requires scope review.</p>
      {baseline.graph.activities.map(activity => <div key={activity.id} className="scenario-change"><label className="scope-confirm"><input type="checkbox" checked={!!enabled[`duration-${activity.id}`]} onChange={e => toggle(`duration-${activity.id}`, e.target.checked)} />Override {activity.key} duration</label><p>{activity.name} · baseline {baseline.schedule.lines.find(line => line.activity_id === activity.id)?.duration_workdays ?? "Unavailable"} working days</p>
        {enabled[`duration-${activity.id}`] && <div className="field-grid"><label>{activity.key} proposed duration (working days)<input name={`value-duration-${activity.id}`} required type="number" min="0" max="10000" step="1" /></label><label>{activity.key} duration reason<input name={`reason-duration-${activity.id}`} required maxLength={500} /></label></div>}
      </div>)}
    </fieldset>
    <p className="notice">Material substitutions, structural changes and IFC geometry edits are unsupported. Conceptual comparison only; human review required.</p>
    <label className="scope-confirm"><input type="checkbox" required />I reviewed the proposed changes and understand that the baseline stays unchanged.</label>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Simulating…" : "Simulate and save scenario"}</button>
  </form>;
}
