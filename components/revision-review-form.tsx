"use client";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";

export function RevisionReviewForm({ projectId, comparisonId, latestReviewId, approvalBlockers }: {
  projectId: string; comparisonId: string; latestReviewId: string | null; approvalBlockers: string[];
}) {
  const router = useRouter(); const [decision, setDecision] = useState(""); const [comment, setComment] = useState("");
  const [confirmed, setConfirmed] = useState(false); const [busy, setBusy] = useState(false); const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState(""); const [stale, setStale] = useState(false);
  const canApprove = approvalBlockers.length === 0;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      if (!["comment", "request_changes", "approve"].includes(decision)) throw new Error("Choose a review decision.");
      if (decision === "approve" && (!canApprove || !confirmed)) throw new Error("Approval requires an unambiguous comparison and explicit review confirmation.");
      const review = await api<{ id: string }>(`/projects/${projectId}/ifc-comparisons/${comparisonId}/reviews/`, {
        method: "POST", body: JSON.stringify({ decision, comment: comment.trim(), expected_review_id: latestReviewId, confirm_review: decision === "approve" && confirmed }),
      });
      setConfirmed(false); setDecision(""); setComment(""); setStale(false);
      router.push(`/projects/${projectId}/revisions?comparison=${comparisonId}&review=${review.id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to append this review. Please try again."); if (err instanceof ApiError && err.status === 409) setStale(true); }
    finally { setBusy(false); }
  }
  function refresh() { setError(""); setStale(false); setConfirmed(false); startRefresh(() => router.refresh()); }
  return <form className="panel revision-review-form" aria-label="Review IFC comparison" onSubmit={submit}>
    <h2>Append a review</h2><p>Each submission creates an immutable record. Comments retain the current decision status. Approval records a review of this frozen comparison; models, estimates and schedules remain separate.</p>
    <p>Expected latest review: {latestReviewId ?? "No previous review"}.</p>
    {approvalBlockers.length > 0 && <p className="notice" data-testid="revision-approval-blocked">Approval is blocked by {approvalBlockers.join(" and ")} entries. Resolve source identity in a new import and comparison; manual element matching is unavailable.</p>}
    <label>Review decision<select name="decision" required value={decision} disabled={busy || refreshing} onChange={event => { setDecision(event.target.value); setConfirmed(false); }}><option value="">Choose a review decision</option><option value="comment">Comment</option><option value="request_changes">Request changes</option><option value="approve" disabled={!canApprove}>Approve frozen comparison</option></select></label>
    <label>Review comment<textarea name="comment" required maxLength={2000} rows={5} value={comment} disabled={busy || refreshing} onChange={event => setComment(event.target.value)} /></label>
    {decision === "approve" && <label className="scope-confirm"><input name="confirm_review" type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I reviewed the frozen comparison and understand that approval does not change models, costs or schedules.</label>}
    {error && <p role="alert" className="error">{error}</p>}
    {stale && <p role="status">Refresh the review chain before submitting again. Your comment stays in the form; approval needs a fresh confirmation.</p>}
    <div className="concept-actions"><button disabled={busy || refreshing || stale || !decision || (decision === "approve" && (!canApprove || !confirmed))}>{busy ? "Appending review…" : "Append review"}</button>
      <button type="button" className="secondary" disabled={busy || refreshing} onClick={refresh}>{refreshing ? "Refreshing review chain…" : "Refresh review chain"}</button></div>
  </form>;
}
