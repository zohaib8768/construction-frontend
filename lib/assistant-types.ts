import type { ConceptInput } from "@/lib/concept-types";

export const assistantSourceKinds = ["project", "model", "estimate", "schedule", "scenario"] as const;
export type AssistantSource = { kind: typeof assistantSourceKinds[number]; id: string | null };
export type AssistantSourceChoice = AssistantSource & { label: string };
export type AssistantProvider = "openai" | "ollama";
export const assistantProviderName = (provider: AssistantProvider) => provider === "openai" ? "OpenAI" : "Ollama";
export type AssistantStatus = { enabled: boolean; available: boolean; provider: AssistantProvider; model: string; message: string };
export type AssistantCitation = { kind: "project" | "model" | "quantity" | "estimate" | "estimate_line" | "schedule" | "schedule_activity" | "scenario"; id: string; field: string; url: string; source_hash: string | null };
export type EvidenceFact = { id: string; label: string; value: string | boolean | null; unit: string | null; status: "observed" | "derived" | "assumed" | "unavailable"; method: string; citation: AssistantCitation };
export type EvidenceBundle = { source: AssistantSource; facts: EvidenceFact[]; warnings: string[]; truncated: boolean; evidence_hash: string; tool_version: string };
export const briefFieldLabels = {
  name: "Concept name", plot_width: "Plot width", plot_depth: "Plot depth", plot_unit: "Plot units",
  footprint_width: "Footprint width", footprint_depth: "Footprint depth", storeys: "Storeys",
  floor_to_floor_height: "Floor-to-floor height", slab_thickness: "Slab thickness", building_unit: "Building units",
  template: "Building template", building_use: "Building use",
} as const;
export type BriefFieldKey = keyof typeof briefFieldLabels;
export type BriefDraft = { fields: Partial<Record<BriefFieldKey, { value: string; quote: string }>>; missing_fields: BriefFieldKey[]; warnings: string[]; conceptual_only: true; candidate: ConceptInput | null };
export type ProviderTrace = { provider: AssistantProvider; model: string; model_digest: string | null; server_version: string | null; prompt_version: string; options: Record<string, unknown>; input_tokens: number | null; output_tokens: number | null; duration_ms: number };
export type AssistantInteraction = { id: string; project_id: string; kind: "answer" | "brief"; question: string; source: AssistantSource | null; answer: string | null; claims: EvidenceFact[]; evidence: EvidenceBundle | null; brief: BriefDraft | null; provider: ProviderTrace; warnings: string[]; created_at: string };
export type AssistantHistory = { items: AssistantInteraction[]; total: number; offset: number; limit: number };

export function citationHref(projectId: string, citation: AssistantCitation) {
  const url = citation.url;
  return url.startsWith(`/projects/${projectId}/`) && !url.includes("//") && !/[\\\u0000-\u001f]/.test(url) ? url : null;
}
