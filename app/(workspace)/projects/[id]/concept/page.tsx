import Link from "next/link";
import { serverApi } from "@/lib/server";
import { ConceptWorkspace } from "@/components/concept-workspace";
import type { Project } from "@/lib/types";
import type { ConceptVersion, VersionList } from "@/lib/concept-types";

export default async function ConceptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string; page?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const page = Math.max(0, Math.min(100000, Number(query.page) || 0));
  const project = await serverApi<Project>(`/projects/${id}/`);
  const versions = await serverApi<VersionList>(`/projects/${id}/model-versions/?offset=${Math.floor(page) * 20}&limit=20`);
  const selected = query.version || versions.items[0]?.id;
  const version = selected ? await serverApi<ConceptVersion>(`/projects/${id}/model-versions/${encodeURIComponent(selected)}/`) : null;
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <div className="page-heading"><div><div className="eyebrow">CONCEPT DESIGN</div><h1>{project.name}</h1><p>{version?.name || "Start with a rectangular building"}</p></div><span className="badge">{versions.total} saved versions</span></div>
    {versions.total > 0 && <nav className="version-history" aria-label="Concept version history">{versions.items.map(v => <Link key={v.id} href={`/projects/${id}/concept?version=${v.id}&page=${Math.floor(page)}`} aria-current={version?.id === v.id ? "page" : undefined}>Version {v.ordinal} · {v.name}</Link>)}</nav>}
    <ConceptWorkspace key={version?.id || "new"} projectId={id} version={version} canWrite={canWrite} unit={project.unit_preferences === "imperial" ? "ft" : "m"} />
    {(page > 0 || (page + 1) * 20 < versions.total) && <nav className="pagination" aria-label="Version pagination">{page > 0 && <Link href={`?page=${Math.floor(page) - 1}`}>Newer versions</Link>}{(page + 1) * 20 < versions.total && <Link href={`?page=${Math.floor(page) + 1}`}>Older versions</Link>}</nav>}
  </>;
}
