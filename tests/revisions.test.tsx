import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import RevisionsPage from "@/app/(workspace)/projects/[id]/revisions/page";
import { RevisionForm } from "@/components/revision-form";
import { RevisionResults } from "@/components/revision-results";
import { RevisionReviewForm } from "@/components/revision-review-form";
import { RevisionReportLinks, RevisionReviewRecord } from "@/components/revision-review";
import { ApiError } from "@/lib/api";
import type { IfcModel } from "@/lib/ifc-types";
import type { RevisionComparison, RevisionReview } from "@/lib/revision-types";

const { api, serverApi, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), serverApi: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/api")>(), api }));
vi.mock("@/lib/server", () => ({ serverApi }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => vi.resetAllMocks());

function model(id: string, ordinal: number): IfcModel {
  return { id, project_id: "project", name: `Synthetic IFC ${ordinal}`, ordinal, parent_version_id: null, source_type: "ifc", design_status: "model_assisted", created_at: "2026-10-14T12:00:00Z", source: "Original test authors", schema: "IFC4", source_hash: `${id}-source`, is_demo_data: true, import_job_id: `${id}-job`, viewer_hash: `${id}-viewer`, warnings: ["Imported properties were truncated; inspect the original source"], coverage: { elements: 1, rendered: 1 }, snapshot: { id: `${id}-snapshot`, model_version_id: id, original_input: {}, parameters: {}, coordinate_system: "ifc_world_z_up", canonical_unit_system: "SI", engine_version: "fixture-import", content_hash: `${id}-snapshot-hash`, assumptions: ["Authored quantities require source review"], exclusions: ["Unsupported entities remain outside coverage"], quantities: [], elements: [{ id: `${id}-element`, key: "ifc:42", express_id: 42, external_guid: "fixture-guid", element_type: "IfcColumn", name: "<img src=x onerror=alert(1)>", storey: null, geometry: {}, source_type: "ifc", method: "imported", inputs: {}, properties: [] }] } };
}
const before = model("before", 1); const after = model("after", 2);
const comparison: RevisionComparison = {
  id: "comparison", project_id: "project", ordinal: 1, name: "Synthetic review fixture", before_model_version_id: before.id, after_model_version_id: after.id, actor_id: "creator", actor_email: "creator@example.test", actor_role: "editor", created_at: "2026-10-14T12:00:00Z", engine_version: "fixture-comparison", content_hash: "frozen-comparison-hash", review_status: "needs_review", latest_review_id: null,
  result: { before, after, engine_version: "fixture-comparison", report_version: "fixture-report", counts: { added: 0, removed: 0, changed: 1, unchanged: 0, ambiguous: 0, unmatched: 0, before_elements: 1, after_elements: 1, matched_pairs: 1 }, entries: [{ key: "guid:fixture-guid", category: "changed", guid: "fixture-guid", reason: "Exact supported fields changed", before_element_ids: ["before-element"], after_element_ids: ["after-element"], changes: [
    { path: "/quantities/net_volume/value", before_present: true, after_present: true, before: "0.1250000", after: "0.2500000", before_pointer: "/snapshot/quantities/0/value", after_pointer: "/snapshot/quantities/0/value" },
    { path: "/properties/material", before_present: false, after_present: true, before: null, after: null, before_pointer: null, after_pointer: "/snapshot/elements/0/properties/0/value" },
    { path: "/properties/count", before_present: true, after_present: true, before: "0", after: "1", before_pointer: "/snapshot/elements/0/properties/1/value", after_pointer: "/snapshot/elements/0/properties/1/value" },
  ] }], warnings: ["Semantic GUID matching is not geometric equivalence"], assumptions: [], exclusions: ["Geometry diff unsupported"], recalculation_required: true, approval_blockers: [] },
};
const review: RevisionReview = { id: "review-one", project_id: "project", comparison_id: "comparison", ordinal: 1, actor_id: "reviewer", actor_email: "reviewer@example.test", actor_role: "reviewer", decision: "approve", comment: "Explicit frozen comparison review", confirm_review: true, previous_review_id: null, comparison_hash: "frozen-comparison-hash", previous_review_hash: null, status_after: "approved", report_version: "fixture-review-report", content_hash: "immutable-review-hash", created_at: "2026-10-14T13:00:00Z" };

test("comparison requires two explicitly selected distinct IFC versions and sends exact source IDs", async () => {
  api.mockResolvedValue({ id: "comparison" }); render(<RevisionForm projectId="project" models={[before, after]} />);
  expect(screen.getByLabelText("Before IFC version")).toHaveValue(""); expect(screen.getByLabelText("After IFC version")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Comparison name"), { target: { value: "Explicit order" } });
  fireEvent.change(screen.getByLabelText("Before IFC version"), { target: { value: "before" } }); fireEvent.change(screen.getByLabelText("After IFC version"), { target: { value: "before" } }); fireEvent.click(screen.getByRole("button", { name: "Compare and save IFC revisions" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("two distinct IFC model versions"); expect(api).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("After IFC version"), { target: { value: "after" } }); fireEvent.click(screen.getByRole("button", { name: "Compare and save IFC revisions" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/revisions?comparison=comparison"));
  expect(api).toHaveBeenCalledWith("/projects/project/ifc-comparisons/", { method: "POST", body: JSON.stringify({ name: "Explicit order", before_model_version_id: "before", after_model_version_id: "after" }) });
});

test("comparison creation errors retain selected source order and entered name", async () => {
  api.mockRejectedValue(new Error("Comparison exceeds retained evidence limits")); render(<RevisionForm projectId="project" models={[before, after]} beforeId="after" afterId="before" />);
  fireEvent.change(screen.getByLabelText("Comparison name"), { target: { value: "Keep entered order" } }); fireEvent.click(screen.getByRole("button", { name: "Compare and save IFC revisions" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("retained evidence limits"); expect(screen.getByLabelText("Before IFC version")).toHaveValue("after"); expect(screen.getByLabelText("After IFC version")).toHaveValue("before"); expect(screen.getByLabelText("Comparison name")).toHaveValue("Keep entered order"); expect(push).not.toHaveBeenCalled();
});

test("comparison displays exact decimals, zero, absent versus null, source pointers and imported warnings", () => {
  render(<RevisionResults comparison={comparison} />);
  expect(screen.getByTestId("revision-count-changed")).toHaveTextContent("1"); expect(screen.getByTestId("revision-count-unmatched")).toHaveTextContent("0");
  expect(screen.getByTestId("revision-change-guid:fixture-guid-0")).toHaveTextContent('"0.1250000"'); expect(screen.getByTestId("revision-change-guid:fixture-guid-0")).toHaveTextContent('"0.2500000"'); expect(screen.getByTestId("revision-change-guid:fixture-guid-0")).toHaveTextContent("/snapshot/quantities/0/value");
  const presence = screen.getByTestId("revision-change-guid:fixture-guid-1"); expect(within(presence).getAllByRole("cell")[1]).toHaveTextContent("Not present"); expect(within(presence).getAllByRole("cell")[2]).toHaveTextContent("null");
  expect(screen.getByTestId("revision-change-guid:fixture-guid-2")).toHaveTextContent('"0"'); expect(screen.getAllByText("Imported properties were truncated; inspect the original source")).toHaveLength(2);
  expect(screen.getByRole("link", { name: "IFC 1 · Synthetic IFC 1" })).toHaveAttribute("href", "/projects/project/ifc?model=before"); expect(screen.getAllByRole("link", { name: /IfcColumn/ })[0]).toHaveAttribute("href", "/projects/project/ifc?model=before&element=before-element"); expect(document.querySelector("img")).toBeNull();
  expect(screen.getByTestId("revision-recalculation")).toHaveTextContent("contains no revised estimate or schedule results");
});

test("category selection keeps ambiguous clusters visible without claiming one-to-one matching", () => {
  render(<RevisionResults comparison={{ ...comparison, result: { ...comparison.result, counts: { ...comparison.result.counts, ambiguous: 1 }, approval_blockers: ["ambiguous"], entries: [...comparison.result.entries, { key: "ambiguous-cluster", category: "ambiguous", guid: "duplicate-guid", reason: "Duplicate source identity requires correction", before_element_ids: [], after_element_ids: [], changes: [] }] } }} />);
  fireEvent.change(screen.getByLabelText("Revision entry category"), { target: { value: "ambiguous" } });
  expect(screen.queryByTestId("revision-entry-guid:fixture-guid")).not.toBeInTheDocument(); expect(screen.getByTestId("revision-entry-ambiguous-cluster")).toHaveTextContent("No one-to-one field comparison is claimed"); expect(screen.getByText(/Approval blocked: ambiguous/)).toBeInTheDocument();
});

test("changed quantity fields retain unchanged source units and each side's exact status and method", () => {
  const quantity = { id: "before-volume", element_id: "before-element", element_key: "ifc:42", kind: "net_volume", value: "0.1250000", unit: "m3" as const, status: "available" as const, source_type: "ifc" as const, method: "authored_base_quantity", inputs: {}, warnings: [] };
  const result = { ...comparison.result,
    before: { ...before, snapshot: { ...before.snapshot, quantities: [quantity] } },
    after: { ...after, snapshot: { ...after.snapshot, quantities: [{ ...quantity, id: "after-volume", element_id: "after-element", value: null, status: "unavailable" as const, method: "missing_authored_quantity" }] } },
    entries: [{ ...comparison.result.entries[0], changes: [{ path: "/quantities/net_volume/value", before_present: true, after_present: true, before: "0.1250000", after: null, before_pointer: "/before/snapshot/quantities/0/value", after_pointer: "/after/snapshot/quantities/0/value" }] }],
  };
  render(<RevisionResults comparison={{ ...comparison, result }} />);
  const cells = within(screen.getByTestId("revision-change-guid:fixture-guid-0")).getAllByRole("cell");
  expect(cells[1]).toHaveTextContent('"0.1250000"'); expect(cells[1]).toHaveTextContent("m3 · net_volume"); expect(cells[1]).toHaveTextContent("Status: available · Method: authored_base_quantity"); expect(cells[1]).toHaveTextContent("Quantity: before-volume");
  expect(cells[2]).toHaveTextContent("null"); expect(cells[2]).toHaveTextContent("m3 · net_volume"); expect(cells[2]).toHaveTextContent("Status: unavailable · Method: missing_authored_quantity"); expect(cells[2]).toHaveTextContent("Quantity: after-volume"); expect(cells[2]).not.toHaveTextContent("0.1250000");
  expect(screen.getByText(/Property units are unsupported/)).toBeInTheDocument();
});

test("approval requires explicit confirmation and appends against the current latest review", async () => {
  api.mockResolvedValue({ id: "review-one" }); render(<RevisionReviewForm projectId="project" comparisonId="comparison" latestReviewId={null} approvalBlockers={[]} />);
  expect(screen.getByLabelText("Review comment")).toHaveAttribute("maxlength", "2000"); fireEvent.change(screen.getByLabelText("Review decision"), { target: { value: "approve" } }); fireEvent.change(screen.getByLabelText("Review comment"), { target: { value: "Reviewed supported record coverage" } });
  expect(screen.getByRole("button", { name: "Append review" })).toBeDisabled(); expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append review" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/revisions?comparison=comparison&review=review-one"));
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ decision: "approve", comment: "Reviewed supported record coverage", expected_review_id: null, confirm_review: true });
  expect(screen.getByLabelText("Review decision")).toHaveValue(""); expect(screen.getByLabelText("Review comment")).toHaveValue(""); expect(screen.getByRole("button", { name: "Append review" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Review decision"), { target: { value: "approve" } });
  expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByRole("button", { name: "Append review" })).toBeDisabled(); expect(api).toHaveBeenCalledTimes(1);
});

test.each(["comment", "request_changes"])("%s review preserves the optimistic chain ID and never claims approval confirmation", async decision => {
  api.mockResolvedValue({ id: "next" }); render(<RevisionReviewForm projectId="project" comparisonId="comparison" latestReviewId="review-one" approvalBlockers={[]} />);
  fireEvent.change(screen.getByLabelText("Review decision"), { target: { value: decision } }); fireEvent.change(screen.getByLabelText("Review comment"), { target: { value: "Retained review comment" } }); fireEvent.click(screen.getByRole("button", { name: "Append review" }));
  await waitFor(() => expect(api).toHaveBeenCalled()); expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ decision, comment: "Retained review comment", expected_review_id: "review-one", confirm_review: false }); expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

test("ambiguous and unmatched sources block approval but allow a review comment", async () => {
  api.mockResolvedValue({ id: "next" }); render(<RevisionReviewForm projectId="project" comparisonId="comparison" latestReviewId={null} approvalBlockers={["ambiguous", "unmatched"]} />);
  expect(screen.getByRole("option", { name: "Approve frozen comparison" })).toBeDisabled(); expect(screen.getByTestId("revision-approval-blocked")).toHaveTextContent("ambiguous and unmatched");
  fireEvent.change(screen.getByLabelText("Review decision"), { target: { value: "comment" } }); fireEvent.change(screen.getByLabelText("Review comment"), { target: { value: "Identity needs correction in another source version" } }); fireEvent.click(screen.getByRole("button", { name: "Append review" })); await waitFor(() => expect(api).toHaveBeenCalled());
});

test("stale409 requires explicit refresh, preserves the comment and resets approval confirmation before retry", async () => {
  api.mockRejectedValueOnce(new ApiError("The latest review changed. Refresh first.", 409)).mockResolvedValueOnce({ id: "next" });
  const view = render(<RevisionReviewForm projectId="project" comparisonId="comparison" latestReviewId="review-one" approvalBlockers={[]} />);
  fireEvent.change(screen.getByLabelText("Review decision"), { target: { value: "approve" } }); fireEvent.change(screen.getByLabelText("Review comment"), { target: { value: "Preserved approval explanation" } }); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append review" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("latest review changed"); expect(screen.getByRole("button", { name: "Append review" })).toBeDisabled(); expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Refresh review chain" })); expect(refresh).toHaveBeenCalledTimes(1); expect(screen.getByLabelText("Review comment")).toHaveValue("Preserved approval explanation"); expect(screen.getByRole("checkbox")).not.toBeChecked();
  view.rerender(<RevisionReviewForm projectId="project" comparisonId="comparison" latestReviewId="review-newer" approvalBlockers={[]} />); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Append review" }));
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2)); expect(JSON.parse(api.mock.calls[1][1].body).expected_review_id).toBe("review-newer");
});

test("review records retain actor/time/frozen chain and reports pin only the selected immutable record", () => {
  render(<><RevisionReviewRecord review={review} /><RevisionReportLinks comparison={comparison} review={review} /></>);
  const record = screen.getByTestId("revision-review-review-one"); expect(record).toHaveTextContent("reviewer@example.test"); expect(record).toHaveTextContent("2026-10-14T13:00:00Z"); expect(record).toHaveTextContent("frozen-comparison-hash"); expect(record).toHaveTextContent("immutable-review-hash");
  const report = "/api/v1/projects/project/ifc-comparisons/comparison/report/";
  expect(screen.getByRole("link", { name: "Download comparison HTML" })).toHaveAttribute("href", `${report}?format=html`); expect(screen.getByRole("link", { name: "Download comparison JSON" })).toHaveAttribute("href", `${report}?format=json`); expect(screen.getByRole("link", { name: "Download selected review HTML" })).toHaveAttribute("href", `${report}?format=html&review_id=review-one`); expect(screen.getByRole("link", { name: "Download selected review JSON" })).toHaveAttribute("href", `${report}?format=json&review_id=review-one`);
});

function mockPage(role: string) {
  serverApi.mockImplementation(async (path: string) => {
    if (path === "/projects/project/") return { name: "Revision project", role };
    if (path.startsWith("/projects/project/ifc-models/?")) return { items: [before, after], total: 21 };
    if (path.startsWith("/projects/project/ifc-comparisons/?")) return { items: [comparison], total: 1 };
    if (path === "/projects/project/ifc-comparisons/comparison/") return { ...comparison, latest_review_id: "review-latest" };
    if (path.startsWith("/projects/project/ifc-comparisons/comparison/reviews/?")) return { items: [review], total: 101 };
    if (path === "/projects/project/ifc-comparisons/comparison/reviews/review-outside-page/") return { ...review, id: "review-outside-page", ordinal: 75 };
    throw new Error(`Unexpected scoped page request: ${path}`);
  });
}

test.each([
  ["editor", true, false], ["reviewer", false, true], ["viewer", false, false], ["manager", true, true],
] as const)("%s has separate comparison creation and review controls", async (role, create, append) => {
  mockPage(role); render(await RevisionsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({}) }));
  expect(!!screen.queryByRole("form", { name: "Compare IFC revisions" })).toBe(create); expect(!!screen.queryByRole("form", { name: "Review IFC comparison" })).toBe(append); expect(screen.getByRole("link", { name: "Download comparison JSON" })).toBeInTheDocument();
});

test("review pagination pins the selected comparison and historical report without replacing the latest append ID", async () => {
  mockPage("reviewer"); render(await RevisionsPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({ rp: "1", review: "review-outside-page" }) }));
  expect(serverApi).toHaveBeenCalledWith("/projects/project/ifc-comparisons/comparison/reviews/?offset=50&limit=50"); expect(serverApi).toHaveBeenCalledWith("/projects/project/ifc-comparisons/comparison/reviews/review-outside-page/");
  expect(screen.getByRole("link", { name: "Earlier reviews" })).toHaveAttribute("href", "?rp=0&review=review-outside-page&comparison=comparison"); expect(screen.getByRole("link", { name: "Later reviews" })).toHaveAttribute("href", "?rp=2&review=review-outside-page&comparison=comparison");
  expect(screen.getByRole("link", { name: "Download selected review JSON" })).toHaveAttribute("href", "/api/v1/projects/project/ifc-comparisons/comparison/report/?format=json&review_id=review-outside-page"); expect(screen.getByRole("form", { name: "Review IFC comparison" })).toHaveTextContent("Expected latest review: review-latest");
});

test("a frozen source placement edit remains visible even when attribute counts exclude geometry", () => {
  const edited = {...comparison, result:{...comparison.result, after:{...comparison.result.after, parent_version_id:"before", snapshot:{...comparison.result.after.snapshot, original_input:{edit_provenance:{translation_m:[1,0.5,0],proof_hash:"native-proof",review_status:"needs_review"}}}}}};
  render(<RevisionResults comparison={edited}/>);
  const evidence=screen.getByRole("complementary",{name:"After retained native edit evidence"});
  expect(evidence).toHaveTextContent("counts exclude placement");expect(evidence).toHaveTextContent("native-proof");
  expect(within(evidence).getByRole("button",{name:"Download professional handoff JSON"})).toBeInTheDocument();
});
