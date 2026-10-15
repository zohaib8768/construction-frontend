"use client";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { FormError } from "@/components/form-error";

export function SiteObservationReviewForm({ projectId, observationId, latestReviewId }: { projectId: string; observationId: string; latestReviewId: string | null }) {
  const router = useRouter(); const [decision, setDecision] = useState(""); const [comment, setComment] = useState("");
  const [confirmed, setConfirmed] = useState(false); const [busy, setBusy] = useState(false); const [stale, setStale] = useState(false); const [error, setError] = useState(""); const [refreshing, startRefresh] = useTransition();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      if (stale) throw new Error("Refresh observation reviews before submitting again.");
      if (!["comment", "verify", "reject"].includes(decision) || !comment.trim()) throw new Error("Choose a review decision and enter a comment.");
      if (decision === "verify" && !confirmed) throw new Error("Verification requires explicit confirmation that you reviewed the photo and manual observation.");
      const review = await api<{ id: string }>(`/projects/${projectId}/site-observations/${observationId}/reviews/`, { method: "POST", body: JSON.stringify({ decision, comment: comment.trim(), expected_review_id: latestReviewId, confirm_review: decision === "verify" && confirmed }) });
      setDecision(""); setComment(""); setConfirmed(false); setStale(false);
      router.push(`/projects/${projectId}/site-observations?observation=${observationId}&review=${review.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to append this observation review."); if (err instanceof ApiError && err.status === 409) { setStale(true); setConfirmed(false); } }
    finally { setBusy(false); }
  }
  function refresh() { setError(""); setStale(false); setConfirmed(false); startRefresh(() => router.refresh()); }
  return <form className="panel site-observation-review-form" aria-label="Review manual site observation" onSubmit={submit}>
    <h2>Append a human review</h2><p>Each decision is immutable and records the reviewer, time and frozen observation hash. A comment retains the current status. Verification records human review of this evidence; it does not certify engineering safety or calculate construction progress.</p>
    <p>Expected latest review: <span className="site-hash">{latestReviewId ?? "No previous review"}</span>.</p>
    <label>Observation review decision<select required value={decision} disabled={busy || refreshing} onChange={event => { setDecision(event.target.value); setConfirmed(false); }}><option value="">Choose a review decision</option><option value="comment">Comment</option><option value="verify">Verify manual observation</option><option value="reject">Reject manual observation</option></select></label>
    <label>Observation review comment<textarea required maxLength={2000} rows={5} value={comment} disabled={busy || refreshing} onChange={event => setComment(event.target.value)} /></label>
    {decision === "verify" && <label className="scope-confirm"><input type="checkbox" required checked={confirmed} disabled={busy || refreshing} onChange={event => setConfirmed(event.target.checked)} />I reviewed the stored photo, provenance and manual observation, and explicitly confirm this human verification.</label>}
    <FormError id="site-review-error" message={error} />
    {stale && <p role="status">Another review changed this chain. Refresh observation reviews before submitting again. Your comment is preserved; verification requires a fresh confirmation.</p>}
    <div className="concept-actions"><button disabled={busy || refreshing || stale || !decision || !comment.trim() || (decision === "verify" && !confirmed)}>{busy ? "Appending observation review…" : "Append observation review"}</button><button type="button" className="secondary" disabled={busy || refreshing} onClick={refresh}>{refreshing ? "Refreshing observation reviews…" : "Refresh observation reviews"}</button></div>
  </form>;
}
