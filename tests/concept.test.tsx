import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { Box3, Vector3 } from "three";
import { ConceptForm } from "@/components/concept-form";
import { canonicalBox } from "@/lib/concept-scene";
import type { ConceptElement } from "@/lib/concept-types";

const fixture = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/concept-baseline.json"), "utf8"));
const { api, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => vi.resetAllMocks());

function fillConcept() {
  for (const [label, value] of Object.entries({ "Concept name": "Office", "Plot width": "20", "Plot depth": "20", "Footprint width": "10", "Footprint depth": "8", "Storeys": "2", "Floor-to-floor height": "3" })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}
test("preview retains decimal input units and explicitly omits slab thickness", async () => {
  const preview = { content_hash: "from-server" }; api.mockResolvedValue(preview);
  const onPreview = vi.fn();
  render(<ConceptForm projectId="project" version={null} unit="m" onPreview={onPreview} onEdit={vi.fn()} />);
  fillConcept();
  fireEvent.change(screen.getByLabelText("Building units"), { target: { value: "ft" } });
  fireEvent.change(screen.getByLabelText("Footprint width"), { target: { value: "10.1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Preview concept" }));
  await waitFor(() => expect(onPreview).toHaveBeenCalledWith(preview));
  expect(api.mock.calls[0][0]).toBe("/projects/project/concept-models/preview/");
  const payload = JSON.parse(api.mock.calls[0][1].body);
  expect(payload.building).toEqual({ footprint_width: "10.1234", footprint_depth: "8", storeys: 2, floor_to_floor_height: "3", slab_thickness: null, unit: "ft", template: "rectangular" });
  expect(payload.plot.unit).toBe("m"); expect(push).not.toHaveBeenCalled();
});
test("save uses the persisted new version and server errors preserve inputs", async () => {
  api.mockRejectedValueOnce(new Error("Building footprint must fit within the plot"));
  api.mockResolvedValueOnce({ id: "new-version" });
  render(<ConceptForm projectId="project" version={null} unit="m" onPreview={vi.fn()} onEdit={vi.fn()} />);
  fillConcept();
  fireEvent.click(screen.getByRole("button", { name: "Save new version" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("fit within the plot");
  expect(screen.getByLabelText("Footprint width")).toHaveValue(10);
  expect(push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save new version" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/concept?version=new-version"));
  expect(api.mock.calls[1][0]).toBe("/projects/project/concept-models/");
  expect(refresh).toHaveBeenCalled();
});
test("Three mesh consumes canonical dimensions, center and element identity", () => {
  const source = fixture.input;
  const element: ConceptElement = {
    id: "canonical-element", key: "storey-2", name: "Storey 2", storey: 2,
    element_type: "storey_massing", source_type: "concept", method: "canonical", inputs: {},
    geometry: { primitive: "box", size_m: [source.footprint_width_m, source.floor_height_m, source.footprint_depth_m], center_m: ["0", "4.5", "0"], render: true },
  };
  const mesh = canonicalBox(element);
  const bounds = new Box3().setFromObject(mesh);
  expect(bounds.getSize(new Vector3()).toArray()).toEqual([10, 3, 8]);
  expect(bounds.min.y).toBe(3); expect(bounds.max.y).toBe(6);
  expect(mesh.userData.elementId).toBe(element.id);
  expect(mesh.name).toBe("storey-2");
  mesh.geometry.dispose(); mesh.material.dispose();
});
