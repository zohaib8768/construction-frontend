"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { IfcModelSummary } from "@/lib/ifc-types";

export function RevisionForm({ projectId, models, beforeId = "", afterId = "" }: { projectId: string; models: IfcModelSummary[]; beforeId?: string; afterId?: string }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const form = new FormData(event.currentTarget); const before = String(form.get("before")); const after = String(form.get("after"));
      if (!before || !after) throw new Error("Choose both immutable IFC versions.");
      if (before === after) throw new Error("Choose two distinct IFC model versions.");
      const result = await api<{ id: string }>(`/projects/${projectId}/ifc-comparisons/`, { method: "POST", body: JSON.stringify({ name: String(form.get("name")).trim(), before_model_version_id: before, after_model_version_id: after }) });
      router.push(`/projects/${projectId}/revisions?comparison=${result.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "The IFC comparison could not be created. Please try again."); }
    finally { setBusy(false); }
  }
  return <form className="panel revision-form" aria-label="Compare IFC revisions" onSubmit={submit}>
    <h2>Compare two saved IFC revisions</h2><p>The comparison freezes both sources and their saved record differences. The selected order defines before and after; it does not overwrite either import.</p>
    <label>Comparison name<input name="name" required maxLength={200} /></label>
    <div className="field-grid"><label>Before IFC version<select name="before" required defaultValue={beforeId}><option value="">Choose before IFC version</option>{models.map(model => <option key={model.id} value={model.id}>IFC {model.ordinal} · {model.name}</option>)}</select></label>
      <label>After IFC version<select name="after" required defaultValue={afterId}><option value="">Choose after IFC version</option>{models.map(model => <option key={model.id} value={model.id}>IFC {model.ordinal} · {model.name}</option>)}</select></label></div>
    <p className="notice">This comparison excludes placement/geometry differences, geometric equivalence, manual matching and automatic cost/schedule changes. Any cost or schedule impact requires an explicit separate calculation and review.</p>
    {error && <p role="alert" className="error">{error}</p>}<button disabled={busy || models.length < 2}>{busy ? "Comparing saved IFC records…" : "Compare and save IFC revisions"}</button>
  </form>;
}
