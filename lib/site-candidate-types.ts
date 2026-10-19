import type { SiteCalibration, SiteRegistration } from "@/lib/site-registration-types";

export type SiteCandidatePreview = {
  engine_version: "sitetwin-candidate-review/1.0.0";
  observation_id: string; model_version_id: string; calibration: SiteCalibration;
  provenance: SiteRegistration["provenance"];
  candidates: Array<{
    element_id: string; ifc_class: string; projected_bounds_px: number[] | null;
    geometry_status: "sampled_visible" | "sampled_occluded" | "outside_image" | "behind_camera" | "unsupported";
    sampled_count: number; visible_sample_count: number;
    assessment: "appearance_consistent" | "appearance_inconsistent" | "possible_obstruction" | "uncertain" | "not_assessed" | "ambiguous";
  }>;
  provider: { provider: "openai"; model: string; prompt_version: string; options: Record<string, unknown>; input_tokens: number | null; output_tokens: number | null; duration_ms: number } | null;
  thumbnail_hash: string | null; thumbnail_width: number | null; thumbnail_height: number | null;
  persisted: false; review_status: "needs_review"; limitations: string[];
};
