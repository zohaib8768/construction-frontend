"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Project, ProjectInput } from "@/lib/types";
import { FormError } from "@/components/form-error";
import { currencies, regions, timezones } from "@/lib/project-options.json";
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function ProjectSelect({ label, name, value, options }: {label: string; name: string; value: string; options: string[]}) {
  return <label>{label}<select name={name} required defaultValue={value}>
    {!options.includes(value) && <option value={value}>{value} (saved value)</option>}
    {options.map(option => <option key={option} value={option}>{option}</option>)}
  </select></label>;
}

export function ProjectForm({ project }: {project?: Project}) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const payload: ProjectInput = {name: String(form.get("name")), currency: String(form.get("currency")).toUpperCase(), region: String(form.get("region")), timezone: String(form.get("timezone")), unit_preferences: form.get("unit_preferences") as "SI" | "imperial", status: (form.get("status") || "active") as "active" | "archived", calendar: {working_weekdays: form.getAll("weekday").map(Number), hours_per_day: Number(form.get("hours_per_day"))}};
    try { const result = await api<Project>(project ? `/projects/${project.id}/` : "/projects/", {method: project ? "PUT" : "POST", body: JSON.stringify(payload)}); router.push(`/projects/${result.id}/overview`); router.refresh(); }
    catch (err) {setError((err as Error).message);} finally {setBusy(false);}
  }
  return <form className="panel form-panel" onSubmit={submit} aria-busy={busy} aria-describedby={error ? "project-form-error" : undefined}><h2>Project details</h2>
    <label>Project name<input name="name" required maxLength={200} defaultValue={project?.name} placeholder="e.g. Riverside office" /></label>
    <div className="field-grid"><ProjectSelect label="Currency code" name="currency" value={project?.currency || "PKR"} options={currencies} /><ProjectSelect label="Region" name="region" value={project?.region || "Pakistan"} options={regions} /></div>
    <div className="field-grid"><ProjectSelect label="Timezone" name="timezone" value={project?.timezone || "Asia/Karachi"} options={timezones} /><label>Display units<select name="unit_preferences" defaultValue={project?.unit_preferences || "SI"}><option value="SI">SI (m, m², m³)</option><option value="imperial">Imperial display</option></select></label></div>
    {project && <label>Status<select name="status" defaultValue={project.status}><option value="active">Active</option><option value="archived">Archived</option></select></label>}
    <fieldset><legend>Working calendar</legend><p>Confirm the workweek explicitly. This is saved for future scheduling.</p><div className="weekdays">{weekdays.map((day, index) => <label key={day}><input type="checkbox" name="weekday" value={index} defaultChecked={(project?.calendar.working_weekdays || [0,1,2,3,4]).includes(index)} />{day}</label>)}</div><label>Hours per working day<input name="hours_per_day" type="number" min={1} max={24} required defaultValue={project?.calendar.hours_per_day || 8} /></label></fieldset>
    <FormError id="project-form-error" message={error} /><button disabled={busy}>{busy ? "Saving…" : project ? "Save changes" : "Create project"}</button>
  </form>;
}
