import Link from "next/link";
export default function NotFound() { return <main className="auth" id="main-content" tabIndex={-1}><h1>Page unavailable</h1><p>This project is missing or you do not have access.</p><Link href="/projects">Back to projects</Link></main>; }
