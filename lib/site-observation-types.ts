export type SiteObservationStatus = "needs_review" | "verified" | "rejected";
export type SitePhoto = {
  source_filename: string; source_media_type: "image/jpeg" | "image/png"; source_size_bytes: number; source_hash: string;
  preview_media_type: "image/png"; preview_size_bytes: number; preview_hash: string; width: number; height: number; orientation_applied: boolean;
};
export type SiteObservation = {
  id: string; project_id: string; ordinal: number; observed_at: string; location: string; description: string; is_demo_data: boolean;
  actor_id: string; actor_email: string; actor_role: string; created_at: string; content_hash: string; engine_version: string;
  photo: SitePhoto; review_status: SiteObservationStatus; latest_review_id: string | null;
};
export type SiteObservationList = { items: SiteObservation[]; total: number; offset: number; limit: number };
export type SiteObservationReview = {
  id: string; project_id: string; observation_id: string; ordinal: number; decision: "comment" | "verify" | "reject"; comment: string; confirm_review: boolean;
  actor_id: string; actor_email: string; actor_role: string; created_at: string; status_after: SiteObservationStatus;
  previous_review_id: string | null; previous_review_hash: string | null; observation_hash: string; engine_version: string; content_hash: string;
};
export type SiteObservationReviewList = { items: SiteObservationReview[]; total: number; offset: number; limit: number };
