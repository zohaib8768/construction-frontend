"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { FormError } from "@/components/form-error";

export function AuthForm({ register = false }: {register?: boolean}) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const payload = {email: form.get("email"), password: form.get("password"), ...(register ? {organization_name: form.get("organization_name")} : {})};
    try { await api(`/auth/${register ? "register" : "login"}`, {method: "POST", body: JSON.stringify(payload)}); router.push("/projects"); router.refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <main className="auth" id="main-content" tabIndex={-1}><div className="eyebrow">CONSTRUCTION AI / LOCAL WORKSPACE</div><h1>{register ? "Create your workspace" : "Welcome back"}</h1><p>{register ? "Start with an organization and your first project." : "Sign in to your project workspace."}</p>
    <form onSubmit={submit} aria-busy={busy} aria-describedby={error ? "auth-form-error" : undefined}>
      {register && <label>Organization name<input name="organization_name" required maxLength={200} autoComplete="organization" /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" minLength={12} maxLength={128} required aria-describedby="password-help" autoComplete={register ? "new-password" : "current-password"} /></label>
      <small id="password-help">Use at least 12 characters.</small><FormError id="auth-form-error" message={error} />
      <button disabled={busy}>{busy ? "Please wait…" : register ? "Create workspace" : "Sign in"}</button>
    </form><p><Link href={register ? "/login" : "/register"}>{register ? "Already have an account? Sign in" : "Create a new workspace"}</Link></p>
  </main>;
}
