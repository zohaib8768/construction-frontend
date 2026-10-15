import type { SiteObservation, SiteObservationReview } from "@/lib/site-observation-types";
import { SitePhotoPreview } from "@/components/site-photo-preview";

export function SiteObservationRecord({ observation }: { observation: SiteObservation }) {
  return <section className="panel site-observation-record" aria-label="Saved manual observation" data-testid={`site-observation-${observation.id}`}>
    <div className="section-title"><h2>Observation {observation.ordinal}</h2><span className="badge">{observation.is_demo_data ? "Demonstration / test data" : "User-supplied project photo"}</span></div>
    <p><strong>Manual, human-entered evidence.</strong> Current review status: <strong data-testid="site-observation-status">{observation.review_status.replaceAll("_", " ")}</strong>.</p>
    <p>{observation.review_status === "verified" ? "Human-reviewed: verified by an authorized reviewer." : observation.review_status === "rejected" ? "Human-reviewed: rejected by an authorized reviewer." : "Awaiting human review; saving this record did not verify it."} Review records identify the actor and exact frozen evidence.</p>
    <div className="site-observation-layout"><div><SitePhotoPreview key={observation.id} observation={observation} /><a className="button secondary" href={`/api/v1/projects/${observation.project_id}/site-observations/${observation.id}/photo/source/`} download>Download private original photo</a><p>The original may retain EXIF/GPS metadata and has not been antivirus-scanned. Only authorized project members can access either image.</p></div>
      <div><h3>Declared observation</h3><dl className="details"><div><dt>Capture timestamp</dt><dd><time dateTime={observation.observed_at}>{observation.observed_at}</time></dd></div><div><dt>Location</dt><dd>{observation.location}</dd></div><div><dt>Recorded by</dt><dd>{observation.actor_email} · {observation.actor_role}</dd></div><div><dt>Recorded at</dt><dd><time dateTime={observation.created_at}>{observation.created_at}</time></dd></div></dl><h3>Manual description</h3><p className="site-manual-text">{observation.description}</p><p>Capture time and location were declared by the uploader, not inferred from image metadata. This evidence contains no automatic progress, visual detections, geometry alignment, cost or schedule calculations.</p></div>
    </div>
    <details className="site-provenance"><summary>Exact photo and observation provenance</summary><dl className="details">
      <div><dt>Observation ID</dt><dd>{observation.id}</dd></div><div><dt>Project ID</dt><dd>{observation.project_id}</dd></div><div><dt>Uploader ID</dt><dd>{observation.actor_id}</dd></div><div><dt>Observation SHA-256</dt><dd>{observation.content_hash}</dd></div><div><dt>Engine version</dt><dd>{observation.engine_version}</dd></div>
      <div><dt>Original filename</dt><dd>{observation.photo.source_filename}</dd></div><div><dt>Original media type</dt><dd>{observation.photo.source_media_type}</dd></div><div><dt>Original size</dt><dd>{observation.photo.source_size_bytes} bytes</dd></div><div><dt>Original SHA-256</dt><dd data-testid="site-photo-source-hash">{observation.photo.source_hash}</dd></div>
      <div><dt>Preview media type</dt><dd>{observation.photo.preview_media_type}</dd></div><div><dt>Preview size</dt><dd>{observation.photo.preview_size_bytes} bytes</dd></div><div><dt>Preview SHA-256</dt><dd>{observation.photo.preview_hash}</dd></div><div><dt>Source orientation applied</dt><dd>{observation.photo.orientation_applied ? "Yes" : "No"}</dd></div>
    </dl></details>
  </section>;
}

export function SiteObservationReviewRecord({ review, selected = false }: { review: SiteObservationReview; selected?: boolean }) {
  return <article className="site-review-record" aria-label={`Observation review ${review.ordinal}`} data-testid={`site-review-${review.id}`} id={`site-review-${review.id}`}>
    <h3>Review {review.ordinal} · {review.decision}{selected && " · Selected historical record"}</h3><p>{review.actor_email} · {review.actor_role} · <time dateTime={review.created_at}>{review.created_at}</time></p>
    <p>Status after this record: <strong>{review.status_after.replaceAll("_", " ")}</strong>. Explicit verification confirmation: {review.confirm_review ? "Yes" : "No"}.</p><p className="site-manual-text">{review.comment}</p>
    <details className="site-provenance"><summary>Exact review provenance</summary><dl className="details"><div><dt>Review ID</dt><dd>{review.id}</dd></div><div><dt>Reviewer ID</dt><dd>{review.actor_id}</dd></div><div><dt>Observation ID</dt><dd>{review.observation_id}</dd></div><div><dt>Observation SHA-256</dt><dd>{review.observation_hash}</dd></div><div><dt>Previous review ID</dt><dd>{review.previous_review_id ?? "No previous review"}</dd></div><div><dt>Previous review SHA-256</dt><dd>{review.previous_review_hash ?? "No previous review"}</dd></div><div><dt>Review SHA-256</dt><dd>{review.content_hash}</dd></div><div><dt>Engine version</dt><dd>{review.engine_version}</dd></div></dl></details>
  </article>;
}
