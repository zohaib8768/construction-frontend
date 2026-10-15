import Link from "next/link";
import { serverApi } from "@/lib/server";
import { RateImport } from "@/components/rate-import";
import { EstimateForm } from "@/components/estimate-form";
import { EstimateResults } from "@/components/estimate-results";
import type { Project } from "@/lib/types";
import type { ConceptVersion, VersionList } from "@/lib/concept-types";
import type { Estimate, EstimateList, LibraryList, RateLibrary } from "@/lib/estimating-types";

export default async function EstimatingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams;
  const project = await serverApi<Project>(`/projects/${id}/`);
  const offset = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0))) * 20;
  const [versions, libraries, estimates] = await Promise.all([
    serverApi<VersionList>(`/projects/${id}/model-versions/?offset=${offset("vp")}&limit=20`),
    serverApi<LibraryList>(`/projects/${id}/rate-libraries/?offset=${offset("lp")}&limit=20`),
    serverApi<EstimateList>(`/projects/${id}/estimates/?source_type=concept&offset=${offset("ep")}&limit=20`),
  ]);
  const estimateId = query.estimate || estimates.items[0]?.id;
  const estimate = estimateId ? await serverApi<Estimate>(`/projects/${id}/estimates/${encodeURIComponent(estimateId)}/`) : null;
  const modelId = query.model || estimate?.model_version_id || versions.items[0]?.id;
  const libraryId = query.library || estimate?.rate_library_id || libraries.items[0]?.id;
  const [concept, library] = await Promise.all([
    modelId ? serverApi<ConceptVersion>(`/projects/${id}/model-versions/${encodeURIComponent(modelId)}/`) : Promise.resolve(null),
    libraryId ? serverApi<RateLibrary>(`/projects/${id}/rate-libraries/${encodeURIComponent(libraryId)}/`) : Promise.resolve(null),
  ]);
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  function href(changes: Record<string, string>) {
    const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]));
    for (const [key, value] of Object.entries(changes)) params.set(key, value);
    return `?${params.toString()}`;
  }
  function pagination(key: string, total: number) {
    const page = offset(key) / 20;
    return (page > 0 || offset(key) + 20 < total) && <nav className="pagination" aria-label={`${key} version pagination`}>{page > 0 && <Link href={href({ [key]: String(page - 1) })}>Newer versions</Link>}{offset(key) + 20 < total && <Link href={href({ [key]: String(page + 1) })}>Older versions</Link>}</nav>;
  }
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <div className="page-heading"><div><div className="eyebrow">ESTIMATING</div><h1>{project.name}</h1><p>User rates, explicit scope and immutable bills of quantities</p></div><span className="badge">{estimates.total} saved estimates</span></div>
    {estimates.total > 0 && <><nav className="version-history" aria-label="Estimate history">{estimates.items.map(e => <Link key={e.id} href={href({ estimate: e.id })} aria-current={estimate?.id === e.id ? "page" : undefined}>Estimate {e.ordinal} · {e.name}</Link>)}</nav>{pagination("ep", estimates.total)}</>}
    {estimate && <EstimateResults estimate={estimate} />}
    <section className="panel"><h2>Choose saved design and rate versions</h2><p>Saving an estimate preserves both references. Importing new rates never changes an existing estimate.</p>
      {!concept && <p>Save a concept before estimating. <Link href={`/projects/${id}/concept`}>Open concept design</Link></p>}
      <form key={`${modelId}-${libraryId}`} className="field-grid" action={`/projects/${id}/estimating`}>
        {estimate && <input type="hidden" name="estimate" value={estimate.id} />}
        <label>Design version<select name="model" defaultValue={concept?.id} required>{concept && !versions.items.some(v => v.id === concept.id) && <option value={concept.id}>Version {concept.ordinal} · {concept.name}</option>}{versions.items.map(v => <option key={v.id} value={v.id}>Version {v.ordinal} · {v.name}</option>)}</select></label>
        <label>Rate version<select name="library" defaultValue={library?.id} required>{library && !libraries.items.some(l => l.id === library.id) && <option value={library.id}>Version {library.ordinal} · {library.name}</option>}{libraries.items.map(l => <option key={l.id} value={l.id}>Version {l.ordinal} · {l.name} ({l.currency})</option>)}</select></label>
        <button className="secondary" disabled={!concept || !library}>Use selected versions</button>
      </form>{pagination("vp", versions.total)}{pagination("lp", libraries.total)}
      {library && <details className="concept-provenance"><summary>Rate catalog · version {library.ordinal} · {library.items.length} items{library.is_demo_data ? " · Synthetic demo data" : ""}</summary><p>{library.source} · {library.region} · Effective {library.effective_date} · {library.currency}</p><div className="boq-table"><table><thead><tr><th>Code / description</th><th>Category</th><th>Unit rate</th><th>Source row</th></tr></thead><tbody>{library.items.map(r => <tr key={r.id}><td>{r.cost_code} · {r.description}{r.is_demo_data && " (synthetic)"}</td><td>{r.category}</td><td>{r.unit_rate} {library.currency}/{r.unit}</td><td>{r.source_row}</td></tr>)}</tbody></table></div><p><a href={`/api/v1/projects/${id}/rate-libraries/${library.id}/source/`}>Download original source as text</a></p><small>Source hash: {library.source_hash}<br />Currency rules: {library.currency_rules_version}</small></details>}
    </section>
    {canWrite && concept && library && (library.currency === project.currency ? <EstimateForm key={`${concept.id}-${library.id}`} projectId={id} concept={concept} library={library} /> : <p className="error">This rate version uses {library.currency}; the project now uses {project.currency}. Import a matching library to create new estimates. Historical amounts retain their original currency.</p>)}
    {canWrite && <RateImport projectId={id} currency={project.currency} region={project.region} />}
    {!library && <div className="notice"><strong>No rate library yet</strong><p>{canWrite ? "Import your CSV to price explicitly mapped quantities." : "A project editor must import a rate library and save an estimate."}</p></div>}
  </>;
}
