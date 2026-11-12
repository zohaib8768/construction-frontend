import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AuthForm } from "@/components/auth-form";
import { ProjectForm } from "@/components/project-form";
import type { Project } from "@/lib/types";
import { currencies } from "@/lib/project-options.json";
import contract from "@/contracts/openapi.json";
const { api, push, refresh } = vi.hoisted(() => ({api: vi.fn(), push: vi.fn(), refresh: vi.fn()}));
vi.mock("@/lib/api", () => ({api}));
vi.mock("next/navigation", () => ({useRouter: () => ({push, refresh})}));
beforeEach(() => vi.resetAllMocks());
test("login displays a server error and allows another attempt", async () => {
  api.mockRejectedValue(new Error("Invalid email or password")); render(<AuthForm />);
  fireEvent.change(screen.getByLabelText("Email"), {target: {value: "owner@example.com"}});
  fireEvent.change(screen.getByLabelText("Password"), {target: {value: "long-wrong-password"}});
  fireEvent.click(screen.getByRole("button", {name: "Sign in"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  expect(push).not.toHaveBeenCalled(); expect(screen.getByRole("button", {name: "Sign in"})).toBeEnabled();
});
test("project form submits explicit calendar and navigates to the saved project", async () => {
  api.mockResolvedValue({id: "saved"}); render(<ProjectForm />);
  expect(screen.getByRole("combobox", {name: "Currency code"})).toHaveValue("PKR");
  expect(screen.getByRole("combobox", {name: "Region"})).toHaveValue("Pakistan");
  expect(screen.getByRole("combobox", {name: "Timezone"})).toHaveValue("Asia/Karachi");
  fireEvent.change(screen.getByLabelText("Project name"), {target: {value: "Office"}});
  fireEvent.click(screen.getByLabelText("Saturday"));
  fireEvent.click(screen.getByRole("button", {name: "Create project"}));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/saved/overview"));
  const payload = JSON.parse(api.mock.calls[0][1].body);
  expect(payload.calendar.working_weekdays).toEqual([0,1,2,3,4,5]); expect(payload.currency).toBe("PKR");
});
test("project dropdowns submit independently selected currency, region and timezone", async () => {
  api.mockResolvedValue({id: "selected"}); render(<ProjectForm />);
  fireEvent.change(screen.getByLabelText("Project name"), {target: {value: "International office"}});
  fireEvent.change(screen.getByRole("combobox", {name: "Currency code"}), {target: {value: "USD"}});
  fireEvent.change(screen.getByRole("combobox", {name: "Region"}), {target: {value: "United Arab Emirates"}});
  fireEvent.change(screen.getByRole("combobox", {name: "Timezone"}), {target: {value: "UTC"}});
  fireEvent.click(screen.getByRole("button", {name: "Create project"}));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/selected/overview"));
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({currency: "USD", region: "United Arab Emirates", timezone: "UTC"});
});
test("editing keeps a saved custom region and timezone alias when only the name changes", async () => {
  const project: Project = {id: "existing", organization_id: "org", created_at: "2026-11-11T00:00:00Z", role: "manager", name: "Existing project", currency: "USD", region: "Punjab, Pakistan", timezone: "US/Eastern", unit_preferences: "imperial", status: "active", calendar: {working_weekdays: [0,1,2,3,4], hours_per_day: 8}};
  api.mockResolvedValue(project); render(<ProjectForm project={project} />);
  expect(screen.getByRole("combobox", {name: "Region"})).toHaveValue(project.region);
  expect(screen.getByRole("combobox", {name: "Timezone"})).toHaveValue(project.timezone);
  fireEvent.change(screen.getByLabelText("Project name"), {target: {value: "Renamed project"}});
  fireEvent.click(screen.getByRole("button", {name: "Save changes"}));
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(api.mock.calls[0][0]).toBe("/projects/existing/");
  expect(api.mock.calls[0][1].method).toBe("PUT");
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({name: "Renamed project", currency: "USD", region: project.region, timezone: project.timezone, unit_preferences: "imperial"});
});
test("currency choices match the supported project API contract", () => {
  expect(currencies).toEqual(contract.components.schemas.ProjectInput.properties.currency.enum);
});
test("project validation errors preserve entered information", async () => {
  api.mockRejectedValue(new Error("Use a valid IANA timezone")); render(<ProjectForm />);
  fireEvent.change(screen.getByLabelText("Project name"), {target: {value: "My project"}});
  fireEvent.click(screen.getByRole("button", {name: "Create project"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("IANA timezone");
  expect(screen.getByLabelText("Project name")).toHaveValue("My project");
});
