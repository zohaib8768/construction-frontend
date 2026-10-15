"use client";
import { useState } from "react";
import type { SiteRegistration } from "@/lib/site-registration-types";

export function SiteRegistrationOverlay({ registration, preview = false }: { registration: Pick<SiteRegistration, "project_id" | "observation_id" | "provenance" | "result">; preview?: boolean }) {
  const [failed, setFailed] = useState(false); const { image_width: width, image_height: height } = registration.provenance;
  return <figure className="registration-overlay-figure"><div className="registration-overlay">
    {/* Private evidence must use the authenticated local proxy directly, without an image optimizer or remote cache. */}
    {!failed && <><img src={`/api/v1/projects/${registration.project_id}/site-observations/${registration.observation_id}/photo/preview/`} width={width} height={height} alt={preview ? "Sanitized source photo for estimated camera preview" : "Sanitized source photo for supplied calibration overlay"} onError={() => setFailed(true)} /><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={preview ? "Unsaved estimated camera point overlay" : "Saved calibration point overlay"}><title>{preview ? "Unsaved estimated projections and manually observed reference points" : "Saved projected and manually observed reference points"}</title>{registration.result.points.map((point, index) => <g key={point.label}>
      {point.projected_pixel && <><line x1={point.observed_pixel[0]} y1={point.observed_pixel[1]} x2={point.projected_pixel[0]} y2={point.projected_pixel[1]} stroke="#fff" strokeWidth="0.6" /><circle data-testid={`registration-projected-${index}`} cx={point.projected_pixel[0]} cy={point.projected_pixel[1]} r="2" fill="#175fd0" stroke="white" strokeWidth="0.4" /></>}
      <g transform={`translate(${point.observed_pixel[0]} ${point.observed_pixel[1]})`}><path d="M -2 -2 L 2 2 M -2 2 L 2 -2" stroke="#ff9a00" strokeWidth="1" /><text x="3" y="-3" fontSize="3" fill="#fff" stroke="#111" strokeWidth="0.1">{index + 1}</text></g>
    </g>)}</svg></>}
    {failed && <p role="alert" className="error">The private preview could not load. Refresh to retry. {preview ? "Exact preview points and residuals remain in the table below." : "Exact saved points and residuals remain in the table below."}</p>}
  </div><figcaption>Blue circles: server-projected points. Orange crosses: supplied observed pixels. White lines connect each pair. Numbers refer to table rows. Off-image projections are clipped; behind-camera points have no projection. {preview ? "These unsaved residuals use the same points that fitted the camera; they do not establish real-world accuracy." : "The table contains the authoritative saved values."}</figcaption></figure>;
}
