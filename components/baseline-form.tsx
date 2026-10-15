"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { VersionSummary } from "@/lib/concept-types";
import type { EstimateSummary } from "@/lib/estimating-types";
import type { ScheduleSummary } from "@/lib/scheduling-types";
import type { Baseline, BaselineInput } from "@/lib/scenario-types";

export function BaselineForm({ projectId, models, estimates, schedules }: { projectId: string; models: VersionSummary[]; estimates: EstimateSummary[]; schedules: ScheduleSummary[] }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget);
    const payload: BaselineInput = { name: String(form.get("name")), model_version_id: String(form.get("model")), estimate_id: String(form.get("estimate")), schedule_run_id: String(form.get("schedule")) };
    try { const baseline = await api<Baseline>(`/projects/${projectId}/baselines/`, { method: "POST", body: JSON.stringify(payload) }); router.push(`/projects/${projectId}/scenarios?baseline=${baseline.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel" aria-label="Freeze baseline" onSubmit={submit}>
    <h2>Freeze a baseline</h2><p>Choose the saved design, estimate and schedule to preserve for comparison. The estimate must use this design; a quantity-based schedule must use it too. A fixed-duration schedule can have no quantity model. Review coverage on the source pages before freezing.</p>
    <label>Baseline name<input name="name" required maxLength={200} /></label>
    <div className="field-grid"><label>Baseline design version<select name="model" required defaultValue=""><option value="">Choose saved design</option>{models.map(m => <option key={m.id} value={m.id}>Design {m.ordinal} · {m.name}</option>)}</select></label>
      <label>Baseline estimate version<select name="estimate" required defaultValue=""><option value="">Choose saved estimate</option>{estimates.map(e => <option key={e.id} value={e.id}>Estimate {e.ordinal} · {e.name}</option>)}</select></label>
      <label>Baseline schedule run<select name="schedule" required defaultValue=""><option value="">Choose saved schedule</option>{schedules.map(s => <option key={s.id} value={s.id}>Run {s.ordinal} · {s.name}</option>)}</select></label>
    </div>
    <label className="scope-confirm"><input type="checkbox" required />I reviewed these saved versions and their coverage.</label>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy || !models.length || !estimates.length || !schedules.length}>{busy ? "Freezing…" : "Freeze baseline"}</button>
  </form>;
}
