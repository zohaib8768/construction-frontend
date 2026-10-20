import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import GettingStarted from "@/app/(workspace)/getting-started/page";
import Workspace from "@/app/(workspace)/layout";
import Overview from "@/app/(workspace)/projects/[id]/overview/page";
import Projects from "@/app/(workspace)/projects/page";
import ErrorPage from "@/app/error";
import { WorkflowGuide } from "@/components/workflow-guide";
import { FormError } from "@/components/form-error";
import { AuthForm } from "@/components/auth-form";
import type { Project } from "@/lib/types";

const { api, account, serverApi, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), account: vi.fn(), serverApi: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("@/lib/server", () => ({ account, serverApi }));
vi.mock("next/navigation", () => ({ usePathname: () => "/projects", useRouter: () => ({ push, refresh }) }));
vi.mock("@/components/assets", () => ({ Assets: () => <div>Saved project assets</div> }));
beforeEach(() => vi.resetAllMocks());

const project: Project = { id: "project", organization_id: "organization", name: "Practice project", currency: "PKR", region: "Pakistan", timezone: "Asia/Karachi", unit_preferences: "SI", status: "active", calendar: { working_weekdays: [0, 1, 2, 3, 4], hours_per_day: 8 }, role: "editor", created_at: "2026-10-15T00:00:00Z" };

test("scoped guide links to real project workflows and labels synthetic practice without creating records", () => {
  render(<WorkflowGuide project={project} canCreateProject={false} />);
  for (const [label, path] of Object.entries({ "Open concept workflow": "concept", "Open estimate workflow": "estimating", "Open schedule workflow": "schedule", "Open scenario workflow": "scenarios", "Open saved evidence and optional AI": "assistant", "Open IFC import and estimating": "ifc", "Open IFC revision review": "revisions" })) expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", `/projects/project/${path}`);
  expect(screen.getByText(/synthetic test data, not market prices/)).toBeInTheDocument(); expect(screen.getByText(/You can finish the core study without AI/)).toBeInTheDocument();
  const examples = screen.getByText("Show the synthetic practice inputs").closest("details")!; expect(examples).not.toHaveAttribute("open"); expect(examples).toHaveTextContent("20 × 20 m"); expect(examples).toHaveTextContent("This page does not populate a form or create a project");
  expect(screen.getByText("docs/24_CASE_STUDY_RUNBOOK.md")).toBeInTheDocument(); expect(screen.getByText("fixtures/case-study/")).toBeInTheDocument();
  expect(screen.queryByRole("form")).not.toBeInTheDocument(); expect(screen.queryByRole("button")).not.toBeInTheDocument(); expect(api).not.toHaveBeenCalled(); expect(serverApi).not.toHaveBeenCalled();
});

test("generic guide keeps project creation scoped to organization admins", () => {
  const view = render(<WorkflowGuide project={null} canCreateProject={false} />); expect(screen.getByRole("link", { name: "Choose an existing project" })).toHaveAttribute("href", "/projects"); expect(screen.queryByRole("link", { name: "Create a project" })).not.toBeInTheDocument();
  view.rerender(<WorkflowGuide project={null} canCreateProject />); expect(screen.getByRole("link", { name: "Create a project" })).toHaveAttribute("href", "/projects/new");
});

test("guide route checks current account and scoped project before showing its context", async () => {
  account.mockResolvedValue({ role: "admin" }); serverApi.mockResolvedValue(project);
  render(await GettingStarted({ searchParams: Promise.resolve({ project: "project" }) }));
  expect(account).toHaveBeenCalledTimes(1); expect(serverApi).toHaveBeenCalledExactlyOnceWith("/projects/project/"); expect(screen.getByRole("region", { name: "Guide project" })).toHaveTextContent("Practice project"); expect(api).not.toHaveBeenCalled();
});

test("generic guide needs no project, provider or evidence fetch and foreign access is not swallowed", async () => {
  account.mockResolvedValue({ role: "viewer" }); render(await GettingStarted({ searchParams: Promise.resolve({}) })); expect(serverApi).not.toHaveBeenCalled();
  serverApi.mockRejectedValue(new Error("Project not available")); await expect(GettingStarted({ searchParams: Promise.resolve({ project: "foreign" }) })).rejects.toThrow("Project not available"); expect(serverApi).toHaveBeenCalledWith("/projects/foreign/");
});

test("workspace provides a named navigation and programmatically focusable main destination", async () => {
  account.mockResolvedValue({ role: "viewer", organization_name: "Local organization", email: "reader@example.test" });
  render(await Workspace({ children: <h1>Current page</h1> }));
  expect(screen.getByRole("navigation", { name: "Workspace navigation" })).toContainElement(screen.getByRole("link", { name: "Getting started" }));
  expect(within(screen.getByRole("navigation", {name: "Workspace navigation"})).getAllByRole("link").map(link => link.textContent)).toEqual(["Getting started", "Projects", "Chat history"]);
  expect(screen.queryByRole("link", {name: "Project agent"})).not.toBeInTheDocument();
  const main = screen.getByRole("main"); expect(main).toHaveAttribute("id", "main-content"); expect(main).toHaveAttribute("tabindex", "-1"); main.focus(); expect(main).toHaveFocus();
});

test("overview guide link retains project context and project directory describes current capabilities", async () => {
  serverApi.mockImplementation(async (path: string) => path.endsWith("/assets/") ? [] : project);
  const view = render(await Overview({ params: Promise.resolve({ id: "project" }) })); expect(screen.getByRole("link", { name: "Follow the project guide" })).toHaveAttribute("href", "/getting-started?project=project"); view.unmount();
  account.mockResolvedValue({ role: "admin" }); serverApi.mockResolvedValue({ items: [], total: 0 }); render(await Projects({ searchParams: Promise.resolve({}) }));
  expect(screen.getByRole("link", { name: "Open the workflow guide" })).toHaveAttribute("href", "/getting-started"); expect(screen.queryByText(/will arrive in later phases/)).not.toBeInTheDocument(); expect(screen.getByText(/AI is optional/)).toBeInTheDocument();
});

test("server form errors receive focus only when present and retain their actionable message", () => {
  const view = render(<FormError id="form-error" message="" />); expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  view.rerender(<FormError id="form-error" message="Review the source timezone." />); expect(screen.getByRole("alert")).toHaveFocus(); expect(screen.getByRole("alert")).toHaveAttribute("id", "form-error"); expect(screen.getByRole("alert")).toHaveAttribute("tabindex", "-1");
});

test("login validation error moves keyboard focus to the alert and leaves inputs for correction", async () => {
  api.mockRejectedValue(new Error("Invalid email or password")); render(<AuthForm />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "reader@example.test" } }); fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-wrong-password" } }); fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  const error = await screen.findByRole("alert"); await waitFor(() => expect(error).toHaveFocus()); expect(screen.getByLabelText("Email")).toHaveValue("reader@example.test"); expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Use at least 12 characters."); expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
});

test("workspace load error exposes focused explanation, safe reload and a return path", () => {
  const reset = vi.fn(); render(<ErrorPage reset={reset} />); expect(screen.getByRole("alert")).toHaveFocus(); expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  fireEvent.click(screen.getByRole("button", { name: "Try again" })); expect(reset).toHaveBeenCalledOnce(); expect(screen.getByRole("link", { name: "Back to projects" })).toHaveAttribute("href", "/projects");
});
