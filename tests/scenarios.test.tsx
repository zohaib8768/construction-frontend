import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { BaselineForm } from "@/components/baseline-form";
import { ScenarioForm } from "@/components/scenario-form";
import { ScenarioResults } from "@/components/scenario-results";
import type { Baseline, Scenario, ScenarioMetric } from "@/lib/scenario-types";
import type { EstimateSummary } from "@/lib/estimating-types";
import type { ScheduleSummary } from "@/lib/scheduling-types";

const golden = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/scenario-baseline.json"), "utf8"));
const conceptFixture = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/concept-baseline.json"), "utf8"));
const { api, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/components/concept-viewer", () => ({ ConceptViewer: () => <div>Canonical concept viewer</div> }));
beforeEach(() => vi.resetAllMocks());

const baseline = {
  id: "baseline", project_id: "project", ordinal: 1, name: "Synthetic frozen baseline",
  model_version_id: "model", estimate_id: "estimate", schedule_run_id: "schedule", content_hash: "baseline-hash",
  concept: { id: "model", name: "Synthetic reference concept", ordinal: 1, snapshot: { parameters: conceptFixture.input, original_input: { building: { unit: "m" } } } },
  estimate: { id: "estimate", currency: "PKR", coverage: { total: 4, priced: 2, unpriced: 0, unavailable: 0, excluded: 2, status: "priced_scope" }, lines: [], additions: [] },
  schedule: { id: "schedule", project_finish_date: "2026-10-30", critical_activities: ["A", "C", "D"], calendar_snapshot: { content_hash: "calendar-hash" }, lines: [{ activity_id: "activity", key: "C", duration_workdays: 6 }] },
  library: { currency: "PKR", source_hash: "rates-hash", items: [{ id: "rate", cost_code: "FIN-001", description: "Synthetic area finish", unit_rate: "2000", unit: "m2", is_demo_data: true }] },
  graph: { activities: [{ id: "activity", key: "C", name: "Area scope" }] },
} as unknown as Baseline;

function confirmScenario() {
  fireEvent.click(screen.getByRole("checkbox", { name: "I reviewed the proposed changes and understand that the baseline stays unchanged." }));
}

test("freezing requires explicit source choices and submits the selected immutable IDs", async () => {
  api.mockResolvedValue({ id: "saved-baseline" });
  render(<BaselineForm projectId="project" models={[baseline.concept]} estimates={[{ id: "estimate", ordinal: 2, name: "Historical estimate" } as EstimateSummary]} schedules={[{ id: "schedule", ordinal: 3, name: "Historical schedule" } as ScheduleSummary]} />);
  for (const label of ["Baseline design version", "Baseline estimate version", "Baseline schedule run"]) {
    expect(screen.getByLabelText(label)).toHaveValue(""); expect(screen.getByLabelText(label)).toBeRequired();
  }
  fireEvent.change(screen.getByLabelText("Baseline name"), { target: { value: "Reviewed original" } });
  fireEvent.click(screen.getByRole("button", { name: "Freeze baseline" })); expect(api).not.toHaveBeenCalled();
  for (const [label, value] of Object.entries({ "Baseline design version": "model", "Baseline estimate version": "estimate", "Baseline schedule run": "schedule" })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Freeze baseline" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/scenarios?baseline=saved-baseline"));
  expect(api.mock.calls[0][0]).toBe("/projects/project/baselines/");
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ name: "Reviewed original", model_version_id: "model", estimate_id: "estimate", schedule_run_id: "schedule" });
});

test("baseline validation errors retain the user's name and selected references", async () => {
  api.mockRejectedValue(new Error("Estimate must use the selected model"));
  render(<BaselineForm projectId="project" models={[baseline.concept]} estimates={[{ id: "estimate", ordinal: 2, name: "Estimate" } as EstimateSummary]} schedules={[{ id: "schedule", ordinal: 3, name: "Schedule" } as ScheduleSummary]} />);
  fireEvent.change(screen.getByLabelText("Baseline name"), { target: { value: "Keep my context" } });
  for (const [label, value] of Object.entries({ "Baseline design version": "model", "Baseline estimate version": "estimate", "Baseline schedule run": "schedule" })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Freeze baseline" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Estimate must use the selected model");
  expect(screen.getByLabelText("Baseline name")).toHaveValue("Keep my context"); expect(screen.getByLabelText("Baseline design version")).toHaveValue("model");
  expect(push).not.toHaveBeenCalled();
});

