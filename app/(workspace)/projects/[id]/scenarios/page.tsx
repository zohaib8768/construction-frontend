import Link from "next/link";
import { serverApi } from "@/lib/server";
import { BaselineForm } from "@/components/baseline-form";
import { ScenarioForm } from "@/components/scenario-form";
import { ScenarioResults } from "@/components/scenario-results";
import type { Project } from "@/lib/types";
import type { VersionSummary } from "@/lib/concept-types";
import type { EstimateSummary } from "@/lib/estimating-types";
import type { ScheduleSummary, VersionPage } from "@/lib/scheduling-types";
import type { Baseline, BaselineSummary, Scenario, ScenarioSummary } from "@/lib/scenario-types";

export default async function ScenariosPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams;
  const project = await serverApi<Project>(`/projects/${id}/`);
  const offset = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0))) * 20;
  const [baselines, scenarios, models, estimates, schedules] = await Promise.all([
    serverApi<VersionPage<BaselineSummary>>(`/projects/${id}/baselines/?offset=${offset("bp")}&limit=20`),
    serverApi<VersionPage<ScenarioSummary>>(`/projects/${id}/scenarios/?offset=${offset("sp")}&limit=20`),
    serverApi<VersionPage<VersionSummary>>(`/projects/${id}/model-versions/?offset=${offset("mp")}&limit=20`),
    serverApi<VersionPage<EstimateSummary>>(`/projects/${id}/estimates/?source_type=concept&offset=${offset("ep")}&limit=20`),
    serverApi<VersionPage<ScheduleSummary>>(`/projects/${id}/schedule-runs/?offset=${offset("rp")}&limit=20`),
  ]);
  const scenarioId = query.scenario || (query.baseline ? scenarios.items.find(s => s.baseline_id === query.baseline)?.id : scenarios.items[0]?.id);
  const scenario = scenarioId ? await serverApi<Scenario>(`/projects/${id}/scenarios/${encodeURIComponent(scenarioId)}/`) : null;
  const baselineId = query.baseline || scenario?.baseline_id || baselines.items[0]?.id;
  const baseline = baselineId ? (scenario?.baseline_id === baselineId ? scenario.baseline : await serverApi<Baseline>(`/projects/${id}/baselines/${encodeURIComponent(baselineId)}/`)) : null;
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  function href(changes: Record<string, string>) {
    const values = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]));
    for (const [key, value] of Object.entries(changes)) { if (value) values.set(key, value); else values.delete(key); }
    return `?${values.toString()}`;
  }
  function pagination(key: string, total: number, name: string) {
    const page = offset(key) / 20;
    return (page > 0 || offset(key) + 20 < total) && <nav className="pagination" aria-label={`${name} pagination`}>{page > 0 && <Link href={href({ [key]: String(page - 1) })}>Newer {name}</Link>}{offset(key) + 20 < total && <Link href={href({ [key]: String(page + 1) })}>Older {name}</Link>}</nav>;
  }
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <div className="page-heading"><div><div className="eyebrow">SCENARIO LAB</div><h1>{project.name}</h1><p>Frozen baselines and traceable conceptual comparisons</p></div><span className="badge">{scenarios.total} saved scenarios</span></div>
    {scenarios.total > 0 && <><nav className="version-history" aria-label="Scenario history">{scenarios.items.map(s => <Link key={s.id} href={href({ scenario: s.id, baseline: s.baseline_id })} aria-current={scenario?.id === s.id ? "page" : undefined}>Scenario {s.ordinal} · {s.name}</Link>)}</nav>{pagination("sp", scenarios.total, "scenarios")}</>}
    {scenario && <ScenarioResults scenario={scenario} />}
    <section className="panel"><h2>Frozen baselines</h2><p>Saved baselines retain their source versions, calculation settings, project context and results. Scenarios never overwrite them.</p>
      {baselines.total > 0 ? <nav className="version-history" aria-label="Baseline history">{baselines.items.map(b => <Link key={b.id} href={href({ baseline: b.id, scenario: "" })} aria-current={baseline?.id === b.id ? "page" : undefined}>Baseline {b.ordinal} · {b.name}</Link>)}</nav> : <p>No baseline yet. Save a concept, estimate and schedule, then freeze their coherent versions.</p>}
      {pagination("bp", baselines.total, "baselines")}
      {baseline && <><h2>Selected baseline {baseline.ordinal} · {baseline.name}</h2><dl className="details"><div><dt>Design</dt><dd><Link href={`/projects/${id}/concept?version=${baseline.model_version_id}`}>Version {baseline.concept.ordinal} · {baseline.concept.name}</Link></dd></div><div><dt>Priced subtotal</dt><dd>{baseline.estimate.priced_subtotal === null ? "Unavailable" : `${baseline.estimate.currency} ${baseline.estimate.priced_subtotal}`}</dd></div><div><dt>Schedule duration</dt><dd>{baseline.schedule.project_duration_workdays === null ? "Unavailable" : `${baseline.schedule.project_duration_workdays} working days`}</dd></div></dl>
        <p className="scenario-source-links"><Link href={`/projects/${id}/estimating?estimate=${baseline.estimate_id}`}>Review baseline estimate and coverage</Link> · <Link href={`/projects/${id}/schedule?run=${baseline.schedule_run_id}`}>Review baseline schedule evidence</Link></p>
        <details className="concept-provenance"><summary>Frozen baseline provenance</summary><p>Saved {baseline.created_at}. Engine: {baseline.engine_version}.<br />Baseline hash: {baseline.content_hash}<br />Design hash: {baseline.concept.snapshot.content_hash}<br />Estimate hash: {baseline.estimate.content_hash}<br />Schedule hash: {baseline.schedule.content_hash}<br />Rate source: {baseline.library.source} · {baseline.library.source_hash}</p><pre>{JSON.stringify(baseline.project_context, null, 2)}</pre></details>
      </>}
    </section>
    {canWrite && baseline && <ScenarioForm key={baseline.id} projectId={id} baseline={baseline} />}
    {canWrite && <><BaselineForm projectId={id} models={models.items} estimates={estimates.items} schedules={schedules.items} /><section className="panel"><h2>Source version pages</h2><p>The freeze form lists the current page of each source history. Use these links to access earlier versions.</p>{pagination("mp", models.total, "designs")}{pagination("ep", estimates.total, "estimates")}{pagination("rp", schedules.total, "schedules")}<p><Link href={`/projects/${id}/concept`}>Open concept design</Link> · <Link href={`/projects/${id}/estimating`}>Open estimating</Link> · <Link href={`/projects/${id}/schedule`}>Open schedule</Link></p></section></>}
    {!canWrite && !baseline && <p className="notice">A project editor must freeze a baseline and save a scenario. You can inspect and download saved comparisons.</p>}
  </>;
}
