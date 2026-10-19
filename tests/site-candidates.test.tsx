import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { SiteCandidateReview } from "@/components/site-candidate-review";
import type { SiteCandidatePreview } from "@/lib/site-candidate-types";
import type { IfcModel } from "@/lib/ifc-types";
import type { SiteObservation } from "@/lib/site-observation-types";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
beforeEach(() => vi.resetAllMocks());
const photo = { id: "photo", content_hash: "photo-hash", photo: { width: 96, height: 64 } } as SiteObservation;
const model = { id: "model", snapshot: { content_hash: "snapshot-hash", elements: [{ id: "element", element_type: "IfcColumn", name: "Native column", key: "ifc:71" }] } } as IfcModel;
const result: SiteCandidatePreview = {
  engine_version: "sitetwin-candidate-review/1.0.0", observation_id: "photo", model_version_id: "model",
  calibration: {} as SiteCandidatePreview["calibration"], provenance: {} as SiteCandidatePreview["provenance"],
  candidates: [{ element_id: "element", ifc_class: "IfcColumn", geometry_status: "sampled_visible", sampled_count: 8, visible_sample_count: 4, projected_bounds_px: [20, 10, 40, 50], assessment: "uncertain" }],
  provider: { provider: "openai", model: "configured-small-model", prompt_version: "sitetwin-appearance/1.0.0", options: {}, input_tokens: 50, output_tokens: 10, duration_ms: 200 },
  thumbnail_hash: "thumbnail-hash", thumbnail_width: 96, thumbnail_height: 64, persisted: false, review_status: "needs_review", limitations: ["Synthetic fixture; identity and real-site accuracy unverified."],
};
function fill(consent = true) {
  const select = screen.getByLabelText("Candidate IFC elements") as HTMLSelectElement;
  select.options[0].selected = true; fireEvent.change(select);
  for (const [label, value] of Object.entries({
    "Candidate focal length fx (px)": "40", "Candidate focal length fy (px)": "40", "Candidate principal point u (px)": "48", "Candidate principal point v (px)": "32",
    "Candidate rotation matrix (JSON)": "[[1,0,0],[0,1,0],[0,0,1]]", "Candidate translation in metres (JSON)": "[0,0,4]", "Candidate camera source and limitations": "Synthetic camera for explicit first-photo review",
  })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByLabelText(/I confirm this camera/));
  if (consent) fireEvent.click(screen.getByLabelText(/I authorize OpenAI/));
}
function submit() { fireEvent.submit(screen.getByRole("form", { name: "Review photo candidates" })); }

test("never calls a provider on mount; explains the exact image disclosure", () => {
  render(<SiteCandidateReview projectId="project" observation={photo} model={model} />);
  expect(api).not.toHaveBeenCalled(); expect(screen.getByText(/metadata-free PNG thumbnail/)).toHaveTextContent("512 × 512");
  expect(screen.getByLabelText(/I authorize OpenAI/)).not.toBeChecked();
});
test("explicit image consent is required before sending a request", async () => {
  render(<SiteCandidateReview projectId="project" observation={photo} model={model} />); fill(false); submit();
  expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that OpenAI may receive"); expect(api).not.toHaveBeenCalled();
});
test("first-photo review sends only supplied camera and selected IDs; no observed points, save or approval", async () => {
  api.mockResolvedValue(result); render(<SiteCandidateReview projectId="project" observation={photo} model={model} />); fill(); submit();
  expect(await screen.findByRole("region", { name: "Unsaved photo candidate review" })).toHaveTextContent("Not saved");
  expect(api).toHaveBeenCalledTimes(1);
  const [path, options] = api.mock.calls[0]; const payload = JSON.parse(options.body);
  expect(path).toBe("/projects/project/site-registrations/review-candidates/");
  expect(payload.element_ids).toEqual(["element"]); expect(payload.confirm_hosted_image_transfer).toBe(true);
  expect(payload).not.toHaveProperty("points"); expect(payload).not.toHaveProperty("name");
  expect(screen.getByRole("link", { name: /Inspect IfcColumn native vertices/ })).toHaveAttribute("href", "/projects/project/site-registrations?observation=photo&model=model&element=element");
  expect(screen.getByText("Uncertain; inspect manually")).toBeInTheDocument(); expect(screen.queryByRole("button", { name: /approve|save|use candidate/i })).not.toBeInTheDocument();
});
test.each(["Candidate focal length fx (px)", "Candidate camera source and limitations"])("editing %s clears results and cancels a pending request", async label => {
  let resolve!: (value: SiteCandidatePreview) => void;
  api.mockImplementation(() => new Promise<SiteCandidatePreview>(done => { resolve = done; }));
  render(<SiteCandidateReview projectId="project" observation={photo} model={model} />); fill(); submit();
  const signal = api.mock.calls[0][1].signal as AbortSignal;
  fireEvent.change(screen.getByLabelText(label), { target: { value: "17" } }); expect(signal.aborted).toBe(true);
  await act(async () => resolve(result)); expect(screen.queryByRole("region", { name: "Unsaved photo candidate review" })).not.toBeInTheDocument();
});
test("source changes invalidate pending results and renew image consent", async () => {
  let resolve!: (value: SiteCandidatePreview) => void;
  api.mockImplementation(() => new Promise<SiteCandidatePreview>(done => { resolve = done; }));
  const view = render(<SiteCandidateReview projectId="project" observation={photo} model={model} />); fill(); submit();
  const signal = api.mock.calls[0][1].signal as AbortSignal;
  view.rerender(<SiteCandidateReview projectId="project" observation={{ ...photo, id: "new-photo" }} model={model} />);
  expect(signal.aborted).toBe(true); expect(screen.getByLabelText(/I authorize OpenAI/)).not.toBeChecked();
  await act(async () => resolve(result)); expect(screen.queryByRole("region", { name: "Unsaved photo candidate review" })).not.toBeInTheDocument();
});
test("provider failure preserves inputs without a result or fallback", async () => {
  api.mockRejectedValue(new Error("Configured local text model is unsupported"));
  render(<SiteCandidateReview projectId="project" observation={photo} model={model} />); fill(); submit();
  expect(await screen.findByRole("alert")).toHaveTextContent("unsupported"); expect(api).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Candidate focal length fx (px)")).toHaveValue("40");
  expect(screen.queryByRole("region", { name: "Unsaved photo candidate review" })).not.toBeInTheDocument();
});
test("compatible appearance never presents verified identity and geometry-only abstention says no image sent", async () => {
  api.mockResolvedValue({ ...result, provider: null, thumbnail_hash: null, candidates: [{ ...result.candidates[0], assessment: "appearance_consistent" }] });
  render(<SiteCandidateReview projectId="project" observation={photo} model={model} />); fill(); submit();
  await waitFor(() => expect(screen.getByText("Appearance compatible; identity unverified")).toBeInTheDocument());
  expect(screen.getByText(/No image sent:/)).toBeInTheDocument();
});
