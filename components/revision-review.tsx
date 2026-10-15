import type { RevisionComparison, RevisionReview } from "@/lib/revision-types";

export function RevisionReviewRecord({ review }: { review: RevisionReview }) {
  return <article className="revision-review-record" id={`review-${review.id}`} data-testid={`revision-review-${review.id}`}>
    <div className="section-title"><h3>Review {review.ordinal} · {review.decision.replaceAll("_", " ")}</h3><span className="badge">{review.status_after.replaceAll("_", " ")}</span></div>
    <p>{review.actor_email} · {review.actor_role} · {review.created_at}</p><p className="revision-comment">{review.comment}</p>
    <details className="concept-provenance"><summary>Frozen review chain evidence</summary><p>Record: {review.id}<br />Actor: {review.actor_id}<br />Comparison hash: {review.comparison_hash}<br />Previous review: {review.previous_review_id ?? "First record"}<br />Previous hash: {review.previous_review_hash ?? "No previous record"}<br />Review hash: {review.content_hash}<br />Approval confirmation: {review.confirm_review ? "Explicitly confirmed" : "Not an approval confirmation"}<br />Report version: {review.report_version}</p></details>
  </article>;
}

export function RevisionReportLinks({ comparison, review }: { comparison: RevisionComparison; review: RevisionReview | null }) {
  const report = `/api/v1/projects/${comparison.project_id}/ifc-comparisons/${comparison.id}/report/`;
  return <section className="panel revision-report-links"><h2>Reproducible review reports</h2>
    <p>Comparison-only reports contain the frozen comparison. Choose a review record to export the immutable chain through that record.</p>
    <div className="concept-actions"><a className="button secondary" href={`${report}?format=html`}>Download comparison HTML</a><a href={`${report}?format=json`}>Download comparison JSON</a></div>
    {review && <><p>Selected review {review.ordinal}: {review.id}. Later reviews are excluded from these selected-chain reports.</p><div className="concept-actions"><a className="button secondary" href={`${report}?format=html&review_id=${review.id}`}>Download selected review HTML</a><a href={`${report}?format=json&review_id=${review.id}`}>Download selected review JSON</a></div></>}
  </section>;
}
