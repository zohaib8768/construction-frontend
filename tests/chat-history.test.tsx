import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { ChatHistory } from "@/components/chat-history";
import { AgentWidgetProvider } from "@/components/agent-widget";
import type { AgentConversation } from "@/lib/agent-types";

const {api} = vi.hoisted(() => ({api: vi.fn()}));
vi.mock("@/lib/api", () => ({api}));
vi.mock("next/navigation", () => ({usePathname: () => "/agent", useRouter: () => ({push: vi.fn(), refresh: vi.fn()})}));
const chat: AgentConversation = {id: "chat", title: "Estimate review", project_id: null, revision: 0, busy: false, events: [{id: "message", kind: "message", state: "completed", created_at: "", text: "Earlier question"}], attachments: []};
const launch = {projects: [], conversations: [chat], catalog: {tools: [], exclusions: []}};
function mount() {return render(<AgentWidgetProvider><ChatHistory launch={launch} /></AgentWidgetProvider>);}
beforeEach(() => vi.resetAllMocks());

test("history is idle, searchable, and only opens a saved chat on request", async () => {
  mount(); expect(api).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), {target: {value: "missing"}}); expect(screen.getByText("No matching chats")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), {target: {value: "ESTIMATE"}});
  api.mockResolvedValueOnce(chat); fireEvent.click(screen.getByRole("button", {name: "Open chat"}));
  const panel = await screen.findByRole("dialog", {name: "Project agent chat"});
  expect(within(panel).getByText("Earlier question")).toBeVisible();
  expect(api).toHaveBeenCalledExactlyOnceWith("/agent/conversations/chat/");
});

test("rename persists via the API and updates the open chat without losing its draft", async () => {
  mount(); api.mockResolvedValueOnce(chat); fireEvent.click(screen.getByRole("button", {name: "Open chat"}));
  const panel = await screen.findByRole("dialog"); const message = within(panel).getByRole("textbox", {name: "Message"});
  fireEvent.change(message, {target: {value: "Keep this draft"}});
  fireEvent.click(screen.getByRole("button", {name: "Rename"}));
  expect(screen.getByLabelText("Chat name")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Chat name"), {target: {value: "   "}}); expect(screen.getByRole("button", {name: "Save name"})).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Chat name"), {target: {value: "  Final estimate  "}});
  api.mockResolvedValueOnce({...chat, title: "Final estimate"}); fireEvent.submit(screen.getByRole("form", {name: "Rename chat"}));
  await screen.findByText("Chat renamed.");
  expect(api).toHaveBeenLastCalledWith("/agent/conversations/chat/", {method: "PUT", body: JSON.stringify({title: "Final estimate"})});
  expect(await within(panel).findByRole("heading", {name: "Final estimate"})).toBeInTheDocument(); expect(message).toHaveValue("Keep this draft");
});

test("deletion requires a second click, updates the open panel and only calls the chat endpoint", async () => {
  mount(); api.mockResolvedValueOnce(chat); fireEvent.click(screen.getByRole("button", {name: "Open chat"})); await screen.findByRole("dialog");
  fireEvent.click(screen.getByRole("button", {name: "Delete"})); expect(api).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("alertdialog")).toHaveTextContent("Saved project records remain");
  fireEvent.click(screen.getByRole("button", {name: "Keep chat"})); expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Delete"})); api.mockResolvedValueOnce(undefined);
  fireEvent.click(screen.getByRole("button", {name: "Delete chat"})); await screen.findByRole("heading", {name: "No chats yet"});
  expect(await screen.findByRole("heading", {name: "How can I help?"})).toBeVisible();
  expect(api.mock.calls).toEqual([["/agent/conversations/chat/"], ["/agent/conversations/chat/", {method: "DELETE"}]]);
});

test("failed rename and delete keep the existing saved row available for retry", async () => {
  mount(); fireEvent.click(screen.getByRole("button", {name: "Rename"}));
  fireEvent.change(screen.getByLabelText("Chat name"), {target: {value: "New name"}});
  api.mockRejectedValueOnce(new Error("Conversation already has an active operation")); fireEvent.submit(screen.getByRole("form", {name: "Rename chat"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("active operation"); expect(screen.getByRole("article", {name: "Estimate review"})).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name: "Cancel"})); fireEvent.click(screen.getByRole("button", {name: "Delete"}));
  api.mockRejectedValueOnce(new Error("Please try again")); fireEvent.click(screen.getByRole("button", {name: "Delete chat"}));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Please try again"));
  expect(screen.getByRole("article", {name: "Estimate review"})).toBeVisible(); expect(screen.getByRole("button", {name: "Delete chat"})).toBeEnabled();
});

test("new chat creates no saved record until the user sends, then updates history immediately", async () => {
  mount(); fireEvent.click(screen.getByRole("button", {name: "New chat"}));
  const panel = await screen.findByRole("dialog"); expect(api).not.toHaveBeenCalled();
  const created = {...chat, id: "new", title: "Show my projects", events: []}; api.mockResolvedValueOnce(created).mockResolvedValueOnce(created);
  fireEvent.change(within(panel).getByRole("textbox", {name: "Message"}), {target: {value: "Show my projects"}});
  fireEvent.submit(within(panel).getByRole("form", {name: "Send agent message"}));
  expect(await screen.findByRole("article", {name: "Show my projects"})).toBeVisible();
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  expect(screen.getByRole("status")).toHaveTextContent("2 saved chats");
});
