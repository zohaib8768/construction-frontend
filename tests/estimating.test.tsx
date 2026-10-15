import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { RateImport } from "@/components/rate-import";
import { EstimateForm } from "@/components/estimate-form";
import { EstimateResults } from "@/components/estimate-results";
import type { ConceptVersion } from "@/lib/concept-types";
import type { Estimate, RateLibrary } from "@/lib/estimating-types";

const golden = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/estimate-baseline.json"), "utf8"));
const { api, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => vi.resetAllMocks());
const concept = { id: "design", snapshot: { quantities: [{ id: "floor", kind: "gross_floor_area", value: "160", unit: "m2", warnings: [] }] } } as unknown as ConceptVersion;
const library = { id: "rates", currency: "PKR", is_demo_data: true, items: [{ id: "floor-rate", cost_code: "FIN-001", description: "Synthetic flooring", unit_rate: "2000", unit: "m2" }, { id: "volume-rate", cost_code: "CONC-001", description: "Synthetic concrete", unit_rate: "20000", unit: "m3" }] } as RateLibrary;

test("rate import sends multipart source metadata and retains API errors", async () => {
  api.mockRejectedValueOnce(new Error("CSV row 2: invalid rate")); api.mockResolvedValueOnce({ id: "saved-rates" });
  render(<RateImport projectId="project" currency="PKR" region="Pakistan" />);
  for (const [label, value] of Object.entries({ "Library name": "User prices", "Rate source": "Supplier quote", "Effective date": "2026-10-14" })) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const file = new File(["actual csv"], "rates.csv", { type: "text/csv" });
  fireEvent.change(screen.getByLabelText("Rate CSV"), { target: { files: [file] } });
  // jsdom's synthetic FileList does not satisfy native file-input validity.
  // Chromium E2E covers the actual file picker and submitted file bytes.
  fireEvent.submit(screen.getByRole("form", { name: "Import rate library" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("invalid rate");
  expect(screen.getByLabelText("Rate source")).toHaveValue("Supplier quote");
  const body = api.mock.calls[0][1].body as FormData;
  expect(body.get("file")).toBeInstanceOf(File);
  expect(JSON.parse(String(body.get("metadata")))).toEqual({ name: "User prices", source: "Supplier quote", region: "Pakistan", currency: "PKR", effective_date: "2026-10-14" });
  fireEvent.submit(screen.getByRole("form", { name: "Import rate library" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/estimating?library=saved-rates"));
});

test("estimate form maps only compatible units, retains decimal percentages and requires explicit scope", async () => {
  api.mockResolvedValue({ id: "saved-estimate" });
  render(<EstimateForm projectId="project" concept={concept} library={library} />);
  expect(screen.getByLabelText("Gross floor area disposition")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Estimate name"), { target: { value: "Budget" } });
  fireEvent.change(screen.getByLabelText("Gross floor area disposition"), { target: { value: "rate" } });
  expect(screen.queryByRole("option", { name: /CONC-001/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Gross floor area cost code"), { target: { value: "floor-rate" } });
  fireEvent.change(screen.getByLabelText("Gross floor area scope reason"), { target: { value: "Floor finish only" } });
  fireEvent.change(screen.getByLabelText("tax %"), { target: { value: "5.1234" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Save estimate version" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/estimating?estimate=saved-estimate&model=design&library=rates"));
  const payload = JSON.parse(api.mock.calls[0][1].body);
  expect(payload.mappings).toEqual([{ quantity_id: "floor", disposition: "rate", rate_item_id: "floor-rate", reason: "Floor finish only" }]);
  expect(payload.additions.tax).toBe("5.1234");
  expect(payload.model_version_id).toBe("design"); expect(payload.rate_library_id).toBe("rates");
});

test("changing to unpriced removes the rate and server validation preserves the scope reason", async () => {
  api.mockRejectedValue(new Error("Incomplete mapping"));
  render(<EstimateForm projectId="project" concept={concept} library={library} />);
  fireEvent.change(screen.getByLabelText("Estimate name"), { target: { value: "Partial" } });
  fireEvent.change(screen.getByLabelText("Gross floor area disposition"), { target: { value: "rate" } });
  fireEvent.change(screen.getByLabelText("Gross floor area cost code"), { target: { value: "floor-rate" } });
  fireEvent.change(screen.getByLabelText("Gross floor area disposition"), { target: { value: "unpriced" } });
  fireEvent.change(screen.getByLabelText("Gross floor area scope reason"), { target: { value: "Awaiting quote" } });
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Save estimate version" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Incomplete mapping");
  expect(screen.getByLabelText("Gross floor area scope reason")).toHaveValue("Awaiting quote");
  expect(JSON.parse(api.mock.calls[0][1].body).mappings[0].rate_item_id).toBeNull();
});

test("BOQ displays server money strings, coverage and unavailable amounts without zero defaults", () => {
  const estimate = { id: "estimate", project_id: "project", ordinal: 1, name: "Reference", currency: "PKR", coverage: { total: 4, priced: 2, unpriced: 1, unavailable: 1, excluded: 0, status: "incomplete" }, direct_subtotal: golden.expected.direct_subtotal, priced_subtotal: null, warnings: ["Synthetic rates; incomplete pricing"], assumptions: [], exclusions: [], additions: [{ kind: "tax", percent: "0", amount: null }], lines: [{ id: "line", kind: "slab_volume", quantity: null, unit: "m3", amount: null, unit_rate: null, reason: "Missing thickness", status: "unavailable", warnings: [] }] } as unknown as Estimate;
  render(<EstimateResults estimate={estimate} />);
  expect(screen.getByTestId("direct-subtotal")).toHaveTextContent(`PKR ${golden.expected.direct_subtotal}`);
  expect(screen.getByTestId("priced-subtotal")).toHaveTextContent("Unavailable");
  expect(screen.getByTestId("cost-slab_volume")).toHaveTextContent("Missing thickness");
  expect(screen.getByRole("link", { name: "Download BOQ CSV" })).toHaveAttribute("href", "/api/v1/projects/project/estimates/estimate/export/");
});
