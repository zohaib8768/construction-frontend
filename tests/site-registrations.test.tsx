import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import SiteRegistrationsPage from "@/app/(workspace)/projects/[id]/site-registrations/page";
import { SiteRegistrationForm } from "@/components/site-registration-form";
import { SiteRegistrationReviewForm } from "@/components/site-registration-review-form";
import { SiteRegistrationResults, SiteRegistrationReviewRecord, ReferenceVertexCatalogue } from "@/components/site-registration-results";
import { RegistrationSourcePicker } from "@/components/site-registration-sources";
import { ApiError } from "@/lib/api";
import type { IfcModel } from "@/lib/ifc-types";
import type { SiteObservation } from "@/lib/site-observation-types";
import type { SiteRegistration, SiteRegistrationReview, ReferenceVertices, SitePosePreview, SiteMatchPreview } from "@/lib/site-registration-types";

const { api, serverApi, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), serverApi: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/api")>(), api }));
vi.mock("@/lib/server", () => ({ serverApi }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => vi.resetAllMocks());

const photo = { id: "photo", project_id: "project", ordinal: 1, location: "Synthetic pixel canvas", is_demo_data: true, review_status: "needs_review", photo: { width: 96, height: 64 } } as SiteObservation;
const model = { id: "model", ordinal: 2, name: "Synthetic model", is_demo_data: true, warnings: ["Imported geometry is not engineering verification"], snapshot: { elements: [{ id: "element", name: "Authored column", element_type: "IfcColumn" }] } } as unknown as IfcModel;
const calibration = { model: "rectified_pinhole" as const, fx_px: 40, fy_px: 40, cx_px: 48, cy_px: 32, rotation_world_to_camera: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], translation_world_to_camera_m: [-10, 2, 3], provenance: "Synthetic supplied camera, no visual accuracy claim", confirm_preview_coordinates: true };
const registration: SiteRegistration = {
  id: "registration", project_id: "project", ordinal: 1, observation_id: "photo", model_version_id: "model", name: "Synthetic supplied projection", actor_id: "editor", actor_email: "editor@example.test", actor_role: "editor", created_at: "2026-10-16T10:00:00Z", engine_version: "supplied-calibration-test", content_hash: "registration-hash", calibration,
  result: { points: Array.from({ length: 4 }, (_, index) => ({ label: `P${index + 1}`, element_id: "element", vertex_index: index, world_point_m: [10, 7, 1], camera_point_m: [0, 1, 10], observed_pixel: [48, 36], projected_pixel: [48, 36], residual_px: 0, status: "projected" as const })), rmse_px: 0, max_residual_px: 0, projected_count: 4, unsupported_count: 0 },
  provenance: { observation_hash: "observation-hash", photo_source_hash: "source-hash", photo_preview_hash: "preview-hash", image_width: 96, image_height: 64, snapshot_id: "snapshot", snapshot_hash: "snapshot-hash", ifc_source_hash: "ifc-hash", viewer_hash: "viewer-hash", photo_is_demo_data: true, model_is_demo_data: true }, review_status: "needs_review", latest_review_id: null,
};
const review: SiteRegistrationReview = { id: "review", project_id: "project", registration_id: "registration", ordinal: 1, actor_id: "reviewer", actor_email: "reviewer@example.test", actor_role: "reviewer", decision: "verify", comment: "Reviewed the supplied synthetic evidence only", confirm_review: true, previous_review_id: null, previous_review_hash: null, registration_hash: "registration-hash", status_after: "verified", engine_version: "review-engine", content_hash: "review-hash", created_at: "2026-10-16T11:00:00Z" };
const vertices: ReferenceVertices = { model_version_id: "model", snapshot_id: "snapshot", snapshot_hash: "snapshot-hash", ifc_source_hash: "ifc-hash", viewer_hash: "viewer-hash", element_id: "element", element_key: "ifc:42", total: 101, offset: 0, limit: 100, items: [{ vertex_index: 17, world_point_m: [10.8712, 7.2136, 1.2192] }] };

