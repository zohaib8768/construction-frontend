import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { EditUtils } from "@thatopen/fragments";
import { IfcUpload } from "@/components/ifc-upload";
import { IfcJob } from "@/components/ifc-job";
import { IfcEstimateForm } from "@/components/ifc-estimate-form";
import { IfcWorkspace } from "@/components/ifc-workspace";
import { canonicalFragments, FRAGMENTS_WORKER_URL } from "@/lib/ifc-fragments";
import type { IfcJob as Job, IfcModel, IfcViewerAsset } from "@/lib/ifc-types";
import type { RateLibrary } from "@/lib/estimating-types";

const { api, push, replace, refresh } = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace, refresh }) }));
vi.mock("@/components/ifc-viewer", () => ({ IfcViewer: () => <div>Imported renderer</div> }));
beforeEach(() => vi.resetAllMocks());

const model = { id: "model", project_id: "project", name: "Fixture column", ordinal: 1, coverage: { elements: 1, rendered: 1, geometry_unavailable: 0, quantity_available: 1, quantity_unavailable: 1 }, warnings: ["Gross/net scope requires review"], snapshot: { parameters: {}, elements: [{ id: "element", key: "ifc:42", express_id: 42, external_guid: "source-guid", element_type: "IfcColumn", name: "Authored column", storey: null, geometry: { render: true }, method: "native_triangulation", properties: [{ name: "Authored material", value: "Example" }], inputs: { placement_method: "ifc_world" } }], quantities: [{ id: "volume", element_id: "element", element_key: "ifc:42", kind: "net_volume", value: "1.234567", unit: "m3", status: "available", source_type: "ifc", method: "ifc_base_quantity", inputs: { quantity_step_id: 88 }, warnings: [] }, { id: "area", element_id: "element", element_key: "ifc:42", kind: "net_area", value: null, unit: "m2", status: "unavailable", source_type: "ifc", method: "unavailable", inputs: {}, warnings: ["Authored area unavailable"] }], assumptions: [], exclusions: [] } } as unknown as IfcModel;
const library = { id: "library", currency: "PKR", items: [{ id: "rate", cost_code: "VOL", description: "Explicit volume price", unit_rate: "123.456789", unit: "m3" }, { id: "wrong-unit", cost_code: "LEN", description: "Length price", unit_rate: "5", unit: "m" }] } as RateLibrary;
const job = { id: "job", project_id: "project", name: "Import", status: "failed", attempt: 1, warnings: [], model_version_id: null, filename: "original.ifc", size: 123, error_code: "invalid_schema", error_message: "IFC4 required" } as unknown as Job;

test("upload requires explicit classification, retains errors and reuses its idempotency key until inputs change", async () => {
  api.mockRejectedValue(new Error("IFC4 required")); render(<IfcUpload projectId="project" />);
  expect(screen.getByLabelText("IFC source classification")).toHaveValue(""); expect(screen.getByLabelText("IFC source classification")).toBeRequired();
  for (const [label, value] of Object.entries({ "IFC name": "Fixture", "IFC source": "Permitted source", "IFC source classification": "true" })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const form = screen.getByRole("form", { name: "Upload IFC model" }); fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toHaveTextContent("IFC4 required"); expect(screen.getByLabelText("IFC name")).toHaveValue("Fixture");
  const first = JSON.parse(String((api.mock.calls[0][1].body as FormData).get("metadata")));
  expect(first).toMatchObject({ name: "Fixture", source: "Permitted source", is_demo_data: true }); expect(first.idempotency_key).toMatch(/^[0-9a-f-]{36}$/); expect((api.mock.calls[0][1].body as FormData).get("file")).toBeInstanceOf(File);
  fireEvent.submit(form); await waitFor(() => expect(api).toHaveBeenCalledTimes(2)); expect(JSON.parse(String((api.mock.calls[1][1].body as FormData).get("metadata"))).idempotency_key).toBe(first.idempotency_key);
  await screen.findByRole("alert"); fireEvent.change(screen.getByLabelText("IFC name"), { target: { value: "Changed source context" } }); fireEvent.submit(form);
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3)); expect(JSON.parse(String((api.mock.calls[2][1].body as FormData).get("metadata"))).idempotency_key).not.toBe(first.idempotency_key);
});

