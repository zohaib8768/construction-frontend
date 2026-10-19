export type IfcEditPreview = {
  status: "validated" | "unsupported"; reason: string | null;
  engine_version: "ifc-column-translation/1.0.0";
  source_model_version_id: string; element_id: string; source_hash: string; snapshot_hash: string;
  translation_m: [number, number, number]; output_hash: string | null; proof_hash: string | null;
  validation: Record<string, unknown>; review_status: "needs_review"; persisted: false;
};
