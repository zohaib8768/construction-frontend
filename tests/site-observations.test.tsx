import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import SiteObservationsPage from "@/app/(workspace)/projects/[id]/site-observations/page";
import { SiteObservationForm } from "@/components/site-observation-form";
import { SiteObservationReviewForm } from "@/components/site-observation-review-form";
import { SiteObservationRecord, SiteObservationReviewRecord } from "@/components/site-observation-record";
import { SitePhotoPreview } from "@/components/site-photo-preview";
import { ApiError } from "@/lib/api";
import type { SiteObservation, SiteObservationReview } from "@/lib/site-observation-types";

const { api, serverApi, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), serverApi: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/api")>(), api }));
vi.mock("@/lib/server", () => ({ serverApi }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => vi.resetAllMocks());

const observation: SiteObservation = {
  id: "observation", project_id: "project", ordinal: 1, observed_at: "2026-10-15T04:30:00Z", location: "Synthetic test grid, no site", description: "Manual <script>alert(1)</script> description; no progress claim.", is_demo_data: true,
  actor_id: "uploader", actor_email: "editor@example.test", actor_role: "editor", created_at: "2026-10-15T05:00:00Z", content_hash: "observation-sha256", engine_version: "sitetwin-photo/1.0.0", review_status: "needs_review", latest_review_id: null,
  photo: { source_filename: "synthetic.png", source_media_type: "image/png", source_size_bytes: 270, source_hash: "source-sha256", preview_media_type: "image/png", preview_size_bytes: 230, preview_hash: "preview-sha256", width: 96, height: 64, orientation_applied: false },
};
const review: SiteObservationReview = {
  id: "review", project_id: "project", observation_id: "observation", ordinal: 1, actor_id: "reviewer", actor_email: "reviewer@example.test", actor_role: "reviewer", decision: "verify", comment: "Manually reviewed the synthetic grid, no construction evidence.", confirm_review: true,
  previous_review_id: null, previous_review_hash: null, observation_hash: observation.content_hash, content_hash: "review-sha256", engine_version: "sitetwin-photo/1.0.0", created_at: "2026-10-15T06:00:00Z", status_after: "verified",
};
function fillUpload(file = new File(["synthetic test bytes"], "fixture.png", { type: "image/png" })) {
  fireEvent.change(screen.getByLabelText("Observation photo"), { target: { files: [file] } });
  fireEvent.change(screen.getByLabelText("Capture timestamp with timezone"), { target: { value: "2026-10-15T09:30:00+05:00" } });
  fireEvent.change(screen.getByLabelText("Photo location"), { target: { value: " Synthetic fixture location " } });
  fireEvent.change(screen.getByLabelText("Manual observation"), { target: { value: " Manually described synthetic image " } });
  fireEvent.change(screen.getByLabelText("Photo data classification"), { target: { value: "true" } });
  fireEvent.click(screen.getByRole("checkbox"));
}
function submitUpload() { fireEvent.submit(screen.getByRole("form", { name: "Record manual site observation" })); }

test("photo form requires explicit timestamp, location, description and classification with no inferred defaults", () => {
  render(<SiteObservationForm projectId="project" />);
  for (const label of ["Capture timestamp with timezone", "Photo location", "Manual observation", "Photo data classification"]) { expect(screen.getByLabelText(label)).toHaveValue(""); expect(screen.getByLabelText(label)).toBeRequired(); }
  expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByLabelText("Observation photo")).toHaveAttribute("accept", "image/jpeg,image/png,.jpg,.jpeg,.png");
  expect(screen.getByText(/No capture time, location or timezone is inferred/)).toBeInTheDocument(); expect(api).not.toHaveBeenCalled();
});

