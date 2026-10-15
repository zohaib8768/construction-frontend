"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { ConceptVersion } from "@/lib/concept-types";
import { additionKinds, quantityLabels, type Disposition, type Estimate, type EstimateInput, type RateLibrary } from "@/lib/estimating-types";

export function EstimateForm({ projectId, concept, library }: { projectId: string; concept: ConceptVersion; library: RateLibrary }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const data = new FormData(event.currentTarget);
    const payload: EstimateInput = {
      name: String(data.get("name")), model_version_id: concept.id, rate_library_id: library.id,
      mappings: concept.snapshot.quantities.map(q => ({ quantity_id: q.id!, disposition: String(data.get(`disposition-${q.id}`)) as Disposition, rate_item_id: data.get(`rate-${q.id}`) ? String(data.get(`rate-${q.id}`)) : null, reason: String(data.get(`reason-${q.id}`)) })),
      additions: { allowance: String(data.get("allowance")), overhead: String(data.get("overhead")), contingency: String(data.get("contingency")), tax: String(data.get("tax")), markup: String(data.get("markup")) },
    };
    try { const result = await api<Estimate>(`/projects/${projectId}/estimates/`, { method: "POST", body: JSON.stringify(payload) }); router.push(`/projects/${projectId}/estimating?estimate=${result.id}&model=${concept.id}&library=${library.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel estimate-form" onSubmit={submit} aria-label="Create estimate">
    <h2>Map quantities and save an estimate</h2><p>Choose one disposition for each quantity. Review overlaps, such as footprint and gross floor area, before pricing. Matching units alone do not establish scope.</p>
    {library.is_demo_data && <p className="error">Synthetic demonstration rates · not market prices or suitable for contracts.</p>}
    <label>Estimate name<input name="name" required maxLength={200} /></label>
    {concept.snapshot.quantities.map(q => <fieldset key={q.id}>
      <legend>{quantityLabels[q.kind] || q.kind} · {q.value === null ? "Unavailable" : `${q.value} ${q.unit}`}</legend>
      {q.warnings.map(w => <p key={w}><small>{w}</small></p>)}
      <div className="field-grid"><label>{quantityLabels[q.kind]} disposition<select name={`disposition-${q.id}`} required value={choices[q.id!] || ""} onChange={e => setChoices({ ...choices, [q.id!]: e.target.value })}><option value="">Choose disposition</option><option value="rate">Map a rate</option><option value="unpriced">Leave unpriced</option><option value="exclude">Explicitly exclude</option></select></label>
      {choices[q.id!] === "rate" && <label>{quantityLabels[q.kind]} cost code<select name={`rate-${q.id}`} required defaultValue=""><option value="">Choose matching rate</option>{library.items.filter(r => r.unit === q.unit).map(r => <option key={r.id} value={r.id}>{r.cost_code} · {r.description} · {r.unit_rate} {library.currency}/{r.unit}</option>)}</select>{!library.items.some(r => r.unit === q.unit) && <small>No compatible rate in this library. Import a matching rate or mark unpriced.</small>}</label>}</div>
      <label>{quantityLabels[q.kind]} scope reason<input name={`reason-${q.id}`} required maxLength={500} placeholder="Explain pricing basis, missing price or exclusion" /></label>
    </fieldset>)}
    <fieldset><legend>Separate additions (%)</legend><p>Each addition uses the priced direct subtotal as its basis. Tax and markup do not compound. Zero explicitly excludes that addition; these are your settings, not recommended rates.</p>
      <div className="field-grid">{additionKinds.map(kind => <label key={kind} className="capitalize">{kind} %<input name={kind} type="number" min="0" max="1000" step="0.0001" defaultValue="0" required /></label>)}</div>
    </fieldset>
    <label className="scope-confirm"><input type="checkbox" required />I reviewed the quantity scope and explicitly confirm these five addition percentages.</label>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Calculating…" : "Save estimate version"}</button>
  </form>;
}
