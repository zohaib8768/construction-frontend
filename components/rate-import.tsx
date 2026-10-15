"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { RateLibrary } from "@/lib/estimating-types";

export function RateImport({ projectId, currency, region }: { projectId: string; currency: string; region: string }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const upload = new FormData(); upload.set("file", form.get("file") as File);
    upload.set("metadata", JSON.stringify({ name: form.get("name"), source: form.get("source"), region: form.get("region"), currency, effective_date: form.get("effective_date") }));
    try { const result = await api<RateLibrary>(`/projects/${projectId}/rate-libraries/import/`, { method: "POST", body: upload }); router.push(`/projects/${projectId}/estimating?library=${result.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel form-panel" onSubmit={submit} aria-label="Import rate library">
    <h2>Import your rate library</h2><p>Each import creates an immutable version. Supply your own sourced rates; no market prices are provided.</p>
    <a href={`/api/v1/projects/${projectId}/rate-libraries/template/`} className="back-link">Download blank CSV template</a>
    <label>Library name<input name="name" required maxLength={200} /></label>
    <label>Rate source<input name="source" required maxLength={500} placeholder="Supplier quote or catalog reference" /></label>
    <div className="field-grid"><label>Rate region<input name="region" required maxLength={100} defaultValue={region} /></label><label>Effective date<input name="effective_date" type="date" required /></label></div>
    <p>Currency: <strong>{currency}</strong> · SI rates only · no currency conversion</p>
    <label>Rate CSV<input type="file" name="file" accept=".csv,text/csv" required /></label>
    <p><small>UTF-8, up to 1 MiB / 500 rows. Units: m, m2, m3, kg, h, each. Categories: material, labor, equipment, subcontract, other. Every row must declare the library currency/date and is_demo_data as true or false.</small></p>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Importing…" : "Import new rate version"}</button>
  </form>;
}
