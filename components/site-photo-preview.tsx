"use client";
import { useState } from "react";
import type { SiteObservation } from "@/lib/site-observation-types";

export function SitePhotoPreview({ observation }: { observation: SiteObservation }) {
  const [failed, setFailed] = useState(false);
  const path = `/api/v1/projects/${observation.project_id}/site-observations/${observation.id}/photo/preview/`;
  return <figure className="site-photo-preview">
    {/* A plain image preserves the authenticated, no-store local proxy request. A remote image optimizer must not fetch or cache private evidence. */}
    {!failed && <img src={path} width={observation.photo.width} height={observation.photo.height} alt={`Sanitized photo preview for observation ${observation.ordinal}: ${observation.location}`} onError={() => setFailed(true)} />}
    {failed && <p role="alert" className="error">The private preview could not be loaded. Refresh this page to retry; check your access and local file storage if it still fails.</p>}
    <figcaption>Server-sanitized PNG preview · {observation.photo.width} × {observation.photo.height} pixels. Source metadata is stripped from this preview. No visual analysis is performed.</figcaption>
  </figure>;
}
