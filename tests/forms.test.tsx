import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AuthForm } from "@/components/auth-form";
import { ProjectForm } from "@/components/project-form";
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
  fireEvent.change(screen.getByLabelText("Project name"), {target: {value: "Office"}});
  fireEvent.click(screen.getByLabelText("Saturday"));
  fireEvent.click(screen.getByRole("button", {name: "Create project"}));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/saved/overview"));
  const payload = JSON.parse(api.mock.calls[0][1].body);
  expect(payload.calendar.working_weekdays).toEqual([0,1,2,3,4,5]); expect(payload.currency).toBe("PKR");
});
test("project validation errors preserve entered information", async () => {
  api.mockRejectedValue(new Error("Use a valid IANA timezone")); render(<ProjectForm />);
  fireEvent.change(screen.getByLabelText("Project name"), {target: {value: "My project"}});
  fireEvent.click(screen.getByRole("button", {name: "Create project"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("IANA timezone");
  expect(screen.getByLabelText("Project name")).toHaveValue("My project");
});
