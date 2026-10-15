"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Asset } from "@/lib/types";
import { api } from "@/lib/api";
export function Assets({ projectId, items, canWrite }: {projectId: string; items: Asset[]; canWrite: boolean}) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setError("");
    try {await api(`/projects/${projectId}/assets/`, {method: "POST", body: new FormData(form)}); form.reset(); router.refresh();}
    catch (err) {setError((err as Error).message);} finally {setBusy(false);}
  }
  return <section className="panel"><h2>Private project notes</h2><p>UTF-8 text files only, up to 10 MB. Files require project access to download.</p>{items.length ? <ul className="file-list">{items.map((item) => <li key={item.id}><a href={`/api/v1/projects/${projectId}/assets/${item.id}/download`}>{item.filename}</a><small>{item.size} bytes</small></li>)}</ul> : <p>No notes uploaded.</p>}{canWrite && <form onSubmit={upload}><label>Text note<input name="file" type="file" accept="text/plain,.txt" required /></label><button disabled={busy}>{busy ? "Uploading…" : "Upload note"}</button></form>}{error && <p role="alert" className="error">{error}</p>}</section>;
}
