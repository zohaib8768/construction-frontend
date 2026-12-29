import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AgentWidgetProvider } from "@/components/agent-widget";
import { AgentConsole } from "@/components/agent-console";
import type { AgentConversation } from "@/lib/agent-types";
import type { StreamEvent } from "@/lib/agent-stream";
const {api, route} = vi.hoisted(() => ({api: vi.fn(), route: {path: "/projects"}}));
vi.mock("@/lib/api", () => ({api}));
// Stream calls go through the same mock as other requests; a test's mock may emit live events.
vi.mock("@/lib/agent-stream", async importOriginal => ({
 ...await importOriginal<typeof import("@/lib/agent-stream")>(),
 streamAgent: (path: string, body: unknown, onEvent: unknown) => api(path, {method: "POST", ...(body === undefined ? {} : {body: JSON.stringify(body)})}, onEvent),
 streamMessage: (id: string, body: unknown, onEvent: unknown) => api(`/agent/conversations/${id}/messages/stream/`, {method: "POST", body: JSON.stringify(body)}, onEvent),
}));
vi.mock("next/navigation", () => ({usePathname: () => route.path, useRouter: () => ({push: vi.fn(), refresh: vi.fn()})}));
vi.mock("@/components/concept-viewer", () => ({ConceptViewer: () => null}));
beforeEach(() => {vi.resetAllMocks(); route.path = "/projects";});
const conversation: AgentConversation = {id: "c", title: "Existing chat", project_id: null, revision: 0, busy: false, events: [], attachments: []};
function initialReads() {api.mockImplementation(async (path: string) => {
 if (path === "/projects/?limit=100") return {items: []};
 if (path === "/agent/conversations/") return {items: [conversation]};
 if (path === "/agent/tools/") return {tools: [], exclusions: ["Sign-in and passwords are excluded"]};
 if (path === "/agent/conversations/c/") return conversation;
 throw new Error("Unexpected request " + path);
});}

test("launcher is idle until opened and immediately offers one composer without setup or account controls", async () => {
 initialReads(); render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
 expect(api).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"}));
 const message = await screen.findByLabelText("Message", {exact: true});
 expect(message).toBeVisible(); await waitFor(() => expect(message).toHaveFocus());
 expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
 expect(screen.queryByRole("textbox", {name: "New conversation title"})).not.toBeInTheDocument();
 expect(screen.queryByText(/Sign-in and passwords/)).not.toBeInTheDocument();
 expect(api.mock.calls).toHaveLength(3);
});

test("minimize, Escape and navigation keep draft and mounted conversation without creating API requests", async () => {
 initialReads(); const {rerender} = render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"}));
 const message = await screen.findByLabelText("Message", {exact: true}); fireEvent.change(message, {target: {value: "My draft"}});
 fireEvent.keyDown(message, {key: "Escape"}); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
 expect(screen.getByRole("button", {name: "Open project agent"})).toHaveFocus();
 route.path = "/getting-started"; rerender(<AgentWidgetProvider><h1>Guide</h1></AgentWidgetProvider>);
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"}));
 expect(screen.getByLabelText("Message", {exact: true})).toHaveValue("My draft"); expect(api.mock.calls).toHaveLength(3);
});

test("previous chat resumes on demand and new chat needs no title, project selection or API mutation", async () => {
 initialReads(); render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"})); await screen.findByLabelText("Message", {exact: true});
 fireEvent.click(screen.getByRole("button", {name: "Chat history"}));
 const previous = await screen.findByRole("button", {name: "Existing chat"}); await waitFor(() => expect(previous).toBeEnabled()); fireEvent.click(previous);
 await screen.findByRole("region", {name: "Agent conversation"});
 fireEvent.click(screen.getByRole("button", {name: "New chat"}));
 expect(screen.getByRole("heading", {name: "How can I help?"})).toBeVisible();
 expect(api.mock.calls.every(([,options]) => !options?.method || options.method === "GET")).toBe(true);
});