test("failed job exposes safe error/source evidence and retries through the authorized endpoint", async () => {
  api.mockResolvedValue({ ...job, attempt: 2, status: "running" }); render(<IfcJob initial={job} canWrite />);
  expect(screen.getByTestId("ifc-job-status")).toHaveTextContent("failed"); expect(screen.getByText(/IFC4 required/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Download original IFC source" })).toHaveAttribute("href", "/api/v1/projects/project/ifc-jobs/job/source/");
  fireEvent.click(screen.getByRole("button", { name: "Retry IFC import" })); await waitFor(() => expect(api).toHaveBeenCalledWith("/projects/project/ifc-jobs/job/retry/", { method: "POST" }));
  expect(screen.getByTestId("ifc-job-status")).toHaveTextContent("running");
});

test("upload uses secure random bytes when randomUUID is unavailable and recovers from preparation errors", async () => {
  const randomValues = crypto.getRandomValues.bind(crypto);
  vi.stubGlobal("crypto", { getRandomValues: randomValues });
  try {
    api.mockRejectedValue(new Error("Upload rejected")); render(<IfcUpload projectId="project" />);
    const form = screen.getByRole("form", { name: "Upload IFC model" }); fireEvent.submit(form);
    expect(await screen.findByRole("alert")).toHaveTextContent("Upload rejected");
    const key = JSON.parse(String((api.mock.calls[0][1].body as FormData).get("metadata"))).idempotency_key;
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(screen.getByRole("button", { name: "Upload and process IFC" })).toBeEnabled();
    vi.stubGlobal("crypto", {}); fireEvent.change(screen.getByLabelText("IFC name"), { target: { value: "Retry" } }); fireEvent.submit(form);
    expect(await screen.findByRole("alert")).toHaveTextContent("Open the app at localhost");
    expect(screen.getByRole("button", { name: "Upload and process IFC" })).toBeEnabled(); expect(api).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});

test("read-only access and exhausted attempts do not display retry controls", () => {
  const first = render(<IfcJob initial={job} canWrite={false} />); expect(screen.queryByRole("button", { name: "Retry IFC import" })).not.toBeInTheDocument(); first.unmount();
  render(<IfcJob initial={{ ...job, attempt: 3 }} canWrite />); expect(screen.queryByRole("button", { name: "Retry IFC import" })).not.toBeInTheDocument(); expect(screen.getByText(/Retry limit reached/)).toBeInTheDocument();
});

test("accessible element selection exposes stored UUID, imported quantity evidence and explicit missing values", () => {
  render(<IfcWorkspace model={model} />); fireEvent.click(screen.getByTestId("ifc-select-42"));
  const details = screen.getByTestId("ifc-element-element"); expect(details).toHaveTextContent("Element: element"); expect(details).toHaveTextContent("IFC GUID: source-guid");
  expect(screen.getByTestId("ifc-quantity-area")).toHaveTextContent("Unavailable"); fireEvent.click(screen.getByTestId("ifc-quantity-volume").querySelector("summary")!); expect(screen.getByTestId("ifc-quantity-volume")).toHaveTextContent('"quantity_step_id": 88');
  expect(screen.getByRole("link", { name: "Download canonical mesh asset" })).toHaveAttribute("href", "/api/v1/projects/project/ifc-models/model/viewer-asset/");
});

test("quantity citation preselects its stored IFC element and opens the exact anchored evidence", () => {
  render(<IfcWorkspace model={model} initialElementId="element" />);
  expect(screen.getByTestId("ifc-element-element")).toHaveTextContent("EXPRESS #42");
  expect(screen.getByTestId("ifc-quantity-volume")).toHaveAttribute("id", "quantity-volume"); expect(screen.getByTestId("ifc-quantity-volume")).toHaveAttribute("open");
  expect(screen.getByTestId("ifc-select-42")).toHaveAttribute("aria-pressed", "true");
});

test("IFC estimate maps matching units with exact rates/additions and preserves explicit unavailable/excluded scope", async () => {
  api.mockResolvedValue({ id: "estimate" }); render(<IfcEstimateForm projectId="project" model={model} library={library} />);
  expect(screen.getByTestId("ifc-disposition-volume")).toHaveValue(""); fireEvent.change(screen.getByLabelText("IFC estimate name"), { target: { value: "Scope" } });
  fireEvent.change(screen.getByTestId("ifc-disposition-volume"), { target: { value: "rate" } }); expect(screen.queryByRole("option", { name: /Length price/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("42 net_volume cost code"), { target: { value: "rate" } }); fireEvent.change(screen.getByTestId("ifc-reason-volume"), { target: { value: "Explicit net volume only" } });
  fireEvent.change(screen.getByTestId("ifc-disposition-area"), { target: { value: "exclude" } }); fireEvent.change(screen.getByTestId("ifc-reason-area"), { target: { value: "Area omitted from declared scope" } });
  fireEvent.change(screen.getByLabelText("tax %"), { target: { value: "5.1234" } }); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Save IFC estimate version" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/ifc?model=model&library=library&estimate=estimate"));
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ name: "Scope", model_version_id: "model", rate_library_id: "library", mappings: [{ quantity_id: "volume", disposition: "rate", rate_item_id: "rate", reason: "Explicit net volume only" }, { quantity_id: "area", disposition: "exclude", rate_item_id: null, reason: "Area omitted from declared scope" }], additions: { allowance: "0", overhead: "0", contingency: "0", tax: "5.1234", markup: "0" } });
});

test("IFC estimate server errors preserve entered name, disposition and scope reason", async () => {
  api.mockRejectedValue(new Error("Review overlapping quantities")); render(<IfcEstimateForm projectId="project" model={model} library={library} />);
  fireEvent.change(screen.getByLabelText("IFC estimate name"), { target: { value: "Partial" } });
  for (const id of ["volume", "area"]) { fireEvent.change(screen.getByTestId(`ifc-disposition-${id}`), { target: { value: "unpriced" } }); fireEvent.change(screen.getByTestId(`ifc-reason-${id}`), { target: { value: "Awaiting scoped price" } }); }
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Save IFC estimate version" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Review overlapping quantities"); expect(screen.getByLabelText("IFC estimate name")).toHaveValue("Partial"); expect(screen.getByTestId("ifc-disposition-area")).toHaveValue("unpriced"); expect(screen.getByTestId("ifc-reason-area")).toHaveValue("Awaiting scoped price");
});

