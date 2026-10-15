import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { ScheduleImport } from "@/components/schedule-import";
import { CalendarForm } from "@/components/calendar-form";
import { ScheduleForm } from "@/components/schedule-form";
import { ScheduleResults } from "@/components/schedule-results";
import type { Project } from "@/lib/types";
import type { ConceptVersion } from "@/lib/concept-types";
import type { CalendarVersion, Graph, Schedule } from "@/lib/scheduling-types";

const { api, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => vi.resetAllMocks());
const graph = { id: "graph", ordinal: 1, name: "Graph", activities: [{ id: "activity", key: "A", name: "Area work", duration_workdays: null }] } as Graph;
const calendar = { id: "calendar", ordinal: 1, name: "Weekdays" } as CalendarVersion;
const concept = { id: "model", snapshot: { quantities: [{ id: "quantity", kind: "gross_floor_area", value: "100", unit: "m2" }] } } as ConceptVersion;

test("graph import retains errors, declares source classification and sends both files", async () => {
  api.mockRejectedValue(new Error("Dependency cycle")); render(<ScheduleImport projectId="project" />);
  fireEvent.change(screen.getByLabelText("Graph name"), { target: { value: "My graph" } });
  fireEvent.change(screen.getByLabelText("Activity source"), { target: { value: "User plan" } });
  expect(screen.getByLabelText("Source classification")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Source classification"), { target: { value: "true" } });
  fireEvent.submit(screen.getByRole("form", { name: "Import activity graph" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Dependency cycle");
  expect(screen.getByLabelText("Graph name")).toHaveValue("My graph");
  const body = api.mock.calls[0][1].body as FormData;
  expect(JSON.parse(String(body.get("metadata")))).toEqual({ name: "My graph", source: "User plan", is_demo_data: true });
  expect(body.get("activities")).toBeInstanceOf(File); expect(body.get("dependencies")).toBeInstanceOf(File);
});

test("calendar saves explicit weekdays, holidays and timezone", async () => {
  api.mockResolvedValue({ id: "new-calendar" });
  render(<CalendarForm project={{ id: "project", timezone: "Asia/Karachi", calendar: { working_weekdays: [0, 1, 2, 3, 4], hours_per_day: 8 } } as Project} />);
  fireEvent.change(screen.getByLabelText("Calendar name"), { target: { value: "Holiday calendar" } });
  fireEvent.change(screen.getByLabelText("Holidays"), { target: { value: "2026-10-19, 2026-12-25" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /reviewed the working week/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save calendar version" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/schedule?calendar=new-calendar"));
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ name: "Holiday calendar", holidays: ["2026-10-19", "2026-12-25"], timezone: "Asia/Karachi", hours_per_day: 8, working_weekdays: [0, 1, 2, 3, 4] });
});

test("quantity duration mapping preserves decimal productivity, unit and reason", async () => {
  api.mockResolvedValue({ id: "run" }); render(<ScheduleForm projectId="project" graph={graph} calendar={calendar} concept={concept} />);
  expect(screen.getByLabelText("A duration source")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Schedule name"), { target: { value: "Plan" } });
  fireEvent.change(screen.getByLabelText("Schedule start date"), { target: { value: "2026-10-16" } });
  fireEvent.change(screen.getByLabelText("A duration source"), { target: { value: "quantity" } });
  fireEvent.change(screen.getByLabelText("A daily productivity (m2/workday)"), { target: { value: "30.123456" } });
  fireEvent.change(screen.getByLabelText("A duration scope reason"), { target: { value: "Area finishing only" } });
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Save schedule run" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/schedule?run=run"));
  expect(JSON.parse(api.mock.calls[0][1].body).duration_mappings).toEqual([{ activity_id: "activity", quantity_id: "quantity", daily_productivity: "30.123456", unit: "m2", reason: "Area finishing only" }]);
});

test("leaving missing duration unresolved submits no inferred rate and retains errors", async () => {
  api.mockRejectedValue(new Error("Check scope")); render(<ScheduleForm projectId="project" graph={graph} calendar={calendar} concept={null} />);
  fireEvent.change(screen.getByLabelText("Schedule name"), { target: { value: "Partial" } }); fireEvent.change(screen.getByLabelText("Schedule start date"), { target: { value: "2026-10-16" } });
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Save schedule run" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Check scope");
  expect(JSON.parse(api.mock.calls[0][1].body).duration_mappings).toEqual([]);
  expect(screen.getByLabelText("Schedule name")).toHaveValue("Partial");
});

test("incomplete result displays unavailable dates and no Gantt", () => {
  render(<ScheduleResults schedule={{ ordinal: 1, name: "Partial", status: "incomplete", project_duration_workdays: null, project_finish_date: null, critical_activities: [], critical_dependencies: [], lines: [{ key: "A", name: "Missing", predecessors: [], duration_workdays: null, earliest_start: null, earliest_finish: null, latest_start: null, latest_finish: null, total_float: null, critical: null, evidence: {} }], warnings: ["Duration unavailable"], calendar_snapshot: { content_hash: "hash", working_weekdays: [0, 1, 2, 3, 4], holidays: [], hours_per_day: 8, timezone: "Asia/Karachi" }, assumptions: [], exclusions: [], settings_snapshot: {} } as unknown as Schedule} />);
  expect(screen.getByTestId("schedule-duration")).toHaveTextContent("Unavailable"); expect(screen.getByTestId("schedule-finish")).toHaveTextContent("Unavailable");
  expect(screen.queryByRole("img")).not.toBeInTheDocument(); expect(screen.getByTestId("schedule-A")).toHaveTextContent("Unavailable");
});