test("first message automatically creates a page-scoped chat; retry preserves conversation and request ID", async () => {
 const projectId = "00000000-0000-0000-0000-000000000001";
 api.mockResolvedValueOnce({...conversation, project_id: projectId}).mockRejectedValueOnce(new Error("Disconnected")).mockResolvedValueOnce({...conversation, project_id: projectId});
 render(<AgentConsole embedded projects={[]} conversations={[]} catalog={{tools: [], exclusions: []}} initialProject={projectId} pageProject={projectId} />);
 fireEvent.change(screen.getByLabelText("Message", {exact: true}), {target: {value: "Show my models"}});
 fireEvent.submit(screen.getByRole("form", {name: "Send agent message"})); await screen.findByRole("alert");
 expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({title: "Show my models", project_id: projectId});
 const first = JSON.parse(api.mock.calls[1][1].body);
 api.mockResolvedValueOnce({...conversation, project_id: projectId}).mockResolvedValueOnce({id: projectId, name: "Page project", currency: "PKR", role: "editor"});
 fireEvent.submit(screen.getByRole("form", {name: "Send agent message"}));
 await waitFor(() => expect(screen.getByLabelText("Message", {exact: true})).toHaveValue(""));
 expect(api.mock.calls.filter(([path]) => path === "/agent/conversations/")).toHaveLength(1);
 expect(JSON.parse(api.mock.calls[3][1].body).client_request_id).toBe(first.client_request_id);
});

test("loading failures can retry without creating conversations or running inference", async () => {
 api.mockRejectedValueOnce(new Error("API unavailable")).mockResolvedValue({items: []});
 render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"})); expect(await screen.findByRole("alert")).toHaveTextContent("API unavailable");
 initialReads(); fireEvent.click(screen.getByRole("button", {name: "Retry opening chat"})); await screen.findByLabelText("Message", {exact: true});
 expect(api.mock.calls.every(([,options]) => !options?.method)).toBe(true);
});


test("reference-style history search filters sessions and can close without discarding the draft", async () => {
 initialReads(); render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"}));
 const message = await screen.findByLabelText("Message", {exact: true});
 fireEvent.change(message, {target: {value: "Keep my draft"}});
 fireEvent.click(screen.getByRole("button", {name: "Chat history"}));
 const previous = await screen.findByRole("button", {name: "Existing chat"}); await waitFor(() => expect(previous).toBeEnabled());
 fireEvent.change(screen.getByLabelText("Search chats"), {target: {value: "missing"}});
 expect(screen.queryByRole("button", {name: "Existing chat"})).not.toBeInTheDocument();
 expect(screen.getByText("No matching conversations.")).toBeVisible();
 fireEvent.change(screen.getByLabelText("Search chats"), {target: {value: "EXISTING"}});
 expect(screen.getByRole("button", {name: "Existing chat"})).toBeVisible();
 fireEvent.click(screen.getByRole("button", {name: "Close chat history"}));
 expect(message).toHaveValue("Keep my draft");
 expect(screen.queryByRole("navigation", {name: "Previous chats"})).not.toBeInTheDocument();
});

test("suggestions prepare a message, Shift+Enter/IME do not send, and Enter uses the same first-message path", async () => {
 initialReads(); render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
 fireEvent.click(screen.getByRole("button", {name: "Open project agent"}));
 const message = await screen.findByLabelText("Message", {exact: true});
 fireEvent.click(screen.getByRole("button", {name: "Help me create a building concept"}));
 expect(message).toHaveValue("Help me create a building concept"); expect(message).toHaveFocus();
 expect(api.mock.calls).toHaveLength(3);
 fireEvent.keyDown(message, {key: "Enter", shiftKey: true});
 fireEvent.keyDown(message, {key: "Enter", isComposing: true});
 expect(api.mock.calls).toHaveLength(3);
 api.mockResolvedValueOnce(conversation).mockResolvedValueOnce(conversation);
 fireEvent.keyDown(message, {key: "Enter"});
 await waitFor(() => expect(message).toHaveValue(""));
 expect(JSON.parse(api.mock.calls[4][1].body).text).toBe("Help me create a building concept");
});