function fillRegistration() {
  for (const [label, value] of Object.entries({ "Registration name": "Explicit supplied camera", "Horizontal focal length fx (px)": "40", "Vertical focal length fy (px)": "40", "Principal point u (px)": "48", "Principal point v (px)": "32", "World-to-camera rotation matrix (JSON)": JSON.stringify(calibration.rotation_world_to_camera), "World-to-camera translation in metres (JSON)": JSON.stringify(calibration.translation_world_to_camera_m), "Calibration source and limitations": calibration.provenance })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  for (let index = 1; index <= 4; index++) {
    for (const [label, value] of Object.entries({ [`Point ${index} label`]: `P${index}`, [`Point ${index} IFC element`]: "element", [`Point ${index} vertex index`]: String(index - 1), [`Point ${index} observed u (px)`]: "48", [`Point ${index} observed v (px)`]: "36" })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("checkbox"));
}
function submit() { fireEvent.submit(screen.getByRole("form", { name: "Create supplied calibration registration" })); }

const posePreview: SitePosePreview = {
  engine_version: "sitetwin-pose-dlt/1.0.0", calibration: { ...calibration, translation_world_to_camera_m: [-12, 4, 6], provenance: "sitetwin-pose-dlt/1.0.0; fitted from six manual points; synthetic intrinsics" },
  result: { ...registration.result, points: Array.from({ length: 6 }, (_, index) => ({ ...registration.result.points[index % 4], label: `P${index + 1}`, vertex_index: index })), projected_count: 6 },
  provenance: registration.provenance, fit_point_count: 6, diagnostics: { world_spread_ratio: 0.2, image_spread_ratio: 0.4, design_rank_ratio: 0.01, nullspace_gap: 1000 }, persisted: false, review_status: "needs_review", limitations: ["Synthetic fitting diagnostics; no held-out accuracy established."],
};
function fillPoseInputs() {
  fillRegistration();
  for (let index = 5; index <= 6; index++) {
    fireEvent.click(screen.getByRole("button", { name: "Add reference point" }));
    for (const [label, value] of Object.entries({ [`Point ${index} label`]: `P${index}`, [`Point ${index} IFC element`]: "element", [`Point ${index} vertex index`]: String(index - 1), [`Point ${index} observed u (px)`]: "48", [`Point ${index} observed v (px)`]: "36" })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  // Estimation deliberately ignores these optional manual camera fields.
  fireEvent.change(screen.getByLabelText("World-to-camera rotation matrix (JSON)"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("World-to-camera translation in metres (JSON)"), { target: { value: "" } });
}
function estimate() { fireEvent.click(screen.getByRole("button", { name: "Preview estimated camera pose" })); }

test("camera estimation remains optional and requires at least six labelled points", () => {
  render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); expect(screen.getByRole("button", { name: "Preview estimated camera pose" })).toBeDisabled(); expect(screen.getByText(/Optional pose estimation needs/)).toHaveTextContent("6–24 non-coplanar"); expect(api).not.toHaveBeenCalled();
});
test("pose preview sends intrinsics and explicit correspondences without a camera, save or navigation", async () => {
  api.mockResolvedValue(posePreview); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate();
  expect(await screen.findByRole("region", { name: "Unsaved camera pose preview" })).toHaveTextContent("Not saved");
  expect(api).toHaveBeenCalledTimes(1); expect(api.mock.calls[0][0]).toBe("/projects/project/site-registrations/estimate-pose/");
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ observation_id: "photo", model_version_id: "model", intrinsics: { model: "rectified_pinhole", fx_px: 40, fy_px: 40, cx_px: 48, cy_px: 32, provenance: calibration.provenance, confirm_preview_coordinates: true }, points: posePreview.result.points.map(({ label, element_id, vertex_index, observed_pixel }) => ({ label, element_id, vertex_index, observed_pixel })) });
  expect(screen.getByRole("img", { name: "Unsaved estimated camera point overlay" })).toBeInTheDocument(); expect(screen.getByRole("region", { name: "Estimated camera point residuals" })).toHaveAttribute("tabindex", "0"); expect(screen.getByText(/Fitting RMSE:/)).toHaveTextContent("0 px"); expect(screen.getByText(/Synthetic fitting diagnostics/)).toBeInTheDocument(); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(""); expect(push).not.toHaveBeenCalled();
});
test("estimated camera is used only explicitly and requires renewed human confirmation before saving", async () => {
  api.mockResolvedValueOnce(posePreview).mockResolvedValueOnce({ id: "registration" }); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); fireEvent.click(await screen.findByRole("button", { name: "Use estimated camera" }));
  expect(screen.getByLabelText("World-to-camera rotation matrix (JSON)")).toHaveValue(JSON.stringify(posePreview.calibration.rotation_world_to_camera)); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(JSON.stringify(posePreview.calibration.translation_world_to_camera_m)); expect(screen.getByLabelText("Calibration source and limitations")).toHaveValue(posePreview.calibration.provenance); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(api).toHaveBeenCalledTimes(1);
  submit(); expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that"); expect(api).toHaveBeenCalledTimes(1); fireEvent.click(screen.getByRole("checkbox")); submit(); await waitFor(() => expect(push).toHaveBeenCalled()); expect(JSON.parse(api.mock.calls[1][1].body).calibration).toEqual(posePreview.calibration);
});
test.each(["Point 1 observed u (px)", "Horizontal focal length fx (px)", "World-to-camera translation in metres (JSON)", "Calibration source and limitations"])("editing %s invalidates an estimated preview", async label => {
  api.mockResolvedValue(posePreview); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); await screen.findByRole("button", { name: "Use estimated camera" }); fireEvent.change(screen.getByLabelText(label), { target: { value: "17" } }); expect(screen.queryByRole("region", { name: "Unsaved camera pose preview" })).not.toBeInTheDocument();
});
test("removing a point invalidates a preview and late responses cannot restore stale camera evidence", async () => {
  let resolve!: (value: SitePosePreview) => void; api.mockImplementationOnce(() => new Promise<SitePosePreview>(done => { resolve = done; })); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate();
  const signal = api.mock.calls[0][1].signal as AbortSignal; expect(screen.getByRole("button", { name: "Project and save registration" })).toBeDisabled(); fireEvent.click(screen.getByRole("button", { name: "Remove reference point 6" })); expect(signal.aborted).toBe(true); await act(async () => { resolve(posePreview); }); expect(screen.queryByRole("region", { name: "Unsaved camera pose preview" })).not.toBeInTheDocument(); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(""); expect(screen.getByRole("button", { name: "Project and save registration" })).toBeEnabled();
});
test("degenerate pose errors preserve manual inputs and do not save or fill a camera", async () => {
  api.mockRejectedValue(new ApiError("Reference points must be non-coplanar", 422)); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); expect(await screen.findByRole("alert")).toHaveTextContent("non-coplanar"); expect(screen.getByLabelText("Point 6 vertex index")).toHaveValue("5"); expect(screen.getByLabelText("World-to-camera rotation matrix (JSON)")).toHaveValue(""); expect(screen.queryByRole("button", { name: "Use estimated camera" })).not.toBeInTheDocument(); expect(api).toHaveBeenCalledTimes(1); expect(push).not.toHaveBeenCalled();
});
test.each(["Horizontal focal length fx (px)", "Point 1 observed u (px)"])("editing %s after applying a pose clears the fitted camera and solver provenance", async label => {
  api.mockResolvedValue(posePreview); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); fireEvent.click(await screen.findByRole("button", { name: "Use estimated camera" })); fireEvent.click(screen.getByRole("checkbox")); fireEvent.change(screen.getByLabelText(label), { target: { value: "41" } });
  expect(screen.getByLabelText("World-to-camera rotation matrix (JSON)")).toHaveValue(""); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(""); expect(screen.getByLabelText("Calibration source and limitations")).toHaveValue(calibration.provenance); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByRole("status")).toHaveTextContent("fitted camera was cleared"); submit(); expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that"); expect(api).toHaveBeenCalledTimes(1);
});
test.each(["Add reference point", "Remove reference point 6"])("%s after applying a pose clears the camera and requires confirmation", async button => {
  api.mockResolvedValue(posePreview); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); fireEvent.click(await screen.findByRole("button", { name: "Use estimated camera" })); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: button })); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(""); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByRole("status")).toHaveTextContent("fitted camera was cleared");
});
test("name and confirmation preserve a copied camera, while a manual camera edit requires renewed confirmation", async () => {
  api.mockResolvedValue(posePreview); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); fireEvent.click(await screen.findByRole("button", { name: "Use estimated camera" })); fireEvent.change(screen.getByLabelText("Registration name"), { target: { value: "Reviewed fitting" } }); fireEvent.click(screen.getByRole("checkbox")); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(JSON.stringify(posePreview.calibration.translation_world_to_camera_m)); expect(screen.getByLabelText("Calibration source and limitations")).toHaveValue(posePreview.calibration.provenance);
  fireEvent.change(screen.getByLabelText("World-to-camera translation in metres (JSON)"), { target: { value: "[-12,4,7]" } }); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue("[-12,4,7]"); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByLabelText("Calibration source and limitations")).toHaveValue(`${calibration.provenance} Camera manually edited after an estimated pose; review and document the camera source.`); expect(screen.getByRole("status")).toHaveTextContent("Camera inputs were manually changed");
});

