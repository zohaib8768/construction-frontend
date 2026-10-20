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
