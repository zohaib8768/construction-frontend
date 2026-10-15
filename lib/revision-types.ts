import type { IfcModel } from "@/lib/ifc-types";

export const revisionCategories = ["added", "removed", "changed", "unchanged", "ambiguous", "unmatched"] as const;
export type RevisionCategory = typeof revisionCategories[number];
export type ReviewStatus = "needs_review" | "request_changes" | "approved";
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type RevisionFieldChange = { path: string; before_present: boolean; after_present: boolean; before: JsonValue; after: JsonValue; before_pointer: string | null; after_pointer: string | null };
export type RevisionEntry = { key: string; category: RevisionCategory; guid: string | null; reason: string; before_element_ids: string[]; after_element_ids: string[]; changes: RevisionFieldChange[] };
export type RevisionCounts = Record<RevisionCategory, number> & { before_elements: number; after_elements: number; matched_pairs: number };
export type RevisionResult = { engine_version: string; report_version: string; before: IfcModel; after: IfcModel; counts: RevisionCounts; entries: RevisionEntry[]; warnings: string[]; assumptions: string[]; exclusions: string[]; recalculation_required: boolean; approval_blockers: ("ambiguous" | "unmatched")[] };
export type RevisionSummary = { id: string; project_id: string; ordinal: number; name: string; before_model_version_id: string; after_model_version_id: string; actor_id: string; actor_email: string; actor_role: string; created_at: string; engine_version: string; content_hash: string; review_status: ReviewStatus; latest_review_id: string | null };
export type RevisionComparison = RevisionSummary & { result: RevisionResult };
export type RevisionList = { items: RevisionSummary[]; total: number; offset: number; limit: number };
export type RevisionReview = { id: string; project_id: string; comparison_id: string; ordinal: number; actor_id: string; actor_email: string; actor_role: string; decision: "comment" | "request_changes" | "approve"; comment: string; confirm_review: boolean; previous_review_id: string | null; comparison_hash: string; previous_review_hash: string | null; status_after: ReviewStatus; report_version: string; content_hash: string; created_at: string };
export type RevisionReviewList = { items: RevisionReview[]; total: number; offset: number; limit: number };
