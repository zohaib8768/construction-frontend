"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { IfcJob as Job } from "@/lib/ifc-types";

export function IfcJob({ initial, canWrite }: { initial: Job; canWrite: boolean }) {
  const router = useRouter(); const [job, setJob] = useState(initial); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!["queued", "running"].includes(job.status)) return;
    let closed = false; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const latest = await api<Job>(`/projects/${job.project_id}/ifc-jobs/${job.id}/`);
        if (closed) return; setJob(latest); setError("");
        if (latest.status === "completed" && latest.model_version_id) { router.replace(`/projects/${job.project_id}/ifc?model=${latest.model_version_id}&job=${job.id}`); router.refresh(); }
        else if (latest.status === "queued" || latest.status === "running") timer = setTimeout(poll, 2000);
        else router.refresh();
      } catch (err) { if (!closed) { setError((err as Error).message); timer = setTimeout(poll, 5000); } }
    };
    timer = setTimeout(poll, 2000);
    return () => { closed = true; clearTimeout(timer); };
  }, [job.id, job.project_id, job.status, router]);
  async function retry() {
    setBusy(true); setError("");
    try { setJob(await api<Job>(`/projects/${job.project_id}/ifc-jobs/${job.id}/retry/`, { method: "POST" })); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <section className="panel" aria-label="IFC import status"><div className="section-title"><h2>{job.name} · import</h2><span className="badge" data-testid="ifc-job-status">{job.status}</span></div>
    <p role="status">{job.status === "queued" ? "Queued for the local worker. This page checks for updates automatically." : job.status === "running" ? "The local worker is validating and parsing the model. This page checks for updates automatically." : job.status === "completed" ? "Import completed. The published model is immutable." : "Import failed. The original private source is retained for review."}</p>
    {job.status === "failed" && <p className="error">{job.error_code}: {job.error_message}</p>}
    {job.warnings.map(w => <p key={w} className="error">{w}</p>)}
    <p>{job.filename} · {job.size} bytes · attempt {job.attempt}. Antivirus: not scanned.</p>
    <p><a href={`/api/v1/projects/${job.project_id}/ifc-jobs/${job.id}/source/`}>Download original IFC source</a>{job.model_version_id && <> · <Link href={`/projects/${job.project_id}/ifc?model=${job.model_version_id}&job=${job.id}`}>Open imported model</Link></>}</p>
    {canWrite && job.status === "failed" && job.attempt < 3 && <button className="secondary" disabled={busy} onClick={retry}>{busy ? "Retrying…" : "Retry IFC import"}</button>}
    {job.status === "failed" && job.attempt >= 3 && <p>Retry limit reached. Review and correct the source before a new upload.</p>}
    {error && <p role="alert" className="error">{error}</p>}<details className="concept-provenance"><summary>Import provenance</summary><p>Source: {job.source}{job.is_demo_data && " · Demonstration / test data"}<br />Engine: {job.engine_version}<br />Source hash: {job.source_hash}<br />Created: {job.created_at}<br />Started: {job.started_at ?? "Not started"}<br />Finished: {job.finished_at ?? "Not finished"}</p></details>
  </section>;
}
