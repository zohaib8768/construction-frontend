import Link from "next/link";
import { serverApi } from "@/lib/server";
import { AssistantForms } from "@/components/assistant-forms";
import { AssistantResults } from "@/components/assistant-results";
import { assistantSourceKinds, type AssistantHistory, type AssistantInteraction, type AssistantSource, type AssistantSourceChoice, type AssistantStatus, type EvidenceBundle } from "@/lib/assistant-types";
import type { Project } from "@/lib/types";
import type { VersionSummary } from "@/lib/concept-types";
import type { IfcModelSummary } from "@/lib/ifc-types";
import type { EstimateSummary } from "@/lib/estimating-types";
import type { ScheduleSummary, VersionPage } from "@/lib/scheduling-types";
import type { ScenarioSummary } from "@/lib/scenario-types";

export default async function AssistantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams;
  const project = await serverApi<Project>(`/projects/${id}/`);
  const offset = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0))) * 20;
  const [status, history, models, imports, estimates, schedules, scenarios] = await Promise.all([
    serverApi<AssistantStatus>(`/projects/${id}/assistant/status/`),
    serverApi<AssistantHistory>(`/projects/${id}/assistant/?offset=${offset("hp")}&limit=20`),
    serverApi<VersionPage<VersionSummary>>(`/projects/${id}/model-versions/?offset=${offset("mp")}&limit=20`),
    serverApi<VersionPage<IfcModelSummary>>(`/projects/${id}/ifc-models/?offset=${offset("ip")}&limit=20`),
    serverApi<VersionPage<EstimateSummary>>(`/projects/${id}/estimates/?offset=${offset("ep")}&limit=20`),
    serverApi<VersionPage<ScheduleSummary>>(`/projects/${id}/schedule-runs/?offset=${offset("rp")}&limit=20`),
    serverApi<VersionPage<ScenarioSummary>>(`/projects/${id}/scenarios/?offset=${offset("sp")}&limit=20`),
  ]);
  const interactionId = query.interaction || history.items[0]?.id;
  const interaction = interactionId ? history.items.find(item => item.id === interactionId) || await serverApi<AssistantInteraction>(`/projects/${id}/assistant/${encodeURIComponent(interactionId)}/`) : null;
  const kind = assistantSourceKinds.find(value => value === query.kind);
  const source: AssistantSource = kind && (kind === "project" || query.source) ? { kind, id: kind === "project" ? null : query.source! } : interaction?.source ?? { kind: "project", id: null };
  const choices: AssistantSourceChoice[] = [
    { kind: "project", id: null, label: "Current project context" },
    ...models.items.map(model => ({ kind: "model" as const, id: model.id, label: `Concept ${model.ordinal} · ${model.name}` })),
    ...imports.items.map(model => ({ kind: "model" as const, id: model.id, label: `IFC ${model.ordinal} · ${model.name}` })),
    ...estimates.items.map(estimate => ({ kind: "estimate" as const, id: estimate.id, label: `Estimate ${estimate.ordinal} · ${estimate.name}` })),
    ...schedules.items.map(schedule => ({ kind: "schedule" as const, id: schedule.id, label: `Schedule ${schedule.ordinal} · ${schedule.name}` })),
    ...scenarios.items.map(scenario => ({ kind: "scenario" as const, id: scenario.id, label: `Scenario ${scenario.ordinal} · ${scenario.name}` })),
  ];
  if (!choices.some(choice => choice.kind === source.kind && choice.id === source.id)) choices.push({ ...source, label: `Selected ${source.kind} version · ${source.id}` });
  const evidenceParams = new URLSearchParams({ kind: source.kind }); if (source.id) evidenceParams.set("id", source.id);
  const evidence = await serverApi<EvidenceBundle>(`/projects/${id}/assistant/evidence/?${evidenceParams}`);
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  function href(changes: Record<string, string>) {
    const values = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]));
    for (const [key, value] of Object.entries(changes)) { if (value) values.set(key, value); else values.delete(key); }
    return `?${values}`;
  }
  function pagination(key: string, total: number, label: string) {
    const page = offset(key) / 20;
    return (page > 0 || offset(key) + 20 < total) && <nav className="pagination" aria-label={`${label} pagination`}>{page > 0 && <Link href={href({ [key]: String(page - 1) })}>Newer {label}</Link>}{offset(key) + 20 < total && <Link href={href({ [key]: String(page + 1) })}>Older {label}</Link>}</nav>;
  }
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <div className="page-heading"><div><div className="eyebrow">PROJECT ASSISTANT</div><h1>{project.name}</h1><p>Saved evidence, optional AI and quoted conceptual briefs</p></div><span className="badge">{history.total} saved interactions</span></div>
    {history.total > 0 && <><nav className="version-history" aria-label="Assistant interaction history">{history.items.map(item => <Link key={item.id} href={href({ interaction: item.id, kind: "", source: "" })} aria-current={interaction?.id === item.id ? "page" : undefined}>{item.kind === "brief" ? "Brief" : "Answer"} · {item.question.slice(0, 100)}</Link>)}</nav>{pagination("hp", history.total, "interactions")}</>}
    {interaction && <AssistantResults key={interaction.id} interaction={interaction} canWrite={canWrite} />}
    <AssistantForms key={`${interaction?.id ?? "new"}-${source.kind}-${source.id}`} projectId={id} status={status} choices={choices} initialSource={source} initialEvidence={evidence} />
    <section className="panel"><h2>Source version pages</h2><p>The source selector lists the current page of saved versions. Earlier sources remain available through these pages and saved citations.</p>
      {pagination("mp", models.total, "concept versions")}{pagination("ip", imports.total, "IFC versions")}{pagination("ep", estimates.total, "estimates")}{pagination("rp", schedules.total, "schedules")}{pagination("sp", scenarios.total, "scenarios")}
    </section>
  </>;
}
