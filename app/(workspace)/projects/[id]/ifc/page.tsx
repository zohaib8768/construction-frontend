import Link from "next/link";
import { serverApi } from "@/lib/server";
import { IfcPlacementEdit, IfcEditHandoff } from "@/components/ifc-placement-edit";
import { IfcUpload } from "@/components/ifc-upload";
import { IfcJob } from "@/components/ifc-job";
import { IfcWorkspace } from "@/components/ifc-workspace";
import { IfcEstimateForm } from "@/components/ifc-estimate-form";
import { EstimateResults } from "@/components/estimate-results";
import type { Project } from "@/lib/types";
import type { Estimate, EstimateSummary, LibrarySummary, RateLibrary } from "@/lib/estimating-types";
import type { VersionPage } from "@/lib/scheduling-types";
import type { IfcJob as Job, IfcModel, IfcModelSummary } from "@/lib/ifc-types";

export default async function IfcPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams; const project = await serverApi<Project>(`/projects/${id}/`);
  const offset = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0))) * 20;
  const [models, jobs, libraries, estimates] = await Promise.all([
    serverApi<VersionPage<IfcModelSummary>>(`/projects/${id}/ifc-models/?offset=${offset("mp")}&limit=20`),
    serverApi<VersionPage<Job>>(`/projects/${id}/ifc-jobs/?offset=${offset("jp")}&limit=20`),
    serverApi<VersionPage<LibrarySummary>>(`/projects/${id}/rate-libraries/?offset=${offset("lp")}&limit=20`),
    serverApi<VersionPage<EstimateSummary>>(`/projects/${id}/estimates/?offset=${offset("ep")}&limit=20&source_type=ifc`),
  ]);
  const jobId = query.job || (!query.model && !query.estimate ? jobs.items[0]?.id : undefined);
  const job = jobId ? jobs.items.find(j => j.id === jobId) || await serverApi<Job>(`/projects/${id}/ifc-jobs/${encodeURIComponent(jobId)}/`) : null;
  const estimateId = query.estimate || (!query.model && !query.job ? estimates.items[0]?.id : undefined);
  const estimate = estimateId ? await serverApi<Estimate>(`/projects/${id}/estimates/${encodeURIComponent(estimateId)}/`) : null;
  const modelId = query.model || (query.job && job?.model_version_id) || estimate?.model_version_id || models.items[0]?.id;
  const libraryId = query.library || estimate?.rate_library_id || libraries.items[0]?.id;
  const [model, library] = await Promise.all([
    modelId ? serverApi<IfcModel>(`/projects/${id}/ifc-models/${encodeURIComponent(modelId)}/`) : Promise.resolve(null),
    libraryId ? serverApi<RateLibrary>(`/projects/${id}/rate-libraries/${encodeURIComponent(libraryId)}/`) : Promise.resolve(null),
  ]);
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  function href(changes: Record<string, string>) { const values = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1])); for (const [key, value] of Object.entries(changes)) { if (value) values.set(key, value); else values.delete(key); } return `?${values}`; }
  function pagination(key: string, total: number, name: string) { const page = offset(key) / 20; return (page > 0 || offset(key) + 20 < total) && <nav className="pagination" aria-label={`${name} pagination`}>{page > 0 && <Link href={href({ [key]: String(page - 1) })}>Newer {name}</Link>}{offset(key) + 20 < total && <Link href={href({ [key]: String(page + 1) })}>Older {name}</Link>}</nav>; }
  return <><Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link><div className="page-heading"><div><div className="eyebrow">IFC MODEL IMPORT</div><h1>{project.name}</h1><p>Local IFC4 processing, stored elements and quantity evidence</p></div><span className="badge">{models.total} imported versions</span></div>
    <section className="panel"><h2>Compare imported revisions</h2><p>Compare two immutable IFC versions and review record changes. Geometry edits and cost/schedule recalculation remain separate workflows.</p><Link href={`/projects/${id}/revisions${model ? `?before=${model.id}` : ""}`} className="button secondary">Compare IFC revisions</Link></section>{canWrite && <IfcUpload projectId={id} />}
    {jobs.total > 0 && <><nav className="version-history" aria-label="IFC import history">{jobs.items.map(j => <Link key={j.id} href={href({ job: j.id, model: j.model_version_id ?? "", estimate: "", element: "" })} aria-current={job?.id === j.id ? "page" : undefined}>{j.name} · {j.status}</Link>)}</nav>{pagination("jp", jobs.total, "imports")}</>}
    {job && <IfcJob key={`${job.id}-${job.status}-${job.attempt}`} initial={job} canWrite={canWrite} />}
    {models.total > 0 && <><nav className="version-history" aria-label="IFC model history">{models.items.map(m => <Link key={m.id} href={href({ model: m.id, job: m.import_job_id, estimate: "", element: "" })} aria-current={model?.id === m.id ? "page" : undefined}>IFC {m.ordinal} · {m.name}</Link>)}</nav>{pagination("mp", models.total, "IFC versions")}</>}
    {model ? <IfcWorkspace key={`${model.id}-${query.element ?? ""}`} model={model} initialElementId={query.element} /> : <p className="notice">{canWrite ? "Upload a permitted IFC4 STEP model to inspect its imported geometry, elements and quantities." : "A project editor must import an IFC4 model. You can inspect saved versions and evidence."}</p>}
    {model?.parent_version_id && model.snapshot.original_input.edit_provenance != null && <section className="panel ifc-placement-edit" aria-label="IFC edit professional handoff"><h2>Placement revision · Needs professional review</h2><p>Native translation checks do not establish structural adequacy. Download the generated IFC above and review the exact source pair before any downstream use.</p><Link className="button secondary" href={`/projects/${id}/revisions?before=${model.parent_version_id}&after=${model.id}`}>Compare this edit with its source</Link><IfcEditHandoff model={model} /><details><summary>Retained immutable native edit proof</summary><pre>{JSON.stringify(model.snapshot.original_input.edit_provenance,null,2)}</pre></details></section>}
    {canWrite && model && <IfcPlacementEdit key={`${model.id}-${model.source_hash}`} model={model} />}
    {estimates.total > 0 && <><nav className="version-history" aria-label="IFC estimate history">{estimates.items.map(e => <Link key={e.id} href={href({ estimate: e.id, model: "", job: "", element: "" })} aria-current={estimate?.id === e.id ? "page" : undefined}>Estimate {e.ordinal} · {e.name}</Link>)}</nav>{pagination("ep", estimates.total, "IFC estimates")}</>}
    {estimate && <EstimateResults estimate={estimate} />}
    {model && <section className="panel"><h2>Choose an existing rate library</h2><p>Import rate CSVs in <Link href={`/projects/${id}/estimating`}>Open estimating</Link>, then explicitly map the imported IFC quantities here.</p><form key={libraryId} action={`/projects/${id}/ifc`} className="field-grid"><input type="hidden" name="model" value={model.id} />{estimate && <input type="hidden" name="estimate" value={estimate.id} />}<label>IFC rate version<select name="library" required defaultValue={library?.id ?? ""}><option value="">Choose saved rate library</option>{library && !libraries.items.some(l => l.id === library.id) && <option value={library.id}>{library.ordinal} · {library.name} ({library.currency})</option>}{libraries.items.map(l => <option key={l.id} value={l.id}>{l.ordinal} · {l.name} ({l.currency})</option>)}</select></label><button className="secondary" disabled={!library}>Use IFC estimate rates</button></form>{pagination("lp", libraries.total, "rate libraries")}</section>}
    {canWrite && model && library && (library.currency === project.currency ? <IfcEstimateForm key={`${model.id}-${library.id}`} projectId={id} model={model} library={library} /> : <p className="error">The saved library uses {library.currency}; the project now uses {project.currency}. Import a matching library before pricing new IFC estimates.</p>)}
  </>;
}
