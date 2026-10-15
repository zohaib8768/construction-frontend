"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { IfcJob } from "@/lib/ifc-types";

function uploadIdentifier() {
  if (typeof crypto === "undefined" || typeof crypto.getRandomValues !== "function") throw new Error("This browser cannot create a secure upload identifier. Open the app at localhost in a current browser and try again.");
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function IfcUpload({ projectId }: { projectId: string }) {
  const router = useRouter(); const idempotencyKey = useRef<string | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const form = new FormData(event.currentTarget); idempotencyKey.current ||= uploadIdentifier();
      const body = new FormData(); body.set("file", form.get("file") as File);
      body.set("metadata", JSON.stringify({ name: String(form.get("name")), source: String(form.get("source")), is_demo_data: form.get("classification") === "true", idempotency_key: idempotencyKey.current }));
      const job = await api<IfcJob>(`/projects/${projectId}/ifc-uploads/`, { method: "POST", body }); router.push(`/projects/${projectId}/ifc?job=${job.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to prepare or upload this IFC model. Please try again."); } finally { setBusy(false); }
  }
  return <form className="panel" aria-label="Upload IFC model" onSubmit={submit} onChange={() => { idempotencyKey.current = null; }}>
    <h2>Import an IFC4 model</h2><p>Plain IFC STEP files only, up to 10 MiB. Native parsing runs in the isolated local worker. Model geometry cannot be edited here. Structural validation and process isolation do not constitute an antivirus scan.</p>
    <div className="field-grid"><label>IFC name<input name="name" required maxLength={200} /></label><label>IFC source<input name="source" required maxLength={500} placeholder="Author, export/source and permitted use" /></label></div>
    <label>IFC source classification<select name="classification" required defaultValue=""><option value="">Declare source classification</option><option value="false">User-supplied project model</option><option value="true">Demonstration / test model</option></select></label>
    <label>IFC file<input name="file" type="file" accept=".ifc" required /></label>
    <label className="scope-confirm"><input type="checkbox" required />I have permission to use this model and understand the import limits.</label>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? "Uploading…" : "Upload and process IFC"}</button>
  </form>;
}