test("panel width is keyboard-resizable with bounded dimensions and no API mutations", async () => {
 const prior = window.innerWidth; Object.defineProperty(window, "innerWidth", {value: 1440, configurable: true});
 try {
   initialReads(); render(<AgentWidgetProvider><h1>Projects</h1></AgentWidgetProvider>);
   fireEvent.click(screen.getByRole("button", {name: "Open project agent"})); await screen.findByLabelText("Message", {exact: true});
   const handle = screen.getByRole("button", {name: "Resize agent panel"});
   const workspace = handle.closest(".agent-workspace") as HTMLElement;
   fireEvent.keyDown(handle, {key: "End"}); expect(workspace.style.getPropertyValue("--agent-panel-width")).toBe("680px");
   fireEvent.keyDown(handle, {key: "Home"}); expect(workspace.style.getPropertyValue("--agent-panel-width")).toBe("340px");
   fireEvent.keyDown(handle, {key: "ArrowLeft"}); expect(workspace.style.getPropertyValue("--agent-panel-width")).toBe("372px");
   fireEvent.keyDown(handle, {key: "ArrowRight"}); expect(workspace.style.getPropertyValue("--agent-panel-width")).toBe("340px");
   expect(api.mock.calls).toHaveLength(3);
 } finally {Object.defineProperty(window, "innerWidth", {value: prior, configurable: true});}
});

test("Enter immediately clears the composer, shows one sent bubble and preserves the next draft", async () => {
 let finish!: (value: AgentConversation) => void;
 api.mockImplementation(() => new Promise<AgentConversation>(resolve => {finish = resolve;}));
 render(<AgentConsole embedded projects={[]} conversations={[]} catalog={{tools: [], exclusions: []}} initialConversation={conversation} />);
 const input = screen.getByLabelText("Message", {exact: true});
 fireEvent.change(input, {target: {value: "Show my projects"}});
 fireEvent.keyDown(input, {key: "Enter"});
 expect(input).toHaveValue(""); expect(screen.getByText("Show my projects")).toBeVisible();
 expect(screen.getByRole("button", {name: "Send message"})).toBeDisabled();
 fireEvent.change(input, {target: {value: "My next question"}});
 fireEvent.keyDown(input, {key: "Enter"}); expect(api).toHaveBeenCalledTimes(1);
 const id = JSON.parse(api.mock.calls[0][1].body).client_request_id;
 await act(async () => finish({...conversation, events: [{id: "saved", client_request_id: id, kind: "message", state: "completed", created_at: "", text: "Show my projects"}]}));
 expect(input).toHaveValue("My next question");
 expect(screen.getAllByText("Show my projects")).toHaveLength(1);
 expect(screen.getByRole("button", {name: "Send message"})).toBeEnabled();
});

test("reopening a busy conversation refreshes saved progress without sending another message", async () => {
 vi.useFakeTimers();
 try {
  api.mockResolvedValue({...conversation, events: [{id: "answer", kind: "guidance", state: "completed", created_at: "", message: "Which project?"}]});
  render(<AgentConsole embedded projects={[]} conversations={[]} catalog={{tools: [], exclusions: []}} initialConversation={{...conversation, busy: true}} />);
  expect(screen.getByText("Working on your request", {exact: true})).toBeVisible();
  await act(async () => {await vi.advanceTimersByTimeAsync(1000);});
  expect(screen.getByText("Which project?")).toBeVisible();
  expect(screen.getByText("Ready to help")).toBeVisible();
  expect(api.mock.calls[0][0]).toBe("/agent/conversations/c/");
  expect(api.mock.calls[0][1].method).toBeUndefined();
  await act(async () => {await vi.advanceTimersByTimeAsync(6000);});
  expect(api).toHaveBeenCalledTimes(1);
 } finally {vi.useRealTimers();}
});

