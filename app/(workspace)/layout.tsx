import Link from "next/link";
import { account } from "@/lib/server";
import { AgentWidgetProvider } from "@/components/agent-widget";
import { Logout } from "@/components/logout";
export default async function Workspace({ children }: {children: React.ReactNode}) {
  const user = await account();
  return <AgentWidgetProvider key={user.id} maxUploadBytes={Number(process.env.MAX_UPLOAD_BYTES || 10485760)}><div className="shell"><aside className="sidebar"><Link className="brand" href="/projects">▦ Construction AI</Link><div className="eyebrow">WORKSPACE</div><nav aria-label="Workspace navigation"><Link href="/getting-started">Getting started</Link><Link href="/projects">Projects</Link><Link href="/agent">Chat history</Link>{user.role === "admin" && <Link href="/settings/members">Organization members</Link>}</nav><div className="sidebar-bottom"><strong>{user.organization_name}</strong><small>{user.email}</small><Logout /><span className="local-dot">Local workspace</span></div></aside><div className="content"><header className="topbar"><span>Preconstruction workspace</span><span className="badge">Local workspace</span></header><main className="workspace" id="main-content" tabIndex={-1}>{children}</main></div></div></AgentWidgetProvider>;
}