test.each(["true", "false"])("photo upload sends the actual file and exact explicit timestamp/classification %s", async classification => {
  api.mockResolvedValue(observation); render(<SiteObservationForm projectId="project" />); fillUpload();
  fireEvent.change(screen.getByLabelText("Photo data classification"), { target: { value: classification } }); submitUpload();
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/site-observations?observation=observation"));
  const [path, options] = api.mock.calls[0]; expect(path).toBe("/projects/project/site-observations/"); expect(options.method).toBe("POST"); expect(options.body).toBeInstanceOf(FormData);
  expect(JSON.parse(options.body.get("metadata"))).toEqual({ observed_at: "2026-10-15T09:30:00+05:00", location: "Synthetic fixture location", description: "Manually described synthetic image", is_demo_data: classification === "true" });
  expect(options.body.get("file")).toMatchObject({ name: "fixture.png", type: "image/png" }); expect(screen.getByLabelText("Photo data classification")).toHaveValue(""); expect(screen.getByRole("checkbox")).not.toBeChecked();
});

test("capture timestamp without timezone is actionable and preserves manually entered evidence", async () => {
  render(<SiteObservationForm projectId="project" />); fillUpload(); fireEvent.change(screen.getByLabelText("Capture timestamp with timezone"), { target: { value: "2026-10-15T09:30" } }); submitUpload();
  expect(await screen.findByRole("alert")).toHaveTextContent("explicit timezone"); expect(screen.getByRole("alert")).toHaveFocus(); expect(api).not.toHaveBeenCalled(); expect(screen.getByLabelText("Manual observation")).toHaveValue(" Manually described synthetic image "); expect(screen.getByRole("button", { name: "Save photo and manual observation" })).toBeEnabled();
});

test.each([
  [new File(["not a photo"], "fixture.svg", { type: "image/svg+xml" }), "Only JPEG and PNG"],
  [new File([new Uint8Array(5 * 1024 * 1024 + 1)], "too-large.png", { type: "image/png" }), "5 MiB or smaller"],
] as const)("unsupported or oversize photos never reach the upload API", async (file, message) => {
  render(<SiteObservationForm projectId="project" />); fillUpload(file); submitUpload(); expect(await screen.findByRole("alert")).toHaveTextContent(message); expect(api).not.toHaveBeenCalled(); expect(screen.getByRole("button", { name: "Save photo and manual observation" })).toBeEnabled();
});

test("blank classification and missing permission cannot silently become project data", async () => {
  render(<SiteObservationForm projectId="project" />); fillUpload(); fireEvent.change(screen.getByLabelText("Photo data classification"), { target: { value: "" } }); submitUpload();
  expect(await screen.findByRole("alert")).toHaveTextContent("Declare whether"); expect(api).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText("Photo data classification"), { target: { value: "false" } }); fireEvent.click(screen.getByRole("checkbox")); submitUpload();
  expect(await screen.findByRole("alert")).toHaveTextContent("Confirm permission"); expect(api).not.toHaveBeenCalled();
});

test("server upload rejection retains the file, timestamp, description and source declaration", async () => {
  api.mockRejectedValue(new ApiError("The photo exceeds the configured pixel limit.", 422)); render(<SiteObservationForm projectId="project" />); fillUpload(); submitUpload();
  expect(await screen.findByRole("alert")).toHaveTextContent("configured pixel limit"); expect(screen.getByLabelText("Capture timestamp with timezone")).toHaveValue("2026-10-15T09:30:00+05:00"); expect(screen.getByLabelText("Manual observation")).toHaveValue(" Manually described synthetic image "); expect(screen.getByLabelText("Photo data classification")).toHaveValue("true"); expect((screen.getByLabelText("Observation photo") as HTMLInputElement).files?.[0].name).toBe("fixture.png"); expect(push).not.toHaveBeenCalled();
});