test("only checked dimension, rate and duration overrides are submitted with exact decimal strings", async () => {
  api.mockResolvedValue({ id: "scenario" }); render(<ScenarioForm projectId="project" baseline={baseline} />);
  fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "Explicit alternative" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Change concept dimensions" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Change footprint width" }));
  fireEvent.change(screen.getByLabelText("Proposed footprint width"), { target: { value: "12.1234" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Change storeys" }));
  fireEvent.change(screen.getByLabelText("Proposed storeys"), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText("Dimension change reason"), { target: { value: "Explicit dimensional sensitivity" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Override FIN-001 rate" }));
  fireEvent.change(screen.getByLabelText("FIN-001 proposed unit rate (PKR/m2)"), { target: { value: "2500.123456" } });
  fireEvent.change(screen.getByLabelText("FIN-001 rate reason"), { target: { value: "Synthetic alternative price" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Override C duration" }));
  fireEvent.change(screen.getByLabelText("C proposed duration (working days)"), { target: { value: "0" } });
  fireEvent.change(screen.getByLabelText("C duration reason"), { target: { value: "Explicit milestone alternative" } });
  confirmScenario(); fireEvent.click(screen.getByRole("button", { name: "Simulate and save scenario" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/scenarios?scenario=scenario&baseline=baseline"));
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ name: "Explicit alternative", baseline_id: "baseline", changes: [
    { operation: "concept_dimension_update", footprint_width: "12.1234", storeys: 3, unit: "m", reason: "Explicit dimensional sensitivity" },
    { operation: "rate_override", rate_item_id: "rate", unit_rate: "2500.123456", reason: "Synthetic alternative price" },
    { operation: "activity_duration_override", activity_id: "activity", duration_workdays: 0, reason: "Explicit milestone alternative" },
  ] });
});

test("dimension updates keep the original source unit and cannot add an absent slab thickness", () => {
  const feetBaseline = structuredClone(baseline);
  feetBaseline.concept.snapshot.original_input.building.unit = "ft";
  feetBaseline.concept.snapshot.parameters.slab_thickness_m = null;
  render(<ScenarioForm projectId="project" baseline={feetBaseline} />);
  fireEvent.click(screen.getByRole("checkbox", { name: "Change concept dimensions" }));
  const units = screen.getByLabelText("Dimension units"); expect(units).toHaveValue("ft");
  expect(within(units).getAllByRole("option")).toHaveLength(1); expect(within(units).getByRole("option", { name: "Feet (ft)" })).toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { name: "Change slab thickness" })).not.toBeInTheDocument();
  expect(screen.getByText("Adding slab thickness is unsupported when the baseline has no slab thickness.")).toBeVisible();
});

test("an explicit no-change simulation sends an empty change list and no guessed defaults", async () => {
  api.mockResolvedValue({ id: "unchanged" }); render(<ScenarioForm projectId="project" baseline={baseline} />);
  fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "Replay baseline" } });
  expect(screen.getByRole("checkbox", { name: "Change concept dimensions" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Override FIN-001 rate" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Override C duration" })).not.toBeChecked();
  confirmScenario(); fireEvent.click(screen.getByRole("button", { name: "Simulate and save scenario" }));
  await waitFor(() => expect(api).toHaveBeenCalledOnce());
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ name: "Replay baseline", baseline_id: "baseline", changes: [] });
});

test("enabling concept changes without a supported dimension produces a local actionable error", async () => {
  render(<ScenarioForm projectId="project" baseline={baseline} />);
  fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "Missing dimension" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Change concept dimensions" }));
  fireEvent.change(screen.getByLabelText("Dimension change reason"), { target: { value: "Review shape" } });
  confirmScenario(); fireEvent.click(screen.getByRole("button", { name: "Simulate and save scenario" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose at least one dimension to change."); expect(api).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Scenario name")).toHaveValue("Missing dimension");
});

test("simulation errors preserve entered values and unchecking an override omits it on retry", async () => {
  api.mockRejectedValueOnce(new Error("Pinned engines unavailable")); api.mockResolvedValueOnce({ id: "retry" });
  render(<ScenarioForm projectId="project" baseline={baseline} />);
  fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "Keep this scenario" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Override FIN-001 rate" }));
  fireEvent.change(screen.getByLabelText("FIN-001 proposed unit rate (PKR/m2)"), { target: { value: "0.123456" } });
  fireEvent.change(screen.getByLabelText("FIN-001 rate reason"), { target: { value: "Keep exact input" } });
  confirmScenario(); fireEvent.click(screen.getByRole("button", { name: "Simulate and save scenario" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Pinned engines unavailable");
  expect(screen.getByLabelText("Scenario name")).toHaveValue("Keep this scenario"); expect(screen.getByLabelText("FIN-001 proposed unit rate (PKR/m2)")).toHaveValue("0.123456");
  expect(screen.getByLabelText("FIN-001 rate reason")).toHaveValue("Keep exact input"); expect(screen.getByRole("checkbox", { name: "Override FIN-001 rate" })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Override FIN-001 rate" })); fireEvent.click(screen.getByRole("button", { name: "Simulate and save scenario" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/scenarios?scenario=retry&baseline=baseline"));
  expect(JSON.parse(api.mock.calls[1][1].body).changes).toEqual([]);
});

test("saved comparisons display server values, null versus zero percentages, evidence and authorized report links", () => {
  const available: ScenarioMetric = { key: "cost:priced_subtotal", category: "cost", label: "Priced subtotal", unit: "PKR", baseline: golden.baseline.priced_subtotal, proposed: golden.width_12.priced_subtotal, delta: golden.width_12.priced_subtotal_delta, percent_change: golden.width_12.priced_subtotal_percent, status: "available", percentage_status: "available", method: "proposed minus baseline", evidence: { source_quantity_id: "frozen-quantity", proposed_inputs: { footprint_width_m: "12" } }, warnings: [] };
  const unavailable: ScenarioMetric = { ...available, key: "quantity:slab_volume", category: "quantity", label: "Slab volume", unit: "m3", baseline: null, proposed: null, delta: null, percent_change: null, status: "unavailable", percentage_status: "unavailable", warnings: ["Thickness unavailable"] };
  const zero: ScenarioMetric = { ...available, key: "cost:addition:tax", label: "Tax", baseline: "0.00", proposed: "0.00", delta: "0.00", percent_change: null, percentage_status: "not_applicable" };
  const scenario = {
    id: "scenario", project_id: "project", ordinal: 1, name: "Synthetic comparison", baseline_id: "baseline", baseline,
    proposed_concept: {}, proposed_estimate: { currency: "PKR", coverage: baseline.estimate.coverage, lines: [], additions: [], warnings: [], assumptions: [], exclusions: [] },
    proposed_schedule: { project_finish_date: null, critical_activities: [], lines: [], warnings: [], assumptions: [], exclusions: [] },
    metrics: [available, unavailable, zero], top_cost_contributors: [available], top_schedule_contributors: [],
    added_element_keys: [], removed_element_keys: [], changes: [], warnings: ["Human review required"], assumptions: [], exclusions: [],
    status: "needs_review", content_hash: "scenario-hash", engine_version: "concept-scenario/1.0.0", report_version: "scenario-review/1.0.0",
  } as unknown as Scenario;
  render(<ScenarioResults scenario={scenario} />);
  const metricRegions = ["Baseline and proposed quantities, cost and schedule", "Cost line contributors"].map(name => screen.getByRole("region", { name }));
  const hintIds = metricRegions.map(region => region.getAttribute("aria-describedby")); expect(new Set(hintIds).size).toBe(metricRegions.length);
  for (const region of metricRegions) {
    expect(region).toHaveAttribute("tabindex", "0"); expect(region).toHaveAccessibleDescription("Scroll horizontally to review all columns; use arrow keys when this region is focused.");
    expect(within(region).getByText(/Scroll horizontally/)).toBeVisible(); region.focus(); expect(region).toHaveFocus();
  }
  const cost = screen.getByTestId("scenario-metric-cost:priced_subtotal");
  expect(cost).toHaveTextContent(golden.baseline.priced_subtotal); expect(cost).toHaveTextContent(golden.width_12.priced_subtotal); expect(cost).toHaveTextContent(`${golden.width_12.priced_subtotal_delta} PKR`); expect(cost).toHaveTextContent("20%");
  fireEvent.click(within(cost).getByText("Calculation evidence")); expect(within(cost).getByText(/frozen-quantity/)).toBeVisible();
  const missing = screen.getByTestId("scenario-metric-quantity:slab_volume"); expect(within(missing).getAllByRole("cell").slice(1).map(cell => cell.textContent?.trim())).toEqual(["Unavailable", "Unavailable", "Unavailable", "Unavailable"]);
  expect(screen.getByTestId("scenario-metric-cost:addition:tax")).toHaveTextContent("Not applicable (zero baseline)"); expect(screen.getByTestId("scenario-metric-cost:addition:tax")).toHaveTextContent("0.00 PKR");
  expect(screen.getByTestId("scenario-cost-contributor-cost:priced_subtotal")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Download scenario report" })).toHaveAttribute("href", "/api/v1/projects/project/scenarios/scenario/report/?format=html");
  expect(screen.getByRole("link", { name: "Download scenario JSON" })).toHaveAttribute("href", "/api/v1/projects/project/scenarios/scenario/report/?format=json");
  expect(screen.getByText("Needs review")).toBeInTheDocument();
});