test("source selection starts blank and navigates only using explicitly selected saved IDs", () => {
  render(<RegistrationSourcePicker projectId="project" observations={[photo]} models={[model]} />); expect(screen.getByLabelText("Registration photo observation")).toHaveValue(""); expect(screen.getByLabelText("Registration IFC version")).toHaveValue(""); expect(screen.getByRole("button")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Registration photo observation"), { target: { value: "photo" } }); fireEvent.change(screen.getByLabelText("Registration IFC version"), { target: { value: "model" } }); fireEvent.click(screen.getByRole("button")); expect(push).toHaveBeenCalledWith("/projects/project/site-registrations?observation=photo&model=model"); expect(api).not.toHaveBeenCalled();
});
test("supplied calibration and all four point rows have no fabricated defaults", () => {
  render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />);
  for (const label of ["Horizontal focal length fx (px)", "Vertical focal length fy (px)", "Principal point u (px)", "Principal point v (px)", "World-to-camera rotation matrix (JSON)", "World-to-camera translation in metres (JSON)", "Point 1 vertex index", "Point 1 observed u (px)", "Point 1 IFC element"]) expect(screen.getByLabelText(label)).toHaveValue("");
  expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByLabelText("Point 4 label")).toBeInTheDocument(); expect(screen.queryByLabelText("Point 5 label")).not.toBeInTheDocument(); expect(screen.getByText(/Camera coordinates|camera coordinates/)).toHaveTextContent("X right, Y down, Z forward");
});
test("registration sends exact explicit numeric calibration, unique vertices and immutable source IDs", async () => {
  api.mockResolvedValue({ id: "registration" }); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); submit();
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/site-registrations?registration=registration")); expect(api.mock.calls[0][0]).toBe("/projects/project/site-registrations/");
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ observation_id: "photo", model_version_id: "model", name: "Explicit supplied camera", calibration, points: registration.result.points.map(({ label, element_id, vertex_index, observed_pixel }) => ({ label, element_id, vertex_index, observed_pixel })) });
});
test.each([["Point 1 observed u (px)", "", "explicit finite number"], ["World-to-camera rotation matrix (JSON)", "[[1,0],[0,1]]", "3 × 3"], ["Point 2 vertex index", "0", "unique label and element/vertex"], ["Point 2 label", "P1", "unique label and element/vertex"]])("invalid explicit input %s is retained and never silently defaulted", async (label, value, message) => {
  render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); fireEvent.change(screen.getByLabelText(label), { target: { value } }); submit(); expect(await screen.findByRole("alert")).toHaveTextContent(message); expect(screen.getByRole("alert")).toHaveFocus(); expect(api).not.toHaveBeenCalled(); expect(screen.getByLabelText("Registration name")).toHaveValue("Explicit supplied camera");
});
test("explicit coordinate confirmation is required and server errors retain all calibration entries", async () => {
  api.mockRejectedValue(new ApiError("Rotation must be a proper orthonormal matrix", 422)); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); fireEvent.click(screen.getByRole("checkbox")); submit(); expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that"); expect(api).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("checkbox")); submit(); expect(await screen.findByRole("alert")).toHaveTextContent("orthonormal"); expect(screen.getByLabelText("World-to-camera rotation matrix (JSON)")).toHaveValue(JSON.stringify(calibration.rotation_world_to_camera)); expect(screen.getByLabelText("Point 1 observed v (px)")).toHaveValue("36"); expect(push).not.toHaveBeenCalled();
});
test("correspondence row controls enforce four to twenty-four rows without repopulating removed rows", () => {
  render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); expect(screen.getByRole("button", { name: "Remove reference point 1" })).toBeDisabled(); const add = screen.getByRole("button", { name: "Add reference point" }); for (let count = 4; count < 24; count++) fireEvent.click(add); expect(screen.getByRole("button", { name: "Add reference point" })).toBeDisabled(); expect(screen.getByLabelText("Point 24 label")).toHaveValue(""); fireEvent.click(screen.getByRole("button", { name: "Remove reference point 24" })); expect(screen.queryByLabelText("Point 24 label")).not.toBeInTheDocument(); expect(screen.getByRole("button", { name: "Add reference point" })).toBeEnabled();
});
test("overlay and residual table display only saved backend coordinates, zeros, units and source evidence", () => {
  render(<SiteRegistrationResults registration={registration} />); expect(screen.getByTestId("registration-rmse")).toHaveTextContent("0 px"); const row = screen.getByTestId("registration-point-0"); expect(row).toHaveTextContent("10, 7, 1 m"); expect(row).toHaveTextContent("48, 36 px"); expect(screen.getByTestId("registration-projected-0")).toHaveAttribute("cx", "48"); expect(screen.getByTestId("registration-projected-0")).toHaveAttribute("cy", "36"); expect(screen.getByRole("img", { name: "Sanitized source photo for supplied calibration overlay" })).toHaveAttribute("src", "/api/v1/projects/project/site-observations/photo/photo/preview/");
  expect(screen.getByRole("region", { name: "Registration point residuals" })).toHaveAttribute("tabindex", "0"); expect(screen.getByText("Supplied calibration and frozen provenance").closest("details")).toHaveTextContent("preview-hash"); expect(screen.getByRole("link", { name: "Open source photo observation" })).toHaveAttribute("href", "/projects/project/site-observations?observation=photo"); expect(screen.getAllByText("element", { selector: "a" })[0]).toHaveAttribute("href", "/projects/project/ifc?model=model&element=element");
});
test("unsupported points remain missing rather than zero and block human verification", () => {
  const unsupported = { ...registration, result: { ...registration.result, rmse_px: null, max_residual_px: null, unsupported_count: 1, projected_count: 3, points: registration.result.points.map((point, index) => index ? point : { ...point, projected_pixel: null, residual_px: null, status: "behind_camera" as const }) } };
  render(<><SiteRegistrationResults registration={unsupported} /><SiteRegistrationReviewForm projectId="project" registrationId="registration" latestReviewId={null} unsupportedCount={1} /></>); expect(screen.getByTestId("registration-rmse")).toHaveTextContent("Unavailable"); expect(screen.queryByTestId("registration-projected-0")).not.toBeInTheDocument(); expect(screen.getByTestId("registration-point-0")).toHaveTextContent("behind camera"); expect(within(screen.getByTestId("registration-point-0")).getAllByText("Unavailable")).toHaveLength(2); expect(screen.getByRole("option", { name: "Verify supplied calibration evidence" })).toBeDisabled(); expect(screen.getByText(/Verification is blocked:/)).toBeInTheDocument();
});
test("reference catalogue retains real vertex indices, exact SI coordinates and hashes", () => {
  render(<ReferenceVertexCatalogue vertices={vertices} />); const row = screen.getByRole("cell", { name: "17" }).closest("tr")!; expect(row).toHaveTextContent("10.8712, 7.2136, 1.2192 m"); expect(screen.getByText("Vertex source hashes").closest("details")).toHaveTextContent("viewer-hash");
});
test("nonzero saved residuals are displayed without rounding or recomputation", () => {
  const result = { ...registration.result, rmse_px: 0.5000000000000123, max_residual_px: 1.0000000000000246, points: registration.result.points.map((point, index) => index ? point : { ...point, residual_px: 1.0000000000000246 }) };
  render(<SiteRegistrationResults registration={{ ...registration, result }} />); expect(screen.getByTestId("registration-rmse")).toHaveTextContent("0.5000000000000123 px"); expect(screen.getByTestId("registration-point-0")).toHaveTextContent("1.0000000000000246 px");
});
test("private overlay failure preserves the authoritative accessible point table", () => {
  render(<SiteRegistrationResults registration={registration} />); fireEvent.error(screen.getByRole("img", { name: "Sanitized source photo for supplied calibration overlay" })); expect(screen.getByRole("alert")).toHaveTextContent("Exact saved points and residuals remain"); expect(screen.getByTestId("registration-point-0")).toBeInTheDocument();
});
test("verification needs fresh human confirmation and resets state after appending", async () => {
  api.mockResolvedValue(review); render(<SiteRegistrationReviewForm projectId="project" registrationId="registration" latestReviewId={null} unsupportedCount={0} />); fireEvent.change(screen.getByLabelText("Registration review decision"), { target: { value: "verify" } }); fireEvent.change(screen.getByLabelText("Registration review comment"), { target: { value: "Reviewed supplied evidence" } }); expect(screen.getByRole("button", { name: "Append registration review" })).toBeDisabled(); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append registration review" })); await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/site-registrations?registration=registration&review=review")); expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ decision: "verify", comment: "Reviewed supplied evidence", expected_review_id: null, confirm_review: true }); expect(screen.getByLabelText("Registration review decision")).toHaveValue(""); fireEvent.change(screen.getByLabelText("Registration review decision"), { target: { value: "verify" } }); expect(screen.getByRole("checkbox")).not.toBeChecked();
});
test("409 preserves comment and requires refresh of the same registration plus renewed confirmation", async () => {
  api.mockRejectedValueOnce(new ApiError("Registration review changed", 409)).mockResolvedValueOnce({ id: "next" }); const view = render(<SiteRegistrationReviewForm projectId="project" registrationId="registration" latestReviewId={null} unsupportedCount={0} />); fireEvent.change(screen.getByLabelText("Registration review decision"), { target: { value: "verify" } }); fireEvent.change(screen.getByLabelText("Registration review comment"), { target: { value: "Preserved human review" } }); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append registration review" })); expect(await screen.findByRole("alert")).toHaveTextContent("review changed"); expect(screen.getByRole("button", { name: "Append registration review" })).toBeDisabled(); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(refresh).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: "Refresh registration reviews" })); expect(push).toHaveBeenCalledWith("/projects/project/site-registrations?registration=registration"); expect(screen.getByLabelText("Registration review comment")).toHaveValue("Preserved human review"); view.rerender(<SiteRegistrationReviewForm projectId="project" registrationId="registration" latestReviewId="new" unsupportedCount={0} />); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append registration review" })); await waitFor(() => expect(api).toHaveBeenCalledTimes(2)); expect(JSON.parse(api.mock.calls[1][1].body).expected_review_id).toBe("new");
});
test("immutable reviews retain actor/time, registration hash, chain hash and historical status", () => { render(<SiteRegistrationReviewRecord review={review} />); const record = screen.getByTestId("registration-review-review"); expect(record).toHaveTextContent("reviewer@example.test"); expect(record).toHaveTextContent("2026-10-16T11:00:00Z"); expect(record).toHaveTextContent("registration-hash"); expect(record).toHaveTextContent("review-hash"); expect(record).toHaveTextContent("Status after record: verified"); });

