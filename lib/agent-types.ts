export type AgentFact = { index: number; pointer: string; value: unknown; source?: string; source_hash?: string };
export type AgentTool = { name: string; group: string; title: string; description?: string; method: string; path: string; confirmation_required: boolean; multipart: boolean; artifact: boolean };
export type AgentAttachment = { id: string; name: string; content_type: string; size: number; sha256: string };
export type AgentEvent = { id: string; client_request_id?: string | null; decision?: string; kind: string; state: string; created_at: string; text?: string; message?: string; guidance_only?: boolean; tool?: AgentTool; arguments?: unknown; body_source?: {id: string; name: string; sha256: string; field?: string | null} | null; acknowledgements?: string[]; input_hash?: string; expires_at?: string; facts?: AgentFact[]; inspection?: unknown; sources?: {url: string; title: string}[]; searches?: string[]; result?: {status: string; http_status?: number; data?: unknown; source?: string; sha256?: string; facts?: AgentFact[]; artifact_url?: string; message?: string; truncated?: boolean} };
export type AgentConversation = { id: string; title: string; project_id: string | null; revision: number; busy: boolean; events: AgentEvent[]; attachments: AgentAttachment[] };
export type ConversationSummary = Pick<AgentConversation, "id" | "title" | "project_id">;
export type ConversationChange = {kind: "saved"; conversation: ConversationSummary} | {kind: "deleted"; id: string};

export function applyConversationChange(items: ConversationSummary[], change: ConversationChange): ConversationSummary[] {
  if (change.kind === "deleted") return items.filter(item => item.id !== change.id);
  return items.some(item => item.id === change.conversation.id)
    ? items.map(item => item.id === change.conversation.id ? change.conversation : item)
    : [change.conversation, ...items].slice(0, 100);
}
export type AgentCatalog = { tools: AgentTool[]; exclusions: string[] };
