export type SiteCalibration = {
  model: "rectified_pinhole"; fx_px: number; fy_px: number; cx_px: number; cy_px: number;
  rotation_world_to_camera: number[][]; translation_world_to_camera_m: number[]; provenance: string; confirm_preview_coordinates: boolean;
};
export type RegistrationPointInput = { label: string; element_id: string; vertex_index: number; observed_pixel: number[] };
export type RegistrationPoint = RegistrationPointInput & { world_point_m: number[]; camera_point_m: number[]; projected_pixel: number[] | null; residual_px: number | null; status: "projected" | "outside_image" | "behind_camera" };
export type SiteRegistration = {
  id: string; project_id: string; ordinal: number; observation_id: string; model_version_id: string; name: string;
  actor_id: string; actor_email: string; actor_role: string; created_at: string; engine_version: string; content_hash: string;
  calibration: SiteCalibration; result: { points: RegistrationPoint[]; rmse_px: number | null; max_residual_px: number | null; projected_count: number; unsupported_count: number };
  provenance: { observation_hash: string; photo_source_hash: string; photo_preview_hash: string; image_width: number; image_height: number; snapshot_id: string; snapshot_hash: string; ifc_source_hash: string; viewer_hash: string; photo_is_demo_data: boolean; model_is_demo_data: boolean };
  review_status: "needs_review" | "verified" | "rejected"; latest_review_id: string | null;
};
export type SiteRegistrationList = { items: SiteRegistration[]; total: number; offset: number; limit: number };
export type SitePosePreview = {
  engine_version: "sitetwin-pose-dlt/1.0.0"; calibration: SiteCalibration;
  result: SiteRegistration["result"]; provenance: SiteRegistration["provenance"];
  fit_point_count: number;
  diagnostics: { world_spread_ratio: number; image_spread_ratio: number; design_rank_ratio: number; nullspace_gap: number };
  persisted: false; review_status: "needs_review"; limitations: string[];
};
export type SiteCornerSuggestions = {
  engine_version: "sitetwin-corners/1.0.0"; calibration: SiteCalibration; provenance: SiteRegistration["provenance"];
  parameters: { search_radius_px: 12; min_response: 0.0001; min_distance_px: 3; max_candidates_per_point: 8 };
  points: { label: string; element_id: string; vertex_index: number; world_point_m: number[]; projected_pixel: number[] | null;
    status: "candidates" | "no_features" | "behind_camera" | "outside_image" | "border_unsupported";
    candidates: { observed_pixel: number[]; response: number; distance_px: number; shared_with_labels: string[] }[]; truncated: boolean }[];
  persisted: false; review_status: "needs_review"; limitations: string[];
};
export type SiteRegistrationReview = {
  id: string; project_id: string; registration_id: string; ordinal: number; actor_id: string; actor_email: string; actor_role: string;
  decision: "comment" | "verify" | "reject"; comment: string; confirm_review: boolean; previous_review_id: string | null; previous_review_hash: string | null;
  registration_hash: string; status_after: SiteRegistration["review_status"]; engine_version: string; content_hash: string; created_at: string;
};
export type SiteRegistrationReviewList = { items: SiteRegistrationReview[]; total: number; offset: number; limit: number };
export type ReferenceVertices = {
  model_version_id: string; snapshot_id: string; snapshot_hash: string; ifc_source_hash: string; viewer_hash: string;
  element_id: string; element_key: string; total: number; offset: number; limit: number;
  items: { vertex_index: number; world_point_m: number[] }[];
};
