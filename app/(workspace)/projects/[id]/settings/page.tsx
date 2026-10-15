import { notFound } from "next/navigation";
import Link from "next/link";
import { serverApi } from "@/lib/server";
import type { Project, Member } from "@/lib/types";
import { ProjectForm } from "@/components/project-form";
import { ProjectMembers } from "@/components/members";
import { DeleteProject } from "@/components/delete-project";
export default async function Settings({ params }: {params: Promise<{id: string}>}) {
  const {id} = await params; const project = await serverApi<Project>(`/projects/${id}/`);
  if (!["admin","manager","editor"].includes(project.role)) notFound();
  const canManage = ["admin","manager"].includes(project.role);
  const members = canManage ? await serverApi<{user_id: string; email: string; role: string}[]>(`/projects/${id}/members/`) : [];
  const candidates = project.role === "admin" ? await serverApi<Member[]>("/auth/members") : members.map((m) => ({id: m.user_id, email: m.email, role: m.role}));
  return <><Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link><h1>Project settings</h1><ProjectForm project={project} />{canManage && <><ProjectMembers projectId={id} members={members} candidates={candidates} /><section className="panel"><h2>Delete project</h2><p>Deletion revokes file access. Audit history and private files are retained for a future retention policy.</p><DeleteProject id={id} /></section></>}</>;
}
