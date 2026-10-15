"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { ConceptVersion } from "@/lib/concept-types";
import type { CalendarVersion, Graph, DurationMapping, Schedule } from "@/lib/scheduling-types";

export function ScheduleForm({ projectId, graph, calendar, concept }: { projectId: string; graph: Graph; calendar: CalendarVersion; concept: ConceptVersion | null }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [mapped, setMapped] = useState<Record<string, string>>({});
  const quantities = concept?.snapshot.quantities || [];
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget); const duration_mappings: DurationMapping[] = [];
    for (const activity of graph.activities) {
      const quantity = quantities.find(q => q.id === form.get(`quantity-${activity.id}`));
      if (activity.duration_workdays === null && quantity?.id) duration_mappings.push({ activity_id: activity.id, quantity_id: quantity.id, unit: quantity.unit, daily_productivity: String(form.get(`rate-${activity.id}`)), reason: String(form.get(`reason-${activity.id}`)) });
    }
    try { const result = await api<Schedule>(`/projects/${projectId}/schedules/calculate/`, { method: "POST", body: JSON.stringify({ name: form.get("name"), activity_version_id: graph.id, calendar_id: calendar.id, start_date: form.get("start_date"), model_version_id: concept?.id || null, duration_mappings }) }); router.push(`/projects/${projectId}/schedule?run=${result.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel" aria-label="Calculate schedule" onSubmit={submit}>
    <h2>Calculate and save a schedule</h2><p>Graph {graph.ordinal} · {graph.name} / Calendar {calendar.ordinal} · {calendar.name}. Fixed durations come from the CSV. Missing durations require your explicit daily productivity or remain unavailable.</p>
    <div className="field-grid"><label>Schedule name<input name="name" required maxLength={200} /></label><label>Schedule start date<input name="start_date" type="date" required min="1900-01-01" max="2100-12-31" /></label></div>
    {graph.activities.filter(a => a.duration_workdays === null).map(a => <fieldset key={a.id}><legend>{a.key} · {a.name}</legend>
      <label>{a.key} duration source<select name={`quantity-${a.id}`} value={mapped[a.id] || ""} onChange={e => setMapped({ ...mapped, [a.id]: e.target.value })}><option value="">Leave duration unavailable</option>{quantities.filter(q => q.id).map(q => <option key={q.id} value={q.id!}>{q.kind} · {q.value ?? "Unavailable"} {q.unit}</option>)}</select></label>
      {!!mapped[a.id] && <div className="field-grid"><label>{a.key} daily productivity ({quantities.find(q => q.id === mapped[a.id])?.unit}/workday)<input name={`rate-${a.id}`} required inputMode="decimal" pattern="[0-9]{1,18}(\.[0-9]{1,6})?" /></label><label>{a.key} duration scope reason<input name={`reason-${a.id}`} required maxLength={500} /></label></div>}
    </fieldset>)}
    <label className="checkbox-label"><input type="checkbox" required />I reviewed the durations, dependency graph, calendar and quantity scope.</label><p><small>FS zero lag only. No resource levelling or crew assumptions. An incomplete graph has no CPM dates or project finish.</small></p>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Calculating…" : "Save schedule run"}</button>
  </form>;
}
