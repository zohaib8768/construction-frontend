"use client";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { FormError } from "@/components/form-error";

export function SiteRegistrationReviewForm({ projectId, registrationId, latestReviewId, unsupportedCount }: { projectId: string; registrationId: string; latestReviewId: string | null; unsupportedCount: number }) {
  const router = useRouter(); const [decision, setDecision] = useState(""); const [comment, setComment] = useState(""); const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false); const [stale, setStale] = useState(false); const [error, setError] = useState(""); const [refreshing, startRefresh] = useTransition();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (stale) throw new Error("Refresh registration reviews before submitting again.");
      if (!["comment", "verify", "reject"].includes(decision) || !comment.trim()) throw new Error("Choose a review decision and enter a comment.");
      if (decision === "verify" && (unsupportedCount > 0 || !confirmed)) throw new Error("Verification requires all reference points to be supported and explicit human confirmation.");
      const review = await api<{ id: string }>(`/projects/${projectId}/site-registrations/${registrationId}/reviews/`, { method: "POST", body: JSON.stringify({ decision, comment: comment.trim(), expected_review_id: latestReviewId, confirm_review: decision === "verify" && confirmed }) });
      setDecision(""); setComment(""); setConfirmed(false); setStale(false); router.push(`/projects/${projectId}/site-registrations?registration=${registrationId}&review=${review.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to append the registration review."); if (err instanceof ApiError && err.status === 409) { setStale(true); setConfirmed(false); } }
    finally { setBusy(false); }
  }
  function refresh() { setError(""); setStale(false); setConfirmed(false); startRefresh(() => { router.push(`/projects/${projectId}/site-registrations?registration=${registrationId}`); router.refresh(); }); }
  return <form className="panel site-registration-review-form" aria-label="Review supplied calibration registration" onSubmit={submit}><h2>Append a registration review</h2><p>Verification records human review of the frozen supplied calibration and point evidence. There is no automatic accuracy threshold, pose estimation or construction-progress conclusion.</p><p>Expected latest review: {latestReviewId ?? "No previous review"}.</p>
    {unsupportedCount > 0 && <p className="notice">Verification is blocked: {unsupportedCount} reference points are outside the image or behind the camera. Comments and rejection remain available. Correct inputs require a new immutable registration.</p>}
    <label>Registration review decision<select required value={decision} disabled={busy || refreshing} onChange={event => { setDecision(event.target.value); setConfirmed(false); }}><option value="">Choose a review decision</option><option value="comment">Comment</option><option value="verify" disabled={unsupportedCount > 0}>Verify supplied calibration evidence</option><option value="reject">Reject supplied calibration evidence</option></select></label>
    <label>Registration review comment<textarea required maxLength={2000} rows={4} value={comment} disabled={busy || refreshing} onChange={event => setComment(event.target.value)} /></label>
    {decision === "verify" && <label className="scope-confirm"><input type="checkbox" required checked={confirmed} disabled={busy || refreshing} onChange={event => setConfirmed(event.target.checked)} />I reviewed the supplied calibration, source hashes and all point residuals; verification is human review and does not establish real-world accuracy.</label>}
    <FormError id="registration-review-error" message={error} />{stale && <p role="status">The review chain changed or verification is blocked. Refresh registration reviews before trying again. Your comment stays; verification needs a fresh confirmation.</p>}
    <div className="concept-actions"><button disabled={busy || refreshing || stale || !decision || !comment.trim() || (decision === "verify" && (unsupportedCount > 0 || !confirmed))}>{busy ? "Appending registration review…" : "Append registration review"}</button><button type="button" className="secondary" disabled={busy || refreshing} onClick={refresh}>{refreshing ? "Refreshing registration reviews…" : "Refresh registration reviews"}</button></div>
  </form>;
}
