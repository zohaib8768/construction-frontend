import Link from "next/link";
import { account, serverApi } from "@/lib/server";
import type { ProjectList } from "@/lib/types";
export default async function Projects({ searchParams }: {searchParams: Promise<{offset?: string}>}) {
  const params = await searchParams; const offset = Math.max(0, Number(params.offset) || 0);
  const user = await account(); const list = await serverApi<ProjectList>(`/projects/?offset=${offset}&limit=24`);
  return <><div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Projects</h1><p>A shared starting point for your building plans.</p></div>{user.role === "admin" && <Link className="button" href="/projects/new">+ Create project</Link>}</div>
    <div className="section-title"><h2>Project directory</h2><span>{list.total} {list.total === 1 ? "project" : "projects"}</span></div>
    {list.items.length ? <div className="project-grid">{list.items.map((project) => <Link className="project-card" href={`/projects/${project.id}/overview`} key={project.id}><div className="card-top"><span className="project-symbol">▦</span><span className="badge">{project.status}</span></div><h2>{project.name}</h2><p>{project.region}</p><div className="card-meta"><span>{project.currency} · {project.unit_preferences}</span><span>{project.role}</span></div></Link>)}</div> : <div className="empty"><div className="project-symbol">▦</div><h2>No projects yet</h2><p>{user.role === "admin" ? "Create a project to save its region, currency, units and working calendar." : "Ask your organization admin to grant project access."}</p>{user.role === "admin" && <Link href="/projects/new" className="button">Create your first project</Link>}</div>}
    <div className="pagination">{offset > 0 && <Link href={`/projects?offset=${Math.max(0, offset - 24)}`}>← Previous</Link>}{offset + 24 < list.total && <Link href={`/projects?offset=${offset + 24}`}>Next →</Link>}</div>
    <div className="notice"><strong>Choose a starting path for your study.</strong><p>Create a rectangular concept or import an IFC4 model, then inspect saved quantities, explicit estimate scope, schedules and comparisons. AI is optional; saved evidence remains available without it.</p><Link href="/getting-started">Open the workflow guide</Link></div>
  </>;
}