test("a streamed reply shows live steps and text, does not poll, and is replaced by the saved reply", async () => {
 vi.useFakeTimers();
 try {
  let finish!: (value: AgentConversation) => void;
  let saved!: AgentConversation;
  let emit!: (event: StreamEvent) => void;
  api.mockImplementation((path: string, options?: RequestInit, onEvent?: (event: StreamEvent) => void) => {
   if (options?.method === "POST") {
    expect(path).toBe("/agent/conversations/c/messages/stream/");
    const body = JSON.parse(String(options.body));
    saved = {...conversation, events: [{id: "saved", client_request_id: body.client_request_id, kind: "message", state: "completed", created_at: "", text: body.text}, {id: "reply", kind: "guidance", state: "completed", created_at: "", decision: "answer", message: "You have **two** projects."}]};
    emit = onEvent!;
    return new Promise<AgentConversation>(resolve => {finish = resolve;});
   }
   return Promise.resolve(conversation);
  });
  render(<AgentConsole embedded projects={[]} conversations={[]} catalog={{tools: [], exclusions: []}} initialConversation={conversation} />);
  const input = screen.getByLabelText("Message", {exact: true});
  fireEvent.change(input, {target: {value: "Show my projects"}}); fireEvent.keyDown(input, {key: "Enter"});
  await act(async () => {await vi.advanceTimersByTimeAsync(0);});
  expect(screen.getByText("Thinking…")).toBeVisible();
  act(() => {emit({kind: "step", value: null}); emit({kind: "tool", value: "List projects"});});
  expect(screen.getByText("List projects")).toBeVisible();
  expect(screen.getByText("Working…")).toBeVisible();
  act(() => {emit({kind: "status", value: null}); emit({kind: "text", value: "You have "}); emit({kind: "text", value: "**two**"});});
  expect(screen.getByText("two").tagName).toBe("STRONG");
  expect(screen.queryByText("Working…")).not.toBeInTheDocument();
  expect(screen.getAllByText("Show my projects")).toHaveLength(1);
  await act(async () => {await vi.advanceTimersByTimeAsync(6000);});
  expect(api).toHaveBeenCalledTimes(1); // No polling while the stream reports progress.
  await act(async () => {finish(saved);});
  expect(screen.queryByText("List projects")).not.toBeInTheDocument();
  expect(screen.getByText("two")).toBeVisible();
  expect(screen.getByText("Ready to help")).toBeVisible();
 } finally {vi.useRealTimers();}
});

test("refreshing saved status preserves the current draft and does not resend a message", async () => {
 api.mockResolvedValue(conversation);
 render(<AgentConsole projects={[]} conversations={[]} catalog={{tools: [], exclusions: []}} initialConversation={conversation} />);
 const input = screen.getByLabelText("Message", {exact: true});
 fireEvent.change(input, {target: {value: "Keep this unsent question"}});
 fireEvent.click(screen.getByRole("button", {name: "Refresh saved conversation"}));
 await waitFor(() => expect(screen.getByRole("button", {name: "Refresh saved conversation"})).toBeEnabled());
 expect(input).toHaveValue("Keep this unsent question");
 expect(api).toHaveBeenCalledTimes(1); expect(api.mock.calls[0][0]).toBe("/agent/conversations/c/");
});

test("failed planning offers an explicit retry with a fresh request ID instead of continuing empty evidence", async () => {
 const failed = {...conversation, events: [{id: "failed", client_request_id: "previous-request", kind: "message", state: "failed", created_at: "", text: "Show my projects", message: "The AI is busy. Try again."}]};
 api.mockResolvedValue(conversation);
 render(<AgentConsole embedded projects={[]} conversations={[]} catalog={{tools: [], exclusions: []}} initialConversation={failed} />);
 expect(screen.queryByRole("button", {name: /Continue workflow/})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole("button", {name: /Retry request/}));
 await waitFor(() => expect(api).toHaveBeenCalled());
 const payload = JSON.parse(api.mock.calls[0][1].body);
 expect(payload.text).toBe("Show my projects"); expect(payload.client_request_id).not.toBe("previous-request");
});
