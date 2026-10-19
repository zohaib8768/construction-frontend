"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import type { ResearchReport } from "@/lib/prediction-types";
import example from "@/fixtures/predictions/synthetic-baseline.json";
import { FormError } from "@/components/form-error";

export function PredictiveResearch({projectId, currency, hoursPerDay}: {projectId: string; currency: string; hoursPerDay: number}) {
  const [dataset, setDataset] = useState(""); const [forecast, setForecast] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [result, setResult] = useState<ResearchReport | null>(null);
  const pending = useRef({generation: 0, controller: null as AbortController | null});
  useEffect(() => { const current = pending.current; setResult(null); setError(""); setBusy(false); setDataset(""); return () => { current.generation++; current.controller?.abort(); }; }, [projectId, currency, hoursPerDay]);
  function invalidate() { pending.current.generation++; pending.current.controller?.abort(); setResult(null); setError(""); setBusy(false); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); invalidate(); const generation = pending.current.generation;
    const controller = new AbortController(); pending.current.controller = controller; setBusy(true);
    try {
      const fields = new FormData(event.currentTarget);
      if (fields.get("research-permission") !== "on" || fields.get("research-baseline") !== "on") throw new Error("Confirm data permission and pre-work baseline features before evaluation.");
      if (new TextEncoder().encode(dataset).length > 262144) throw new Error("Keep the dataset JSON within 256 KiB and 300 records.");
      const parsed: unknown = JSON.parse(dataset);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Provide a dataset JSON object.");
      const data = {...parsed, permission_to_use: true, confirm_baseline_features_only: true};
      let point: null | {planned_cost: string; planned_working_days: number; as_of: string} = null;
      if (forecast) {
        const days = String(fields.get("research-days") ?? "").trim();
        if (!days || !Number.isFinite(Number(days)) || Number(days) <= 0) throw new Error("Enter a positive number of planned working days.");
        point = {planned_cost: String(fields.get("research-cost") ?? "").trim(), planned_working_days: Number(days), as_of: String(fields.get("research-asof") ?? "").trim()};
      }
      const response = await api<ResearchReport>(`/projects/${projectId}/predictive-research/evaluate/`, {method: "POST", body: JSON.stringify({dataset: data, forecast: point}), signal: controller.signal});
      if (pending.current.generation === generation) setResult(response);
    } catch (err) { if (pending.current.generation === generation) setError(err instanceof Error ? err.message : "Unable to evaluate research data."); }
    finally { if (pending.current.generation === generation) setBusy(false); }
  }
  function download() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2) + "\n"], {type: "application/json"}));
    const link = document.createElement("a"); link.href = url; link.download = `prediction-research-${result.content_hash.slice(0, 12)}.json`; link.click(); URL.revokeObjectURL(url);
  }
  return <section className="panel predictive-research" aria-label="Predictive research workbench">
    <h2>Evaluate historical cost and schedule data</h2>
    <p>Local research only. Planned cost and working days must come from a pre-work baseline. Final cost and working-day labels are supplied by you. Use pseudonymous project groups, consistent {currency} values and {hoursPerDay}-hour working days. Nothing is sent to an AI provider or written to estimates and schedules.</p>
    <p>Supply 20–300 records: at least ten training records from two projects, five calibration records and five test records. Project groups must stay in one partition, and each partition's completion labels must precede the next partition's baselines. Independent historical evaluation and professional review remain necessary.</p>
    <button type="button" className="secondary" onClick={() => { invalidate(); setDataset(JSON.stringify(example, null, 2)); }}>Load explicitly synthetic example</button>
    <form aria-label="Evaluate predictive research" onSubmit={submit} onChange={event => { if (!(event.target instanceof HTMLInputElement && event.target.type === "file")) invalidate(); }}>
      <label htmlFor="research-dataset">Historical dataset JSON</label><textarea id="research-dataset" name="research-dataset" rows={12} required value={dataset} onChange={event => setDataset(event.target.value)} />
      <label>Import historical dataset JSON<input type="file" accept=".json,application/json" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; invalidate(); const generation = pending.current.generation; if (file.size > 262144) { setError("Dataset JSON exceeds 256 KiB."); return; } try { const text = await file.text(); if (pending.current.generation === generation) setDataset(text); } catch { if (pending.current.generation === generation) setError("Unable to read dataset JSON."); } }} /></label>
      <label className="scope-confirm"><input type="checkbox" name="research-permission" required />I have permission to use these records for this research.</label>
      <label className="scope-confirm"><input type="checkbox" name="research-baseline" required />I confirm every feature existed at the pre-work baseline and project groups are correctly separated.</label>
      <label className="scope-confirm"><input type="checkbox" checked={forecast} onChange={event => setForecast(event.target.checked)} />Include a research forecast after evaluation</label>
      {forecast && <div className="field-grid"><label>Forecast planned cost ({currency})<input name="research-cost" required inputMode="decimal" /></label><label>Forecast planned working days<input name="research-days" required inputMode="decimal" /></label><label>Forecast as-of timestamp with timezone<input name="research-asof" required placeholder="2026-10-19T00:00:00Z" /></label></div>}
      <FormError id="research-error" message={error} /><button type="submit" disabled={busy}>{busy ? "Evaluating local research…" : "Evaluate local research"}</button>
    </form>
    {result && <section aria-label="Predictive research results"><h3>{result.dataset_kind === "synthetic" ? "Synthetic arithmetic only" : "Historical research evaluation"} · Not authoritative · Not saved</h3>
      <p>Status: {result.status}. {result.reason}</p><p>Train / calibration / test records: {Object.values(result.partition_counts).join(" / ")}. Project counts: {Object.values(result.project_counts).join(" / ")}.</p>
      <div className="boq-table" role="region" tabIndex={0} aria-label="Held-out research metrics"><table><thead><tr><th>Target</th><th>Held-out MAE</th><th>Planned baseline MAE</th><th>Relative MAE</th><th>Improves baseline</th></tr></thead><tbody>{result.metrics.map(metric => <tr key={metric.target}><td>{metric.target.replaceAll("_", " ")}</td><td>{metric.test_mae.toPrecision(5)} {metric.unit}</td><td>{metric.baseline_mae.toPrecision(5)} {metric.unit}</td><td>{(metric.test_mean_absolute_relative_error * 100).toPrecision(5)}%</td><td>{metric.beats_baseline ? "Yes, on this holdout only" : "No"}</td></tr>)}</tbody></table></div>
      {result.forecast && <div className="notice"><h3>Research forecast · Requires professional review</h3><p>{result.forecast.final_cost} {result.currency}; {result.forecast.final_working_days.toFixed(3)} working days.</p><p>Observed calibration residual envelope: {result.forecast.cost_calibration_envelope.join("–")} {result.currency}; {result.forecast.days_calibration_envelope.map(value => value.toFixed(3)).join("–")} working days. This is not a confidence interval or a contingency allowance.</p></div>}
      <ul>{result.limitations.map(item => <li key={item}>{item}</li>)}</ul><button type="button" className="secondary" onClick={download}>Download research report</button>
      <details><summary>Dataset hash, fitted coefficients and evaluation provenance</summary><pre>{JSON.stringify(result, null, 2)}</pre></details>
    </section>}
  </section>;
}
