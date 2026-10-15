"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { FormError } from "@/components/form-error";
import type { SiteObservation } from "@/lib/site-observation-types";

export function SiteObservationForm({ projectId }: { projectId: string }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const element = event.currentTarget; const form = new FormData(element); const file = (element.elements.namedItem("file") as HTMLInputElement | null)?.files?.[0];
      if (!(file instanceof File) || !file.size) throw new Error("Choose a JPEG or PNG photo.");
      if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Only JPEG and PNG photos are supported.");
      if (file.size > 5 * 1024 * 1024) throw new Error("The photo must be 5 MiB or smaller.");
      const observedAt = String(form.get("observed_at") ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(observedAt) || !Number.isFinite(Date.parse(observedAt))) throw new Error("Enter a capture timestamp with an explicit timezone: Z or an offset such as +05:00.");
      const classification = form.get("classification");
      if (classification !== "true" && classification !== "false") throw new Error("Declare whether this is demonstration / test data or a project photo.");
      const location = String(form.get("location") ?? "").trim(); const description = String(form.get("description") ?? "").trim();
      if (!location || !description) throw new Error("Enter the photo location and your manual observation.");
      if (form.get("permission") !== "on") throw new Error("Confirm permission and the manual observation scope before saving.");
      const body = new FormData(); body.set("file", file); body.set("metadata", JSON.stringify({ observed_at: observedAt, location, description, is_demo_data: classification === "true" }));
      const observation = await api<SiteObservation>(`/projects/${projectId}/site-observations/`, { method: "POST", body });
      element.reset();
      router.push(`/projects/${projectId}/site-observations?observation=${observation.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save this photo and manual observation. Please try again."); }
    finally { setBusy(false); }
  }
  return <form className="panel site-observation-form" aria-label="Record manual site observation" onSubmit={submit} aria-describedby="site-upload-scope">
    <h2>Record a photo and manual observation</h2><p id="site-upload-scope">A photo and your description are saved together as one immutable record. Corrections require a new record and upload; existing evidence stays intact. This workflow performs no visual detection, progress calculation or model registration.</p>
    <fieldset disabled={busy}><legend>Photo provenance and human-entered evidence</legend>
      <label>Observation photo<input name="file" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" required aria-describedby="site-photo-limits" /></label>
      <p id="site-photo-limits">JPEG or PNG, at most 5 MiB, 4096 pixels per side and 12 million pixels, single frame. The server validates the image and creates a metadata-stripped PNG preview. The private original retains its source metadata.</p>
      <label>Capture timestamp with timezone<input name="observed_at" type="text" required maxLength={50} placeholder="2026-10-15T09:30:00+05:00" aria-describedby="site-capture-time-help" /></label>
      <p id="site-capture-time-help">Enter the capture time with Z for UTC or an explicit offset, such as +05:00. No capture time, location or timezone is inferred from the photo or your browser.</p>
      <label>Photo location<input name="location" required maxLength={200} placeholder="User-declared location or synthetic fixture description" /></label>
      <label>Manual observation<textarea name="description" required maxLength={2000} rows={5} aria-describedby="site-description-help" /></label>
      <p id="site-description-help">Describe only what you manually observed, including uncertainty. Saving is not human verification or an engineering certification.</p>
      <label>Photo data classification<select name="classification" required defaultValue=""><option value="">Declare photo classification</option><option value="false">User-supplied project photo</option><option value="true">Demonstration / test photo</option></select></label>
      <label className="scope-confirm"><input name="permission" type="checkbox" required />I have permission to use this photo and understand that this is a manual observation, with no automatic progress or cost/schedule updates.</label>
    </fieldset>
    <FormError id="site-upload-error" message={error} /><button disabled={busy}>{busy ? "Saving observation…" : "Save photo and manual observation"}</button>
  </form>;
}