function mockPage(role: string) {
  serverApi.mockImplementation(async (path: string) => {
    if (path === "/projects/project/") return { name: "Registration project", role };
    if (path.startsWith("/projects/project/site-registrations/?")) return { items: [registration], total: 21 };
    if (path.startsWith("/projects/project/site-observations/?")) return { items: [photo], total: 1 };
    if (path.startsWith("/projects/project/ifc-models/?")) return { items: [model], total: 1 };
    if (path === "/projects/project/site-registrations/registration/") return { ...registration, latest_review_id: "latest" };
    if (path.startsWith("/projects/project/site-registrations/registration/reviews/?")) return { items: [review], total: 101 };
    if (path === "/projects/project/site-registrations/registration/reviews/historical/") return { ...review, id: "historical", ordinal: 75 };
    if (path === "/projects/project/site-observations/photo/") return photo;
    if (path === "/projects/project/ifc-models/model/") return model;
    if (path.startsWith("/projects/project/site-registrations/reference-vertices/?")) return vertices;
    throw new Error(`Unexpected scoped read ${path}`);
  });
}
test.each([["admin", true, true], ["manager", true, true], ["editor", true, false], ["reviewer", false, true], ["viewer", false, false]] as const)("%s has distinct creation/review controls and scoped sources", async (role, create, append) => {
  mockPage(role); render(await SiteRegistrationsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({ observation: "photo", model: "model", element: "element" }) })); expect(!!screen.queryByRole("form", { name: "Create supplied calibration registration" })).toBe(create); expect(!!screen.queryByRole("form", { name: "Review supplied calibration registration" })).toBe(append); expect(screen.getByRole("region", { name: "Saved reference vertex catalogue" })).toBeInTheDocument(); expect(serverApi).toHaveBeenCalledWith("/projects/project/site-registrations/reference-vertices/?model_version_id=model&element_id=element&offset=0&limit=100");
});
test("historical review and vertex pagination pin selected immutable registration and sources", async () => {
  mockPage("reviewer"); render(await SiteRegistrationsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({ observation: "photo", model: "model", element: "element", rp: "1", review: "historical" }) })); expect(serverApi).toHaveBeenCalledWith("/projects/project/site-registrations/registration/reviews/historical/"); expect(screen.getByTestId("registration-review-historical")).toBeInTheDocument(); expect(screen.getByRole("link", { name: "Later registration reviews" }).getAttribute("href")).toContain("registration=registration"); expect(screen.getByRole("link", { name: "Older reference vertices" }).getAttribute("href")).toContain("vp=1"); expect(screen.getByRole("form", { name: "Review supplied calibration registration" })).toHaveTextContent("Expected latest review: latest");
});