const asset: IfcViewerAsset = { schema: "ifc-mesh/1.0.0", engine_version: "ifc-import/1.0.0", source_hash: "source", coordinate_system: "local_x_width_y_up_z_depth", origin_m: [0, 0, 0], world_to_view: "(x,z,-y)", meshes: [{ express_id: 42, element_id: "element", element_key: "ifc:42", ifc_guid: "source-guid", ifc_class: "IfcColumn", name: "Authored column", positions: [0, 0, 0, 1.125, 0, 0, 0, 2.5, 0], indices: [0, 1, 2], color: [0.4, 0.6, 0.5, 1] }] };

test("actual Fragment serialization round-trips canonical triangles and exact stored selection identities offline", () => {
  const converted = canonicalFragments(asset); const fragment = EditUtils.getModelFromBuffer(converted.buffer, true);
  expect(FRAGMENTS_WORKER_URL).toBe("/vendor/fragments/worker-3.4.8.mjs"); expect(converted.mapping.get(42)).toBe("element");
  expect([...EditUtils.getItemsIds(fragment)]).toEqual([42]); const item = EditUtils.getItems(fragment).get(42)!;
  expect(item.guid).toBe("source-guid"); expect(item.data.element_id.value).toBe("element"); expect(item.data.express_id.value).toBe(42);
  const representation = [...EditUtils.getRepresentations(fragment).values()][0]; expect(representation.bbox).toEqual([0, 0, 0, 1.125, 2.5, 0]);
  const geometry = representation.geometry as { points: number[][]; profiles: Map<number, number[]> };
  expect(geometry.points.flat()).toEqual(asset.meshes[0].positions); expect([...geometry.profiles.values()].flat()).toEqual(asset.meshes[0].indices);
  expect(asset.meshes[0].positions).toEqual([0, 0, 0, 1.125, 0, 0, 0, 2.5, 0]);
});

test("Fragment adaptation rejects duplicate mappings, invalid indices and non-finite geometry", () => {
  expect(() => canonicalFragments({ ...asset, meshes: [asset.meshes[0], asset.meshes[0]] })).toThrow("duplicate IFC selection mapping");
  expect(() => canonicalFragments({ ...asset, meshes: [{ ...asset.meshes[0], indices: [0, 1, 99] }] })).toThrow("Invalid IFC triangulation");
  expect(() => canonicalFragments({ ...asset, meshes: [{ ...asset.meshes[0], positions: [0, NaN, 0] }] })).toThrow("Invalid IFC triangulation");
});
