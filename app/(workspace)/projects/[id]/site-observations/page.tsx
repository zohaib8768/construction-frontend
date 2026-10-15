import Link from "next/link";
import { serverApi } from "@/lib/server";
import type { Project } from "@/lib/types";
import type { SiteObservation, SiteObservationList, SiteObservationReview, SiteObservationReviewList } from "@/lib/site-observation-types";
import { SiteObservationForm } from "@/components/site-observation-form";
import { SiteObservationRecord, SiteObservationReviewRecord } from "@/components/site-observation-record";
import { SiteObservationReviewForm } from "@/components/site-observation-review-form";

export default async function SiteObservationsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const query = await searchParams;
  const project = await serverApi<Project>(`/projects/${id}/`);
  const page = (key: string) => Math.floor(Math.max(0, Math.min(100000, Number(query[key]) || 0)));
  const observations = await serverApi<SiteObservationList>(`/projects/${id}/site-observations/?offset=${page("op") * 20}&limit=20`);
  const observationId = query.observation || observations.items[0]?.id;
  const observation = observationId ? await serverApi<SiteObservation>(`/projects/${id}/site-observations/${encodeURIComponent(observationId)}/`) : null;
  const reviews = observation ? await serverApi<SiteObservationReviewList>(`/projects/${id}/site-observations/${observation.id}/reviews/?offset=${page("rp") * 50}&limit=50`) : null;
  const historicalReview = query.review && observation ? reviews?.items.find(item => item.id === query.review) || await serverApi<SiteObservationReview>(`/projects/${id}/site-observations/${observation.id}/reviews/${encodeURIComponent(query.review)}/`) : null;
  const canCreate = ["admin", "manager", "editor"].includes(project.role); const canReview = ["admin", "manager", "reviewer"].includes(project.role);
  function href(changes: Record<string, string>) {
    const values = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]));
    for (const [key, value] of Object.entries(changes)) { if (value) values.set(key, value); else values.delete(key); }
    return `?${values}`;
  }
  function pagination(key: string, total: number, limit: number, label: string, ascending = false) {
    const current = page(key); const selected: Record<string, string> = observation ? { observation: observation.id } : {};
    return (current > 0 || (current + 1) * limit < total) && <nav className="pagination" aria-label={`${label} pagination`}>{current > 0 && <Link href={href({ ...selected, [key]: String(current - 1) })}>{ascending ? "Earlier" : "Newer"} {label}</Link>}{(current + 1) * limit < total && <Link href={href({ ...selected, [key]: String(current + 1) })}>{ascending ? "Later" : "Older"} {label}</Link>}</nav>;
  }
  return <>
    <Link href={`/projects/${id}/overview`} className="back-link">← Project overview</Link>
    <Link href={`/projects/${id}/site-registrations${observation ? `?observation=${observation.id}` : ""}`} className="back-link">Open supplied-calibration registration</Link>
    <div className="page-heading"><div><div className="eyebrow">SITETWIN · MANUAL PHOTO EVIDENCE</div><h1>Site observations</h1><p>{project.name} · Private photos and append-only human review</p></div><span className="badge">{observations.total} saved observations</span></div>
    <p className="notice">This workflow records manual observations only. No computer vision, automatic progress measurement, model registration or cost/schedule updates are performed. Human verification is an evidence review, not engineering certification.</p>
    {observations.total > 0 && <><nav className="version-history" aria-label="Site observation history">{observations.items.map(item => <Link key={item.id} href={href({ observation: item.id, review: "", rp: "" })} aria-current={observation?.id === item.id ? "page" : undefined}>Observation {item.ordinal} · {item.location}{item.is_demo_data ? " · Demo" : ""}</Link>)}</nav>{pagination("op", observations.total, 20, "observations")}</>}
    {observation ? <>
      <SiteObservationRecord key={`record-${observation.id}`} observation={observation} />
      <section className="panel site-review-chain" aria-label="Observation review chain"><h2>Append-only observation review chain</h2><p>Latest review: <span className="site-hash">{observation.latest_review_id ?? "No review yet"}</span>. Historical records below retain their original status; the observation panel shows the current status.</p>
        {reviews && reviews.total > 0 ? <><nav className="version-history" aria-label="Observation review history">{reviews.items.map(item => <Link key={item.id} href={href({ observation: observation.id, review: item.id })} aria-current={historicalReview?.id === item.id ? "page" : undefined}>Review {item.ordinal} · {item.decision}</Link>)}</nav>{reviews.items.map(item => <SiteObservationReviewRecord key={item.id} review={item} selected={historicalReview?.id === item.id} />)}{pagination("rp", reviews.total, 50, "observation reviews", true)}</> : <p>No human review has been recorded.</p>}
        {historicalReview && !reviews?.items.some(item => item.id === historicalReview.id) && <SiteObservationReviewRecord review={historicalReview} selected />}
      </section>
      {canReview ? <SiteObservationReviewForm key={`review-form-${observation.id}`} projectId={id} observationId={observation.id} latestReviewId={observation.latest_review_id} /> : <p className="notice">Reviewers, managers and administrators can append a human review. Your role can inspect this evidence and its review chain.</p>}
    </> : <p className="notice">No photo observations yet. An editor, manager or administrator can explicitly upload a permitted photo and record a manual observation.</p>}
    {canCreate ? <SiteObservationForm projectId={id} /> : <p className="notice">Editors, managers and administrators can save new photo observations. Your role has read access to saved project evidence.</p>}
  </>;
}
