"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";
import type { CalendarVersion } from "@/lib/scheduling-types";

export function CalendarForm({ project }: { project: Project }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget);
    const holidays = String(form.get("holidays")).split(/[\s,]+/).filter(Boolean);
    try { const result = await api<CalendarVersion>(`/projects/${project.id}/calendars/`, { method: "POST", body: JSON.stringify({ name: form.get("name"), timezone: form.get("timezone"), hours_per_day: Number(form.get("hours_per_day")), working_weekdays: form.getAll("weekdays").map(Number), holidays }) }); router.push(`/projects/${project.id}/schedule?calendar=${result.id}`); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form className="panel form-panel" aria-label="Create work calendar" onSubmit={submit}>
    <h2>Create a work calendar version</h2><p>Review the project defaults below. Saving creates an immutable calendar; later project settings changes leave it intact.</p>
    <label>Calendar name<input name="name" required maxLength={200} /></label>
    <fieldset><legend>Working weekdays</legend><div className="weekday-options">{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, i) => <label key={name}><input name="weekdays" type="checkbox" value={i} defaultChecked={project.calendar.working_weekdays.includes(i)} />{name}</label>)}</div></fieldset>
    <div className="field-grid"><label>Calendar hours per day<input name="hours_per_day" type="number" required min={1} max={24} step={1} defaultValue={project.calendar.hours_per_day} /></label><label>Calendar timezone<input name="timezone" required maxLength={100} defaultValue={project.timezone} /></label></div>
    <label>Holidays<textarea name="holidays" placeholder="YYYY-MM-DD, one per line; blank means no holidays" rows={3} /></label>
    <label className="checkbox-label"><input type="checkbox" required />I reviewed the working week, hours, timezone and holiday list.</label><small>Durations use whole working days. Hours do not rescale a fixed duration or daily productivity rate.</small>
    {error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? "Saving…" : "Save calendar version"}</button>
  </form>;
}
