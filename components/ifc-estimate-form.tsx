"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { additionKinds, type Disposition, type Estimate, type EstimateInput, type RateLibrary } from "@/lib/estimating-types";
import { ifcQuantityLabels, type IfcModel } from "@/lib/ifc-types";

export function IfcEstimateForm({ projectId, model, library }: { projectId: string; model: IfcModel; library: RateLibrary }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [choices, setChoices] = useState<Record<string, string>>({});
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget);
    const payload: EstimateInput = { name: String(form.get("name")), model_version_id: model.id, rate_library_id: library.id,
      mappings: model.snapshot.quantities.map(q => ({ quantity_id: q.id, disposition: String(form.get(`disposition-${q.id}`)) as Disposition, rate_item_id: form.get(`rate-${q.id}`) ? String(form.get(`rate-${q.id}`)) : null, reason: String(form.get(`reason-${q.id}`)) })),
      additions: { allowance: String(form.get("allowance")), overhead: String(form.get("overhead")), contingency: String(form.get("contingency")), tax: String(form.get("tax")), markup: String(form.get("markup")) },
    };
    try { const estimate = await api<Estimate>(`/projects/${projectId}/estimates/`, { method: "POST", body: JSON.stringify(payload) }); router.push(`/projects/${projectId}/ifc?model=${model.id}&library=${library.id}&estimate=${estimate.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel estimate-form" aria-label="Create IFC estimate" onSubmit={submit}><h2>Map imported quantities and save an estimate</h2><p>Choose a disposition and scope reason for every imported quantity. Gross and net quantities may overlap; do not price both without an explicit non-overlapping scope. Matching units do not establish a construction assembly.</p>
    {library.is_demo_data && <p className="error">Synthetic demonstration rates · not market prices or suitable for contracts.</p>}
    <label>IFC estimate name<input name="name" required maxLength={200} /></label>
    {model.snapshot.quantities.map(q => { const element = model.snapshot.elements.find(e => e.id === q.element_id); const label = `${element?.express_id ?? q.element_key} ${q.kind}`;
      return <fieldset key={q.id}><legend>{element?.element_type} · {element?.name} · #{element?.express_id} · {ifcQuantityLabels[q.kind] || q.kind}</legend><p>{q.value === null ? "Unavailable" : `${q.value} ${q.unit}`} · {q.method}</p>{q.warnings.map(w => <p key={w}><small>{w}</small></p>)}
        <div className="field-grid"><label>{label} disposition<select name={`disposition-${q.id}`} data-testid={`ifc-disposition-${q.id}`} required value={choices[q.id] || ""} onChange={e => setChoices({ ...choices, [q.id]: e.target.value })}><option value="">Choose disposition</option><option value="rate">Map a rate</option><option value="unpriced">Leave unpriced</option><option value="exclude">Explicitly exclude</option></select></label>
          {choices[q.id] === "rate" && <label>{label} cost code<select name={`rate-${q.id}`} required defaultValue=""><option value="">Choose matching rate</option>{library.items.filter(r => r.unit === q.unit).map(r => <option key={r.id} value={r.id}>{r.cost_code} · {r.description} · {r.unit_rate} {library.currency}/{r.unit}</option>)}</select>{!library.items.some(r => r.unit === q.unit) && <small>No compatible rate; import one or leave this quantity unpriced.</small>}</label>}
        </div><label>{label} scope reason<input name={`reason-${q.id}`} data-testid={`ifc-reason-${q.id}`} required maxLength={500} /></label>
      </fieldset>;
    })}
    <fieldset><legend>Separate additions (%)</legend><p>Each uses the priced direct subtotal independently; additions do not compound. Zero explicitly excludes an addition.</p><div className="field-grid">{additionKinds.map(kind => <label key={kind}>{kind} %<input name={kind} type="number" min="0" max="1000" step="0.0001" defaultValue="0" required /></label>)}</div></fieldset>
    <label className="scope-confirm"><input type="checkbox" required />I reviewed imported quantity coverage, overlapping gross/net scope and all five addition percentages.</label>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Calculating…" : "Save IFC estimate version"}</button>
  </form>;
}
