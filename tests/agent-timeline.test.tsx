import {fireEvent, render, screen} from "@testing-library/react";
import {expect, test, vi} from "vitest";
import {AgentTimeline} from "@/components/agent-timeline";
import type {AgentEvent} from "@/lib/agent-types";

const read: AgentEvent = {id: "read", kind: "tool", state: "completed", created_at: "", tool: {name: "read", group: "projects", title: "Read project", method: "GET", path: "/api/v1/projects/{project_id}/", confirmation_required: false, multipart: false, artifact: false}, result: {status: "completed", http_status: 200, source: "/api/v1/projects/00000000-0000-0000-0000-000000000001/", facts: [{index: 0, pointer: "/currency", value: "PKR"}]}};
const props = {compact: true, projectId: "", canWrite: false, busy: false, onConfirm: vi.fn(), onCancel: vi.fn(), onCheckJob: vi.fn()};

test("compact activity is collapsed, with exact saved evidence available on expansion", () => {
 render(<AgentTimeline {...props} events={[read]} />);
 expect(screen.getByText("Done")).toBeVisible();
 expect(screen.getByRole("cell", {name: '"PKR"'})).not.toBeVisible();
 fireEvent.click(screen.getByText("Read project"));
 expect(screen.getByRole("cell", {name: '"PKR"'})).toBeVisible();
 expect(screen.getByRole("link", {name: "Source"})).toHaveAttribute("href", read.result!.source);
 fireEvent.click(screen.getByText("Read project"));
 expect(screen.getByRole("cell", {name: '"PKR"'})).not.toBeVisible();
});

test("copy uses the saved assistant message and never interprets text as HTML", async () => {
 const writeText = vi.fn().mockResolvedValue(undefined);
 Object.defineProperty(navigator, "clipboard", {value: {writeText}, configurable: true});
 render(<AgentTimeline {...props} events={[{id: "answer", kind: "guidance", state: "completed", created_at: "", message: '<script>alert("untrusted")</script>', guidance_only: true}]} />);
 expect(screen.getByText('<script>alert("untrusted")</script>')).toBeVisible();
 expect(document.querySelector("script")).toBeNull();
 fireEvent.click(screen.getByRole("button", {name: "Copy response"}));
 await screen.findByRole("button", {name: "Response copied"});
 expect(writeText).toHaveBeenCalledWith('<script>alert("untrusted")</script>');
});

test("project-list results are readable without expanding technical tool details", () => {
 const id = "00000000-0000-0000-0000-000000000001";
 const event: AgentEvent = {...read, tool: {...read.tool!, path: "/api/v1/projects/"}, result: {status: "completed", data: {items: [{id, name: "Saved office", region: "Pakistan", currency: "PKR"}], total: 1}}};
 render(<AgentTimeline {...props} events={[event]} />);
 expect(screen.getByRole("link", {name: "Saved office"})).toBeVisible();
 expect(screen.getByRole("link", {name: "Saved office"})).toHaveAttribute("href", `/projects/${id}/overview`);
 expect(screen.getByText("Pakistan · PKR")).toBeVisible();
});

test("empty project lists give an honest next step without fabricated project cards", () => {
 render(<AgentTimeline {...props} events={[{...read, tool: {...read.tool!, path: "/api/v1/projects/"}, result: {status: "completed", data: {items: [], total: 0}}}]} />);
 expect(screen.getByText(/No projects found/)).toBeVisible();
 expect(screen.getByRole("link", {name: "Create a project"})).toHaveAttribute("href", "/projects/new");
});

test("project answers keep their readable result visible and move audit tables behind source details", () => {
 const events: AgentEvent[] = [{...read, tool: {...read.tool!, path: "/api/v1/projects/"}, result: {status: "completed", data: {items: [], total: 0}}}, {id: "answer", kind: "guidance", state: "completed", created_at: "", guidance_only: false, message: "Exact saved tool evidence is shown below.", facts: [{index: 0, pointer: "/total", value: 0}]}];
 render(<AgentTimeline {...props} events={events} />);
 expect(screen.getByText(/Your saved projects are listed above/)).toBeVisible();
 expect(screen.getByText(/No projects found/)).toBeVisible();
 expect(screen.getByRole("cell", {name: "0", hidden: true})).not.toBeVisible();
 fireEvent.click(screen.getByText("Sources and exact values"));
 expect(screen.getByRole("cell", {name: "0"})).toBeVisible();
});
