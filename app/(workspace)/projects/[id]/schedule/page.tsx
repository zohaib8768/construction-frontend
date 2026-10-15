import Link from "next/link";
import { serverApi } from "@/lib/server";
import { ScheduleImport } from "@/components/schedule-import";
import { CalendarForm } from "@/components/calendar-form";
import { ScheduleForm } from "@/components/schedule-form";
import { ScheduleResults } from "@/components/schedule-results";
import type { Project } from "@/lib/types";
import type { ConceptVersion, VersionSummary } from "@/lib/concept-types";
import type { CalendarVersion, Graph, GraphSummary, Schedule, ScheduleSummary, VersionPage } from "@/lib/scheduling-types";

export default async function SchedulePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams;
  const project = await serverApi<Project>(`/projects/${id}/`);
  const offset = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0))) * 20;
  const [graphs, calendars, runs, models] = await Promise.all([
    serverApi<VersionPage<GraphSummary>>(`/projects/${id}/activity-versions/?offset=${offset("gp")}&limit=20`),
    serverApi<VersionPage<CalendarVersion>>(`/projects/${id}/calendars/?offset=${offset("cp")}&limit=20`),
    serverApi<VersionPage<ScheduleSummary>>(`/projects/${id}/schedule-runs/?offset=${offset("rp")}&limit=20`),
    serverApi<VersionPage<VersionSummary>>(`/projects/${id}/model-versions/?offset=${offset("mp")}&limit=20`),
  ]);
  const runId = query.run || runs.items[0]?.id;
  const run = runId ? await serverApi<Schedule>(`/projects/${id}/schedule-runs/${encodeURIComponent(runId)}/`) : null;
  const graphId = query.graph || run?.activity_version_id || graphs.items[0]?.id;
  const calendarId = query.calendar || run?.calendar_id || calendars.items[0]?.id;
  const modelId = query.model === "none" ? undefined : query.model || run?.model_version_id || models.items[0]?.id;
  const [graph, calendar, concept] = await Promise.all([
    graphId ? serverApi<Graph>(`/projects/${id}/activity-versions/${encodeURIComponent(graphId)}/`) : Promise.resolve(null),
    calendarId ? serverApi<CalendarVersion>(`/projects/${id}/calendars/${encodeURIComponent(calendarId)}/`) : Promise.resolve(null),
    modelId ? serverApi<ConceptVersion>(`/projects/${id}/model-versions/${encodeURIComponent(modelId)}/`) : Promise.resolve(null),
  ]);
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  function href(changes: Record<string, string>) {
    const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]));
    for (const [key, value] of Object.entries(changes)) params.set(key, value);
    return `?${params.toString()}`;
  }
  function pagination(key: string, total: number) {
    const page = offset(key) / 20;
    return (page > 0 || offset(key) + 20 < total) && <nav className="pagination" aria-label={`${key} pagination`}>{page > 0 && <Link href={href({ [key]: String(page - 1) })}>Newer versions</Link>}{offset(key) + 20 < total && <Link href={href({ [key]: String(page + 1) })}>Older versions</Link>}</nav>;
  }
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <div className="page-heading"><div><div className="eyebrow">SCHEDULING</div><h1>{project.name}</h1><p>Versioned activities, work calendars and critical-path calculations</p></div><span className="badge">{runs.total} saved runs</span></div>
    {runs.total > 0 && <><nav className="version-history" aria-label="Schedule history">{runs.items.map(r => <Link key={r.id} href={href({ run: r.id, graph: r.activity_version_id, calendar: r.calendar_id, model: "" })} aria-current={run?.id === r.id ? "page" : undefined}>Run {r.ordinal} · {r.name}</Link>)}</nav>{pagination("rp", runs.total)}</>}
    {run && <ScheduleResults schedule={run} />}
    <section className="panel"><h2>Choose graph, calendar and quantity versions</h2><p>Saving a schedule preserves all selected versions. Reimporting activities or creating a calendar leaves earlier results intact.</p>
      <form key={`${graphId}-${calendarId}-${modelId}`} action={`/projects/${id}/schedule`} className="field-grid">
        {run && <input type="hidden" name="run" value={run.id} />}
        <label>Activity graph version<select name="graph" defaultValue={graph?.id} required>{graph && !graphs.items.some(g => g.id === graph.id) && <option value={graph.id}>Graph {graph.ordinal} · {graph.name}</option>}{graphs.items.map(g => <option key={g.id} value={g.id}>Graph {g.ordinal} · {g.name}</option>)}</select></label>
        <label>Work calendar version<select name="calendar" defaultValue={calendar?.id} required>{calendar && !calendars.items.some(c => c.id === calendar.id) && <option value={calendar.id}>Calendar {calendar.ordinal} · {calendar.name}</option>}{calendars.items.map(c => <option key={c.id} value={c.id}>Calendar {c.ordinal} · {c.name}</option>)}</select></label>
        <label>Quantity model version<select name="model" defaultValue={concept?.id || "none"}><option value="none">No quantity mapping</option>{concept && !models.items.some(m => m.id === concept.id) && <option value={concept.id}>Model {concept.ordinal} · {concept.name}</option>}{models.items.map(m => <option key={m.id} value={m.id}>Model {m.ordinal} · {m.name}</option>)}</select></label>
        <button className="secondary" disabled={!graph || !calendar}>Use schedule versions</button>
      </form>{pagination("gp", graphs.total)}{pagination("cp", calendars.total)}{pagination("mp", models.total)}
      {graph && <details className="concept-provenance"><summary>Activity graph {graph.ordinal} · {graph.activities.length} activities / {graph.dependencies.length} dependencies</summary><p>{graph.source}{graph.is_demo_data && " · Synthetic demonstration data"}</p><div className="boq-table"><table><thead><tr><th>Activity</th><th>Duration (working days)</th><th>Predecessors</th></tr></thead><tbody>{graph.activities.map(a => <tr key={a.id}><td>{a.key} · {a.name}</td><td>{a.duration_workdays ?? "Unavailable"}</td><td>{graph.dependencies.filter(d => d.successor === a.key).map(d => d.predecessor).join(", ") || "Independent"}</td></tr>)}</tbody></table></div><p><a href={`/api/v1/projects/${id}/activity-versions/${graph.id}/source/activities/`}>Download original activities as text</a> · <a href={`/api/v1/projects/${id}/activity-versions/${graph.id}/source/dependencies/`}>Download original dependencies as text</a></p></details>}
      {calendar && <p>Selected calendar: {calendar.working_weekdays.map(d => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d]).join(", ")} · {calendar.hours_per_day} h/day · {calendar.timezone}. Holidays: {calendar.holidays.join(", ") || "None"}.</p>}
    </section>
    {canWrite && graph && calendar && <ScheduleForm key={`${graph.id}-${calendar.id}-${concept?.id}`} projectId={id} graph={graph} calendar={calendar} concept={concept} />}
    {canWrite && <><ScheduleImport projectId={id} /><CalendarForm project={project} /></>}
    {(!graph || !calendar) && <p className="notice">{canWrite ? "Import an activity graph and create a work calendar to calculate a schedule." : "A project editor must import activities, create a calendar and save a schedule."}</p>}
  </>;
}