test("saved photo evidence uses only authorized local image links and exact provenance without interpreting descriptions", () => {
  render(<SiteObservationRecord observation={observation} />);
  const image = screen.getByRole("img"); expect(image).toHaveAttribute("src", "/api/v1/projects/project/site-observations/observation/photo/preview/"); expect(image).toHaveAttribute("width", "96"); expect(image).toHaveAttribute("height", "64"); expect(screen.getByRole("link", { name: "Download private original photo" })).toHaveAttribute("href", "/api/v1/projects/project/site-observations/observation/photo/source/");
  expect(screen.getByTestId("site-observation-status")).toHaveTextContent("needs review"); expect(screen.getByText(/Awaiting human review/)).toBeInTheDocument(); expect(screen.getByText("Demonstration / test data")).toBeInTheDocument(); expect(screen.getByText(observation.description)).toBeInTheDocument(); expect(document.querySelector("script")).toBeNull();
  const provenance = screen.getByText("Exact photo and observation provenance").closest("details")!; expect(provenance).toHaveTextContent("source-sha256"); expect(provenance).toHaveTextContent("preview-sha256"); expect(provenance).toHaveTextContent("observation-sha256"); expect(provenance).toHaveTextContent("270 bytes"); expect(provenance).toHaveTextContent("sitetwin-photo/1.0.0");
});

test("private preview failure shows an accessible retry explanation without exposing the original inline", () => {
  render(<SitePhotoPreview observation={observation} />); fireEvent.error(screen.getByRole("img")); expect(screen.getByRole("alert")).toHaveTextContent("Refresh this page to retry"); expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

test("verification requires a fresh explicit confirmation and clears its decision after success", async () => {
  api.mockResolvedValue(review); render(<SiteObservationReviewForm projectId="project" observationId="observation" latestReviewId={null} />);
  fireEvent.change(screen.getByLabelText("Observation review decision"), { target: { value: "verify" } }); fireEvent.change(screen.getByLabelText("Observation review comment"), { target: { value: " Reviewed synthetic source " } });
  expect(screen.getByRole("button", { name: "Append observation review" })).toBeDisabled(); expect(screen.getByRole("checkbox")).not.toBeChecked(); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append observation review" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/site-observations?observation=observation&review=review")); expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ decision: "verify", comment: "Reviewed synthetic source", expected_review_id: null, confirm_review: true });
  expect(screen.getByLabelText("Observation review decision")).toHaveValue(""); expect(screen.getByLabelText("Observation review comment")).toHaveValue(""); fireEvent.change(screen.getByLabelText("Observation review decision"), { target: { value: "verify" } }); expect(screen.getByRole("checkbox")).not.toBeChecked();
});

test.each(["comment", "reject"])("%s appends against the explicit latest review without verification confirmation", async decision => {
  api.mockResolvedValue({ id: "next" }); render(<SiteObservationReviewForm projectId="project" observationId="observation" latestReviewId="previous" />); fireEvent.change(screen.getByLabelText("Observation review decision"), { target: { value: decision } }); fireEvent.change(screen.getByLabelText("Observation review comment"), { target: { value: "Human explanation" } }); fireEvent.click(screen.getByRole("button", { name: "Append observation review" }));
  await waitFor(() => expect(api).toHaveBeenCalled()); expect(api.mock.calls[0][0]).toBe("/projects/project/site-observations/observation/reviews/"); expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ decision, comment: "Human explanation", expected_review_id: "previous", confirm_review: false });
});

test("409 preserves review text, blocks automatic retry and requires refresh plus new verification confirmation", async () => {
  api.mockRejectedValueOnce(new ApiError("The latest observation review changed.", 409)).mockResolvedValueOnce({ id: "next" });
  const view = render(<SiteObservationReviewForm projectId="project" observationId="observation" latestReviewId="previous" />); fireEvent.change(screen.getByLabelText("Observation review decision"), { target: { value: "verify" } }); fireEvent.change(screen.getByLabelText("Observation review comment"), { target: { value: "Preserve the human explanation" } }); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append observation review" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("latest observation review changed"); expect(screen.getByRole("button", { name: "Append observation review" })).toBeDisabled(); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(refresh).not.toHaveBeenCalled(); expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Refresh observation reviews" })); expect(refresh).toHaveBeenCalledTimes(1); expect(screen.getByLabelText("Observation review comment")).toHaveValue("Preserve the human explanation");
  view.rerender(<SiteObservationReviewForm projectId="project" observationId="observation" latestReviewId="new-latest" />); expect(screen.getByRole("button", { name: "Append observation review" })).toBeDisabled(); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append observation review" })); await waitFor(() => expect(api).toHaveBeenCalledTimes(2)); expect(JSON.parse(api.mock.calls[1][1].body).expected_review_id).toBe("new-latest");
});

