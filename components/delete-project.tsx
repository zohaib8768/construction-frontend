"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
export function DeleteProject({ id }: {id: string}) {
  const router = useRouter(); const [error, setError] = useState("");
  return <><button className="danger" onClick={async () => {
    if (!window.confirm("Delete this project and revoke access to its files? This cannot be undone.")) return;
    try { await api(`/projects/${id}/`, {method:"DELETE"}); router.push("/projects"); router.refresh(); } catch (err) {setError((err as Error).message);}
  }}>Delete project</button>{error && <p role="alert">{error}</p>}</>;
}
