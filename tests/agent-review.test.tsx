import {render, screen, within} from "@testing-library/react";
import {expect, test, vi} from "vitest";
import {AgentTimeline} from "@/components/agent-timeline";
import {reviewSections} from "@/lib/agent-review";
import type {AgentEvent} from "@/lib/agent-types";

const concept = {
 path: {project_id: "00000000-0000-0000-0000-000000000001"},
 query: {},
 body: {
  name: "Gulberg office",
  parent_version_id: "00000000-0000-0000-0000-000000000002",
  plot: {width: "25", depth: "32.67", unit: "ft"},
  building: {footprint_width: "20", footprint_depth: "24", storeys: 1, floor_to_floor_height: "3.2", unit: "m", template: "rectangular"},
  setbacks: {front: {value: "1.5", unit: "m"}},
 },
};

test("nested inputs become labelled sections with units, and identifiers are left out", () => {
 const sections = reviewSections(concept);
 expect(sections[0]).toEqual({title: "", rows: [{label: "Name", value: "Gulberg office"}]});
 expect(sections[1]).toEqual({title: "Plot", rows: [{label: "Width", value: "25 ft"}, {label: "Depth", value: "32.67 ft"}]});
 expect(sections[2].title).toBe("Building");
 expect(sections[2].rows).toContainEqual({label: "Floor to floor height", value: "3.2 m"});
 expect(sections[2].rows).toContainEqual({label: "Storeys", value: "1"});
 expect(sections[3]).toEqual({title: "Setbacks", rows: [{label: "Front", value: "1.5 m"}]});
 expect(JSON.stringify(sections)).not.toMatch(/0000|parent/i);
});

test("lists show names or a count, booleans read as yes/no and hashes are hidden", () => {
 const sections = reviewSections({body: {
  activities: [{name: "Excavation"}, {name: "Footings"}],
  dependencies: [{from: 1, to: 2}],
  include_weekends: false,
  source_sha256: "a".repeat(64),
  checksum: "abc",
 }});
 expect(sections[0].rows).toEqual([
  {label: "Activities", value: "Excavation, Footings"},
  {label: "Dependencies", value: "1 item"},
  {label: "Include weekends", value: "No"},
 ]);
});

test("the approval card shows reviewable details and keeps hashes inside technical details", () => {
 const event: AgentEvent = {id: "p", kind: "tool", state: "pending", created_at: "", tool: {name: "save_concept", group: "design", title: "Save concept", method: "POST", path: "/api/v1/projects/{project_id}/concept-models/", confirmation_required: true, multipart: false, artifact: false}, arguments: concept, input_hash: "b".repeat(64), acknowledgements: [], expires_at: "2099-01-01T00:00:00Z"};
 render(<AgentTimeline compact={false} projectId="" canWrite busy={false} events={[event]} onConfirm={vi.fn()} onCancel={vi.fn()} onCheckJob={vi.fn()} />);
 const details = screen.getByLabelText("Details to review");
 expect(within(details).getByText("Plot")).toBeVisible();
 expect(within(details).getByText("25 ft")).toBeVisible();
 expect(within(details).getByText("Floor to floor height")).toBeVisible();
 expect(details.textContent).not.toContain("0000");
 expect(screen.getByText(/Input SHA-256/)).not.toBeVisible();
});