const cornerSuggestions: import("@/lib/site-registration-types").SiteCornerSuggestions = {
  engine_version: "sitetwin-corners/1.0.0", calibration, provenance: registration.provenance,
  parameters: { search_radius_px: 12, min_response: 0.0001, min_distance_px: 3, max_candidates_per_point: 8 },
  points: registration.result.points.map((point, index) => ({ label: point.label, element_id: point.element_id, vertex_index: point.vertex_index, world_point_m: point.world_point_m, projected_pixel: point.projected_pixel, status: index ? "no_features" as const : "candidates" as const, candidates: index ? [] : [{ observed_pixel: [47, 35], response: 0.012, distance_px: Math.SQRT2, shared_with_labels: ["P2"] }, { observed_pixel: [49, 35], response: 0.01, distance_px: Math.SQRT2, shared_with_labels: [] }], truncated: false })), persisted: false, review_status: "needs_review", limitations: ["Synthetic development check; corner identity requires manual review."],
};
function suggest() { fireEvent.click(screen.getByRole("button", { name: "Suggest image pixels" })); }
function clearPixels() { for (let index = 1; index <= 4; index++) for (const axis of ["u", "v"]) fireEvent.change(screen.getByLabelText(`Point ${index} observed ${axis} (px)`), { target: { value: "" } }); }

