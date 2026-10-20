import { notFound } from "next/navigation";
import { AgentEntry } from "@/components/agent-widget";
import { ChatHistory } from "@/components/chat-history";
import { serverApi } from "@/lib/server";
import type { AgentCatalog, ConversationSummary } from "@/lib/agent-types";
import { assistantSourceKinds, type AssistantInteraction, type EvidenceBundle } from "@/lib/assistant-types";
import type { Project, ProjectList } from "@/lib/types";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function AgentPage({ searchParams }: { searchParams: Promise<{project?: string; interaction?: string; kind?: string; source?: string; hp?: string}> }) {
  const query = await searchParams;
  if (query.project && !uuid.test(query.project)) notFound();
  if (query.interaction && (!query.project || !uuid.test(query.interaction))) notFound();
  const [projects, conversations, catalog] = await Promise.all([
    serverApi<ProjectList>("/projects/?limit=100"),
    serverApi<{items: ConversationSummary[]}>("/agent/conversations/"),
    serverApi<AgentCatalog>("/agent/tools/"),
  ]);
  // A bookmarked project may be beyond the first page. Authorize it explicitly.
  if (query.project && !projects.items.some(p => p.id === query.project)) projects.items.push(await serverApi<Project>(`/projects/${query.project}/`));
  const interaction = query.interaction ? await serverApi<AssistantInteraction>(`/projects/${query.project}/assistant/${query.interaction}/`) : null;
  const kind = assistantSourceKinds.find(value => value === query.kind);
  if (query.kind && (!query.project || !kind || (kind !== "project" && (!query.source || !uuid.test(query.source))))) notFound();
  const evidenceQuery = kind ? new URLSearchParams({kind, ...(kind !== "project" ? {id: query.source!} : {})}) : null;
  const evidence = evidenceQuery ? await serverApi<EvidenceBundle>(`/projects/${query.project}/assistant/evidence/?${evidenceQuery}`) : null;
  const historyOffset = Math.min(5000, Math.max(0, Math.floor(Number(query.hp) || 0))) * 20;
  const launch = {projects: projects.items, conversations: conversations.items, catalog, initialProject: query.project || "", initialInteraction: interaction, initialEvidence: evidence, historyOffset, maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 10485760)};
  return <><div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Chat history</h1><p>Return to a conversation, give it a name or clear chats you no longer need.</p></div></div><ChatHistory launch={launch} />{query.project && <AgentEntry launch={launch} />}</>;
}
