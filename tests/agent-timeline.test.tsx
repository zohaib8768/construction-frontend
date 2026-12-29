import {fireEvent, render, screen, within} from "@testing-library/react";
import {expect, test, vi} from "vitest";
import {AgentTimeline} from "@/components/agent-timeline";
import type {AgentEvent} from "@/lib/agent-types";

const read: AgentEvent = {id: "read", kind: "tool", state: "completed", created_at: "", tool: {name: "read", group: "projects", title: "Read project", method: "GET", path: "/api/v1/projects/{project_id}/", confirmation_required: false, multipart: false, artifact: false}, result: {status: "completed", http_status: 200, source: "/api/v1/projects/00000000-0000-0000-0000-000000000001/", facts: [{index: 0, pointer: "/currency", value: "PKR"}]}};
const props = {compact: true, projectId: "", canWrite: false, busy: false, onConfirm: vi.fn(), onCancel: vi.fn(), onCheckJob: vi.fn()};

test("compact activity is collapsed, with exact saved evidence available on expansion", () => {
 render(<AgentTimeline {...props} events={[read]} />);
 expect(screen.getByText("Read project")).not.toBeVisible();
 fireEvent.click(screen.getByText("Activity", {exact: true}));
 expect(screen.getByText("Read project")).toBeVisible();
 expect(screen.getByText('"PKR"')).not.toBeVisible();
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

test("the agent's answer precedes optional project links and cited values", () => {
 const id = "00000000-0000-0000-0000-000000000001";
 const list: AgentEvent = {...read, tool: {...read.tool!, path: "/api/v1/projects/"}, result: {status: "completed", data: {items: [{id, name: "Saved office"}], total: 1}}};
 const reply = "You have one saved project, Saved office.";
 const answer: AgentEvent = {id: "answer", kind: "guidance", state: "completed", created_at: "", message: reply, facts: [{index: 0, pointer: "/total", value: 1}]};
 render(<AgentTimeline {...props} events={[list, answer]} />);
 const prose = screen.getByText(reply);
 const project = screen.getByRole("link", {name: "Saved office"});
 expect(prose.compareDocumentPosition(project) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(screen.getByText("/total")).not.toBeVisible();
 fireEvent.click(screen.getByText("Activity and sources"));
 expect(screen.getByText("/total")).toBeVisible();
});

test("project results form a single reply with one disclosure for activity and sources", () => {
 const id = "00000000-0000-0000-0000-000000000001";
 const events: AgentEvent[] = [
   {id: "user", kind: "message", state: "completed", created_at: "", text: "Show my projects"},
   {id: "group", kind: "inspect", state: "completed", created_at: "", inspection: {group: "projects"}},
   {id: "schema", kind: "inspect", state: "completed", created_at: "", inspection: {name: "list"}},
   {...read, tool: {...read.tool!, title: "List Projects", path: "/api/v1/projects/"}, result: {status: "completed", data: {items: [{id, name: "Saved office"}], total: 1}}},
   {id: "answer", kind: "guidance", state: "completed", created_at: "", guidance_only: false, message: "Exact saved tool evidence is shown below.", facts: [{index: 0, pointer: "/total", value: 1}]},
 ];
 render(<AgentTimeline {...props} events={events} />);
 const reply = within(screen.getByRole("article", {name: "Assistant reply"}));
 expect(reply.getByRole("link", {name: "Saved office"})).toBeVisible();
 expect(reply.queryByText("Exact saved tool evidence is shown below.")).not.toBeInTheDocument();
 for (const step of reply.getAllByText("Checked available tools")) expect(step).not.toBeVisible();
 expect(reply.getByText("/total")).not.toBeVisible();
 fireEvent.click(reply.getByText("Activity and sources"));
 expect(reply.getByRole("cell", {name: "1"})).toBeVisible();
 expect(reply.getByText("List Projects")).toBeVisible();
});

test("new turns keep their own replies and approvals are visible without opening activity", () => {
 const events: AgentEvent[] = [
   {id: "first", kind: "message", state: "completed", created_at: "", text: "Show my projects"},
   {...read, tool: {...read.tool!, path: "/api/v1/projects/"}, result: {status: "completed", data: {items: [], total: 0}}},
   {id: "second", kind: "message", state: "completed", created_at: "", text: "Create a project"},
   {id: "confirm", kind: "tool", state: "pending", created_at: "", tool: {...read.tool!, method: "POST", title: "Create project"}, input_hash: "saved"},
 ];
 render(<AgentTimeline {...props} events={events} />);
 const [first, second] = screen.getAllByRole("article", {name: "Assistant reply"});
 expect(within(first).getByText(/No projects found/)).toBeVisible();
 const action = within(second).getByRole("button", {name: "Confirm action"});
 expect(action).toBeVisible();
 expect(action).toBeDisabled();
 fireEvent.click(within(second).getByLabelText("I reviewed these details and want to run this action"));
 expect(action).toBeEnabled();
});