test("immutable review records expose actor/time, exact chain hashes and historical status", () => {
  render(<SiteObservationReviewRecord review={review} selected />); const record = screen.getByRole("article", { name: "Observation review 1" }); expect(record).toHaveTextContent("Selected historical record"); expect(record).toHaveTextContent("reviewer@example.test"); expect(record).toHaveTextContent("2026-10-15T06:00:00Z"); expect(record).toHaveTextContent("observation-sha256"); expect(record).toHaveTextContent("review-sha256"); expect(record).toHaveTextContent("Status after this record: verified"); expect(within(record).getByText("Exact review provenance").closest("details")).toHaveTextContent("No previous review");
});

function mockPage(role: string) {
  serverApi.mockImplementation(async (path: string) => {
    if (path === "/projects/project/") return { id: "project", name: "Synthetic photo project", role };
    if (path.startsWith("/projects/project/site-observations/?")) return { items: [observation], total: 21, offset: 0, limit: 20 };
    if (path === "/projects/project/site-observations/observation/") return { ...observation, latest_review_id: "latest" };
    if (path.startsWith("/projects/project/site-observations/observation/reviews/?")) return { items: [review], total: 101, offset: 0, limit: 50 };
    if (path === "/projects/project/site-observations/observation/reviews/historical/") return { ...review, id: "historical", ordinal: 75 };
    throw new Error(`Unexpected scoped read: ${path}`);
  });
}
test.each([
  ["admin", true, true], ["manager", true, true], ["editor", true, false], ["reviewer", false, true], ["viewer", false, false],
] as const)("%s has separately gated creation and human review controls", async (role, create, append) => {
  mockPage(role); render(await SiteObservationsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({}) }));
  expect(!!screen.queryByRole("form", { name: "Record manual site observation" })).toBe(create); expect(!!screen.queryByRole("form", { name: "Review manual site observation" })).toBe(append); expect(screen.getByRole("link", { name: "Download private original photo" })).toBeInTheDocument(); expect(serverApi.mock.calls.every(([path]) => path.startsWith("/projects/project/"))).toBe(true);
});

test("pagination pins the selected observation and loads historical reviews in its project scope", async () => {
  mockPage("reviewer"); render(await SiteObservationsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({ rp: "1", review: "historical" }) }));
  expect(serverApi).toHaveBeenCalledWith("/projects/project/site-observations/observation/reviews/?offset=50&limit=50"); expect(serverApi).toHaveBeenCalledWith("/projects/project/site-observations/observation/reviews/historical/");
  expect(screen.getByRole("link", { name: "Later observation reviews" })).toHaveAttribute("href", "?rp=2&review=historical&observation=observation"); expect(screen.getByRole("link", { name: "Older observations" })).toHaveAttribute("href", "?rp=1&review=historical&observation=observation&op=1"); expect(screen.getByTestId("site-review-historical")).toBeInTheDocument(); expect(screen.getByRole("form", { name: "Review manual site observation" })).toHaveTextContent("Expected latest review: latest");
  expect(screen.getByRole("link", { name: "Observation 1 · Synthetic test grid, no site · Demo" })).toHaveAttribute("href", "?observation=observation");
});

test("foreign observation access errors are not swallowed or substituted with visible history", async () => {
  mockPage("viewer"); await expect(SiteObservationsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({ observation: "foreign" }) })).rejects.toThrow("Unexpected scoped read"); expect(serverApi).toHaveBeenCalledWith("/projects/project/site-observations/foreign/");
});