test("corner suggestions send only exact selected references and full camera while observed pixels remain blank", async () => {
  api.mockResolvedValue(cornerSuggestions); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); clearPixels(); suggest();
  const region = await screen.findByRole("region", { name: "Unsaved image corner suggestions" }); expect(region).toHaveTextContent("Nothing is selected"); expect(region).toHaveTextContent("Shared with P2; ambiguous"); expect(region).toHaveTextContent("no features");
  expect(api.mock.calls[0][0]).toBe("/projects/project/site-registrations/suggest-pixels/"); expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ observation_id: "photo", model_version_id: "model", calibration, points: registration.result.points.map(({ label, element_id, vertex_index }) => ({ label, element_id, vertex_index })) });
  expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue(""); expect(screen.getByLabelText("Point 2 observed v (px)")).toHaveValue(""); expect(screen.getByRole("img", { name: "Private sanitized photo for image corner suggestions" })).toHaveAttribute("src", "/api/v1/projects/project/site-observations/photo/photo/preview/"); expect(api).toHaveBeenCalledTimes(1); expect(push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Use candidate 2 for P1" })); expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue("49"); expect(screen.getByLabelText("Point 1 observed v (px)")).toHaveValue("35"); expect(screen.getByLabelText("Point 2 observed u (px)")).toHaveValue(""); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(JSON.stringify(calibration.translation_world_to_camera_m)); expect(screen.queryByRole("region", { name: "Unsaved image corner suggestions" })).not.toBeInTheDocument(); expect(screen.getByRole("status")).toHaveTextContent("no pose was fitted"); expect(api).toHaveBeenCalledTimes(1); expect(push).not.toHaveBeenCalled();
});
test.each(["Horizontal focal length fx (px)", "Point 1 label", "Point 1 vertex index", "Point 1 observed u (px)", "World-to-camera rotation matrix (JSON)", "Calibration source and limitations"])("editing %s invalidates corner candidates and aborts pending requests", async label => {
  let resolve!: (value: typeof cornerSuggestions) => void; api.mockImplementationOnce(() => new Promise<typeof cornerSuggestions>(done => { resolve = done; })); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); suggest(); const signal = api.mock.calls[0][1].signal as AbortSignal; fireEvent.change(screen.getByLabelText(label), { target: { value: "17" } }); expect(signal.aborted).toBe(true); await act(async () => { resolve(cornerSuggestions); }); expect(screen.queryByRole("region", { name: "Unsaved image corner suggestions" })).not.toBeInTheDocument();
});
test("source changes invalidate pending corner responses", async () => {
  let resolve!: (value: typeof cornerSuggestions) => void; api.mockImplementationOnce(() => new Promise<typeof cornerSuggestions>(done => { resolve = done; })); const view = render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); suggest(); const signal = api.mock.calls[0][1].signal as AbortSignal; view.rerender(<SiteRegistrationForm projectId="project" observation={{ ...photo, id: "other-photo" }} model={model} />); expect(signal.aborted).toBe(true); await act(async () => { resolve(cornerSuggestions); }); expect(screen.queryByRole("region", { name: "Unsaved image corner suggestions" })).not.toBeInTheDocument();
});
test("corner detection errors preserve camera and inputs without save or navigation", async () => {
  api.mockRejectedValue(new ApiError("Photo source integrity check failed", 422)); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); suggest(); expect(await screen.findByRole("alert")).toHaveTextContent("Photo source integrity"); expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(JSON.stringify(calibration.translation_world_to_camera_m)); expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue("48"); expect(push).not.toHaveBeenCalled(); expect(api).toHaveBeenCalledTimes(1);
});
test("a chosen corner retains an applied camera while removing stale fitted-camera provenance and requiring renewed confirmation", async () => {
  api.mockResolvedValueOnce(posePreview).mockResolvedValueOnce({ ...cornerSuggestions, calibration: posePreview.calibration }); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); estimate(); fireEvent.click(await screen.findByRole("button", { name: "Use estimated camera" })); fireEvent.click(screen.getByRole("checkbox")); suggest(); fireEvent.click(await screen.findByRole("button", { name: "Use candidate 1 for P1" }));
  expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(JSON.stringify(posePreview.calibration.translation_world_to_camera_m)); expect((screen.getByLabelText("Calibration source and limitations") as HTMLTextAreaElement).value).not.toContain("sitetwin-pose-dlt/1.0.0"); expect((screen.getByLabelText("Calibration source and limitations") as HTMLTextAreaElement).value).toContain("no pose was fitted to the updated pixels"); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.queryByText(/Estimated camera copied/)).not.toBeInTheDocument(); expect(api).toHaveBeenCalledTimes(2); submit(); expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that"); expect(api).toHaveBeenCalledTimes(2);
});
test("corner suggestions require explicit camera and confirmation, and private image errors retain candidate actions", async () => {
  api.mockResolvedValue(cornerSuggestions); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); suggest(); expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that"); expect(api).not.toHaveBeenCalled(); fillRegistration(); fireEvent.change(screen.getByLabelText("World-to-camera rotation matrix (JSON)"), { target: { value: "" } }); suggest(); expect(await screen.findByRole("alert")).toHaveTextContent("3 × 3"); expect(api).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText("World-to-camera rotation matrix (JSON)"), { target: { value: JSON.stringify(calibration.rotation_world_to_camera) } }); suggest(); const image = await screen.findByRole("img", { name: "Private sanitized photo for image corner suggestions" }); fireEvent.error(image); expect(screen.getByRole("alert")).toHaveTextContent("candidate pixels remain"); expect(screen.getByRole("button", { name: "Use candidate 1 for P1" })).toBeInTheDocument();
});
test("unsupported corner projections preserve their status without candidate buttons or invented pixels", async () => {
  const statuses = ["behind_camera", "outside_image", "border_unsupported", "no_features"] as const; api.mockResolvedValue({ ...cornerSuggestions, points: cornerSuggestions.points.map((point, index) => ({ ...point, status: statuses[index], projected_pixel: index ? point.projected_pixel : null, candidates: [] })) }); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); suggest(); const region = await screen.findByRole("region", { name: "Unsaved image corner suggestions" }); for (const status of statuses) expect(region).toHaveTextContent(status.replaceAll("_", " ")); expect(within(region).queryByRole("button")).not.toBeInTheDocument(); expect(within(region).getAllByText(/No pixel suggested/)).toHaveLength(4);
});
test("adding references clears returned corner candidates", async () => {
  api.mockResolvedValue(cornerSuggestions); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); suggest(); await screen.findByRole("region", { name: "Unsaved image corner suggestions" }); fireEvent.click(screen.getByRole("button", { name: "Add reference point" })); expect(screen.queryByRole("region", { name: "Unsaved image corner suggestions" })).not.toBeInTheDocument();
});
test("candidate selection keeps the original near-limit intrinsics source for a new pose fit and respects later source edits", async () => {
  const source = `Synthetic supplied intrinsics ${"x".repeat(1670)}`; expect(source.length).toBeLessThanOrEqual(1700);
  api.mockResolvedValueOnce(cornerSuggestions).mockResolvedValue(posePreview); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillPoseInputs(); fireEvent.change(screen.getByLabelText("World-to-camera rotation matrix (JSON)"), { target: { value: JSON.stringify(calibration.rotation_world_to_camera) } }); fireEvent.change(screen.getByLabelText("World-to-camera translation in metres (JSON)"), { target: { value: JSON.stringify(calibration.translation_world_to_camera_m) } }); fireEvent.change(screen.getByLabelText("Calibration source and limitations"), { target: { value: source } }); suggest(); fireEvent.click(await screen.findByRole("button", { name: "Use candidate 1 for P1" }));
  const reviewedSource = (screen.getByLabelText("Calibration source and limitations") as HTMLTextAreaElement).value; expect(reviewedSource).toContain(source); expect(reviewedSource).toContain("no pose was fitted"); expect(reviewedSource.length).toBeGreaterThan(1700); fireEvent.click(screen.getByRole("checkbox")); estimate(); await screen.findByRole("region", { name: "Unsaved camera pose preview" }); const request = JSON.parse(api.mock.calls[1][1].body); expect(api.mock.calls[1][0]).toBe("/projects/project/site-registrations/estimate-pose/"); expect(request.intrinsics.provenance).toBe(source); expect(request.intrinsics.provenance.length).toBeLessThanOrEqual(1700); expect(request.points[0].observed_pixel).toEqual([47, 35]);
  fireEvent.change(screen.getByLabelText("Calibration source and limitations"), { target: { value: "New manually reviewed intrinsics source" } }); estimate(); await screen.findByRole("region", { name: "Unsaved camera pose preview" }); expect(JSON.parse(api.mock.calls[2][1].body).intrinsics.provenance).toBe("New manually reviewed intrinsics source"); expect(push).not.toHaveBeenCalled();
});
test("candidate review keeps long manual source text intact and explains the source limit", async () => {
  const source = `Synthetic source ${"q".repeat(1900)}`; api.mockResolvedValue(cornerSuggestions); render(<SiteRegistrationForm projectId="project" observation={photo} model={model} />); fillRegistration(); fireEvent.change(screen.getByLabelText("Calibration source and limitations"), { target: { value: source } }); suggest(); fireEvent.click(await screen.findByRole("button", { name: "Use candidate 1 for P1" })); expect((screen.getByLabelText("Calibration source and limitations") as HTMLTextAreaElement).value).toContain(source); expect(screen.getByRole("status")).toHaveTextContent("No source text was removed"); expect(api).toHaveBeenCalledTimes(1);
});

