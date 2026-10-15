import Link from "next/link";
import { serverApi } from "@/lib/server";
import { RevisionForm } from "@/components/revision-form";
import { RevisionResults } from "@/components/revision-results";
import { RevisionReviewForm } from "@/components/revision-review-form";
import { RevisionReportLinks, RevisionReviewRecord } from "@/components/revision-review";
import type { Project } from "@/lib/types";
import type { IfcModel, IfcModelSummary } from "@/lib/ifc-types";
import type { VersionPage } from "@/lib/scheduling-types";
import type { RevisionComparison, RevisionList, RevisionReview, RevisionReviewList } from "@/lib/revision-types";

export default async function RevisionsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams;
  const project = await serverApi<Project>(`/projects/${id}/`);
  const page = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0)));
  const [comparisons, models] = await Promise.all([
    serverApi<RevisionList>(`/projects/${id}/ifc-comparisons/?offset=${page("cp") * 20}&limit=20`),
    serverApi<VersionPage<IfcModelSummary>>(`/projects/${id}/ifc-models/?offset=${page("mp") * 20}&limit=20`),
  ]);
  const comparisonId = query.comparison || comparisons.items[0]?.id;
  const comparison = comparisonId ? await serverApi<RevisionComparison>(`/projects/${id}/ifc-comparisons/${encodeURIComponent(comparisonId)}/`) : null;
  const canCreate = ["admin", "manager", "editor"].includes(project.role); const canReview = ["admin", "manager", "reviewer"].includes(project.role);
  const choices = [...models.items];
  if (canCreate) for (const modelId of [query.before, query.after]) if (modelId && !choices.some(model => model.id === modelId)) choices.push(await serverApi<IfcModel>(`/projects/${id}/ifc-models/${encodeURIComponent(modelId)}/`));
  const reviews = comparison ? await serverApi<RevisionReviewList>(`/projects/${id}/ifc-comparisons/${comparison.id}/reviews/?offset=${page("rp") * 50}&limit=50`) : null;
  const review = query.review && comparison ? reviews?.items.find(item => item.id === query.review) || await serverApi<RevisionReview>(`/projects/${id}/ifc-comparisons/${comparison.id}/reviews/${encodeURIComponent(query.review)}/`) : null;
  function href(changes: Record<string, string>) {
    const values = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]));
    for (const [key, value] of Object.entries(changes)) { if (value) values.set(key, value); else values.delete(key); }
    return `?${values}`;
  }
  function pagination(key: string, total: number, limit: number, label: string, ascending = false) {
    const current = page(key); const selected: Record<string, string> = comparison ? { comparison: comparison.id } : {};
    return (current > 0 || (current + 1) * limit < total) && <nav className="pagination" aria-label={`${label} pagination`}>{current > 0 && <Link href={href({ ...selected, [key]: String(current - 1) })}>{ascending ? "Earlier" : "Newer"} {label}</Link>}{(current + 1) * limit < total && <Link href={href({ ...selected, [key]: String(current + 1) })}>{ascending ? "Later" : "Older"} {label}</Link>}</nav>;
  }
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <div className="page-heading"><div><div className="eyebrow">IFC REVISION REVIEW</div><h1>{project.name}</h1><p>Frozen source comparisons and append-only human review</p></div><span className="badge">{comparisons.total} saved comparisons</span></div>
    {comparisons.total > 0 && <><nav className="version-history" aria-label="IFC comparison history">{comparisons.items.map(item => <Link key={item.id} href={href({ comparison: item.id, review: "", rp: "" })} aria-current={comparison?.id === item.id ? "page" : undefined}>Comparison {item.ordinal} · {item.name}</Link>)}</nav>{pagination("cp", comparisons.total, 20, "comparisons")}</>}
    {comparison ? <>
      <RevisionResults key={comparison.id} comparison={comparison} />
      <section className="panel revision-review-chain" aria-label="IFC review chain"><h2>Append-only review chain</h2><p>Current status: <strong data-testid="revision-review-status">{comparison.review_status.replaceAll("_", " ")}</strong>. Latest review: {comparison.latest_review_id ?? "No review yet"}.</p>
        {reviews && reviews.total > 0 ? <><nav className="version-history" aria-label="IFC review history">{reviews.items.map(item => <Link key={item.id} href={href({ comparison: comparison.id, review: item.id })} aria-current={review?.id === item.id ? "page" : undefined}>Review {item.ordinal} · {item.decision.replaceAll("_", " ")}</Link>)}</nav>{reviews.items.map(item => <RevisionReviewRecord key={item.id} review={item} />)}{pagination("rp", reviews.total, 50, "reviews", true)}</> : <p>No review records yet. This comparison has not been approved.</p>}
        {review && !reviews?.items.some(item => item.id === review.id) && <><h2>Selected historical review</h2><RevisionReviewRecord review={review} /></>}
      </section>
      <RevisionReportLinks comparison={comparison} review={review} />
      {canReview ? <RevisionReviewForm key={comparison.id} projectId={id} comparisonId={comparison.id} latestReviewId={comparison.latest_review_id} approvalBlockers={comparison.result.approval_blockers} /> : <p className="notice">Reviewers, managers and administrators can append a review. Your current role can inspect the frozen comparison and reports.</p>}
    </> : <p className="notice">No IFC comparison yet. A project editor must select two imported versions and save a comparison before human review.</p>}
    {canCreate && <RevisionForm key={`${query.before ?? ""}-${query.after ?? ""}-${page("mp")}`} projectId={id} models={choices} beforeId={query.before} afterId={query.after} />}
    <section className="panel"><h2>Imported source versions</h2><p>Compare only saved IFC imports. Corrected identity or missing source data requires another import and comparison.</p><Link href={`/projects/${id}/ifc`}>Open IFC models</Link>{pagination("mp", models.total, 20, "IFC versions")}</section>
  </>;
}
