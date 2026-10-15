"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Member } from "@/lib/types";
export function OrganizationMembers({ members }: {members: Member[]}) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return <><section className="panel"><h2>Organization members</h2><ul className="file-list">{members.map((m) => <li key={m.id}><span>{m.email}</span><span className="badge">{m.role}</span></li>)}</ul></section><form className="panel form-panel" onSubmit={async (event) => {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form); setError(""); setBusy(true);
    try {await api("/auth/members", {method: "POST", body: JSON.stringify({email: values.get("email"), password: values.get("password")})}); form.reset(); router.refresh();}
    catch (err) {setError((err as Error).message);} finally {setBusy(false);}
  }}><h2>Add a member</h2><p>New members have no project access until assigned a project role. Share credentials directly with the member.</p><label>Email<input name="email" type="email" required autoComplete="off" /></label><label>Initial password<input name="password" type="password" minLength={12} maxLength={128} required autoComplete="new-password" /></label><button disabled={busy}>{busy ? "Adding…" : "Add member"}</button>{error && <p role="alert" className="error">{error}</p>}</form></>;
}
export function ProjectMembers({ projectId, candidates, members }: {projectId: string; candidates: Member[]; members: {user_id: string; email: string; role: string}[]}) {
  const router = useRouter(); const [error, setError] = useState("");
  return <section className="panel"><h2>Project access</h2><ul className="file-list">{members.map((m) => <li key={m.user_id}><span>{m.email} · {m.role}</span><button className="subtle" onClick={async () => {try {await api(`/projects/${projectId}/members/${m.user_id}/`, {method:"DELETE"}); router.refresh();} catch (err) {setError((err as Error).message);}}}>Remove</button></li>)}</ul><form onSubmit={async (event) => {
    event.preventDefault(); const values = new FormData(event.currentTarget); setError("");
    try {await api(`/projects/${projectId}/members/`, {method: "PUT", body: JSON.stringify({user_id: values.get("user_id"), role: values.get("role")})}); router.refresh();} catch (err) {setError((err as Error).message);}
  }}><label>Organization member<select name="user_id" required>{candidates.map((m) => <option value={m.id} key={m.id}>{m.email}</option>)}</select></label><label>Project role<select name="role"><option value="viewer">Viewer — read only</option><option value="reviewer">Reviewer — read only in P00</option><option value="editor">Editor — edit project and notes</option><option value="manager">Manager — edit and manage access</option></select></label><button>Assign role</button></form>{error && <p role="alert" className="error">{error}</p>}</section>;
}
