"use client";
import Link from "next/link";
import { FormError } from "@/components/form-error";
export default function ErrorPage({ reset }: {reset: () => void}) {
  return <main className="auth" id="main-content" tabIndex={-1}><h1>Unable to load the workspace</h1><FormError id="workspace-load-error" message="Check the local API and database services, then try loading this page again." /><button onClick={reset} aria-describedby="workspace-load-error">Try again</button><p><Link href="/projects">Back to projects</Link></p></main>;
}