const referenceRegistration: SiteRegistration = { ...registration, id: "reference", observation_id: "source-photo", review_status: "verified", latest_review_id: "verified-review" };
const photoMatches: SiteMatchPreview = {
  engine_version: "sitetwin-patch-match/2.0.0", calibration, provenance: registration.provenance,
  reference: { registration_id: "reference", registration_hash: "reference-hash", review_id: "verified-review", review_hash: "review-hash", observation_id: "source-photo", provenance: registration.provenance },
  parameters: { patch_size_px: 15, search_radius_px: 12, min_stddev: 0.02, min_correlation: 0.85, min_peak_gap: 0.05, peak_separation_px: 3, boundary_distance_px: 11, reference_sampling_scales: [0.8, 1, 1.25], reference_sampling_angles_deg: [-15, 0, 15] },
  points: registration.result.points.map(point => ({ label: point.label, element_id: point.element_id, vertex_index: point.vertex_index, world_point_m: point.world_point_m, reference_pixel: point.observed_pixel, projected_pixel: point.projected_pixel, observed_pixel: [51, 38], best_pixel: [51, 38], correlation: 0.98, alternative_correlation: 0.4, peak_gap: 0.58, shared_with_labels: [], sampling_scale: 1, sampling_angle_deg: 0, status: "proposed" })),
  persisted: false, review_status: "needs_review", limitations: ["Synthetic matching diagnostics; real-site accuracy remains unverified."],
};
function renderMatcher() { return render(<SiteRegistrationForm projectId="project" observation={photo} model={model} referenceRegistrations={[referenceRegistration]} />); }
function matchPhotos() { fireEvent.click(screen.getByRole("button", { name: "Preview reference photo matches" })); }
function selectReference() { fireEvent.change(screen.getByLabelText("Verified reference registration"), { target: { value: "reference" } }); }

