"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Graph } from "@/lib/scheduling-types";

export function ScheduleImport({ projectId }: { projectId: string }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget); const upload = new FormData();
    upload.set("activities", form.get("activities") as File); upload.set("dependencies", form.get("dependencies") as File);
    upload.set("metadata", JSON.stringify({ name: form.get("name"), source: form.get("source"), is_demo_data: form.get("is_demo_data") === "true" }));
    try { const result = await api<Graph>(`/projects/${projectId}/activities/import/`, { method: "POST", body: upload }); router.push(`/projects/${projectId}/schedule?graph=${result.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel form-panel" aria-label="Import activity graph" onSubmit={submit}>
    <h2>Import activities and dependencies</h2><p>Each import creates a new graph version. FS with zero lag only. Blank duration means unavailable; 0 is an explicit milestone.</p>
    <p><a href={`/api/v1/projects/${projectId}/activities/template/activities/`}>Download activity template</a> · <a href={`/api/v1/projects/${projectId}/activities/template/dependencies/`}>Download dependency template</a></p>
    <label>Graph name<input name="name" required maxLength={200} /></label><label>Activity source<input name="source" required maxLength={500} /></label>
    <label>Source classification<select name="is_demo_data" defaultValue="" required><option value="" disabled>Choose explicitly</option><option value="false">User project data</option><option value="true">Synthetic demonstration data</option></select></label>
    <label>Activities CSV<input type="file" name="activities" accept=".csv,text/csv" required /></label><label>Dependencies CSV<input type="file" name="dependencies" accept=".csv,text/csv" required /></label>
    <small>UTF-8, 1 MiB per file, 500 activities / 2000 dependencies. Use a header-only dependency file for independent tasks.</small>
    {error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? "Importing…" : "Import graph version"}</button>
  </form>;
}
