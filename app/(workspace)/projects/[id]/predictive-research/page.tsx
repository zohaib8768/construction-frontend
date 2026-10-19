import Link from "next/link";
import { serverApi } from "@/lib/server";
import type { Project } from "@/lib/types";
import { PredictiveResearch } from "@/components/predictive-research";

export default async function PredictiveResearchPage({params}: {params: Promise<{id: string}>}) {
  const {id} = await params; const project = await serverApi<Project>(`/projects/${id}/`);
  const canWrite = ["admin", "manager", "editor"].includes(project.role);
  return <><Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link><div className="page-heading"><div><div className="eyebrow">PREDICTIVE RESEARCH</div><h1>Historical cost / schedule research</h1><p>{project.name} · Local evaluation and explicitly non-authoritative forecasts</p></div></div>{canWrite ? <PredictiveResearch key={id} projectId={id} currency={project.currency} hoursPerDay={project.calendar.hours_per_day} /> : <p className="notice">Editors, managers and administrators can evaluate permissioned research datasets. Your role cannot submit data or forecasts.</p>}</>;
}