test("matching has no implicit API call and only offers verified same-model different-photo sources", () => {
  render(<SiteRegistrationForm projectId="project" observation={photo} model={model} referenceRegistrations={[registration, referenceRegistration, { ...referenceRegistration, id: "wrong-model", model_version_id: "other" }, { ...referenceRegistration, id: "same-photo", observation_id: "photo" }]} />);
  expect(within(screen.getByLabelText("Verified reference registration")).getAllByRole("option")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Preview reference photo matches" })).toBeDisabled(); expect(api).not.toHaveBeenCalled();
});
test("copying reference labels is explicit and clears observed pixels and confirmation", () => {
  renderMatcher(); fillRegistration(); selectReference(); fireEvent.click(screen.getByRole("button", { name: "Copy reference labels" }));
  expect(screen.getByLabelText("Point 1 label")).toHaveValue("P1"); expect(screen.getByLabelText("Point 4 vertex index")).toHaveValue("3");
  expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue(""); expect(screen.getByLabelText("Point 4 observed v (px)")).toHaveValue(""); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(api).not.toHaveBeenCalled();
});
test("matching sends only reviewed reference identity, camera and native references, never target measurements", async () => {
  api.mockResolvedValue(photoMatches); renderMatcher(); fillRegistration(); selectReference(); matchPhotos();
  const region = await screen.findByRole("region", { name: "Unsaved reference photo matches" }); expect(region).toHaveTextContent("Pixels have not been copied"); expect(region).toHaveTextContent("not confidence"); expect(within(region).getByRole("columnheader", { name: "Reference sampling" })).toBeInTheDocument(); expect(within(region).getAllByText("1× / 0°")).toHaveLength(4);
  expect(api.mock.calls[0][0]).toBe("/projects/project/site-registrations/match-pixels/");
  const payload = JSON.parse(api.mock.calls[0][1].body); expect(payload.reference_registration_id).toBe("reference"); expect(payload.calibration).toEqual(calibration); expect(payload.points[0]).toEqual({ label: "P1", element_id: "element", vertex_index: 0 });
  expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue("48"); expect(push).not.toHaveBeenCalled(); expect(api).toHaveBeenCalledTimes(1);
});
test("using one match copies only its pixel, retains camera, pins reference provenance and requires fresh confirmation", async () => {
  api.mockResolvedValue(photoMatches); renderMatcher(); fillRegistration(); selectReference(); matchPhotos(); fireEvent.click(await screen.findByRole("button", { name: "Use proposed pixel for P1" }));
  expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue("51"); expect(screen.getByLabelText("Point 2 observed u (px)")).toHaveValue("48");
  expect(screen.getByLabelText("World-to-camera translation in metres (JSON)")).toHaveValue(JSON.stringify(calibration.translation_world_to_camera_m)); expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect((screen.getByLabelText("Calibration source and limitations") as HTMLTextAreaElement).value).toContain("reference-hash"); expect(screen.queryByRole("region", { name: "Unsaved reference photo matches" })).not.toBeInTheDocument();
  submit(); expect(await screen.findByRole("alert")).toHaveTextContent("Confirm that"); expect(api).toHaveBeenCalledTimes(1);
});
test.each(["Point 1 vertex index", "Horizontal focal length fx (px)", "World-to-camera translation in metres (JSON)", "Verified reference registration"])("editing %s cancels late matching results", async label => {
  let resolve!: (result: SiteMatchPreview) => void; api.mockImplementationOnce(() => new Promise<SiteMatchPreview>(done => { resolve = done; })); renderMatcher(); fillRegistration(); selectReference(); matchPhotos();
  const signal = api.mock.calls[0][1].signal as AbortSignal; fireEvent.change(screen.getByLabelText(label), { target: { value: label === "Verified reference registration" ? "" : "17" } }); expect(signal.aborted).toBe(true);
  await act(async () => resolve(photoMatches)); expect(screen.queryByRole("region", { name: "Unsaved reference photo matches" })).not.toBeInTheDocument(); expect(push).not.toHaveBeenCalled();
});
test("weak, ambiguous and conflicting matches expose diagnostics without use actions", async () => {
  api.mockResolvedValue({ ...photoMatches, points: photoMatches.points.map((point, index) => ({ ...point, observed_pixel: null, status: ["weak_match", "ambiguous", "conflict", "reference_low_texture"][index] })) }); renderMatcher(); fillRegistration(); selectReference(); matchPhotos();
  const region = await screen.findByRole("region", { name: "Unsaved reference photo matches" }); expect(within(region).queryByRole("button")).not.toBeInTheDocument(); expect(within(region).getAllByText("Manual input required")).toHaveLength(4);
});
test("failed matching preserves manual input and never writes or navigates", async () => {
  api.mockRejectedValue(new ApiError("Choose a currently human-verified reference registration", 409)); renderMatcher(); fillRegistration(); selectReference(); matchPhotos();
  expect(await screen.findByRole("alert")).toHaveTextContent("human-verified"); expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue("48"); expect(api).toHaveBeenCalledTimes(1); expect(push).not.toHaveBeenCalled();
});

test("a changed or rejected reference review hides prior match actions", async () => {
  api.mockResolvedValue(photoMatches); const view = renderMatcher(); fillRegistration(); selectReference(); matchPhotos(); await screen.findByRole("button", { name: "Use proposed pixel for P1" });
  view.rerender(<SiteRegistrationForm projectId="project" observation={photo} model={model} referenceRegistrations={[{ ...referenceRegistration, review_status: "rejected", latest_review_id: "new-review" }]} />);
  expect(screen.queryByRole("region", { name: "Unsaved reference photo matches" })).not.toBeInTheDocument(); expect(screen.getByRole("status")).toHaveTextContent("reference review has changed"); expect(screen.getByLabelText("Point 1 observed u (px)")).toHaveValue("48");
});
