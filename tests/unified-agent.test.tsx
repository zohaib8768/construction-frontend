import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { AgentWidgetProvider } from "@/components/agent-widget";
import AgentPage from "@/app/(workspace)/agent/page";
import AssistantPage from "@/app/(workspace)/projects/[id]/assistant/page";
import { AgentConsole } from "@/components/agent-console";
import { AgentAssistantResult, SavedAssistantHistory } from "@/components/agent-assistant-results";
import type { AgentEvent, AgentConversation } from "@/lib/agent-types";
import type { AssistantInteraction, EvidenceBundle } from "@/lib/assistant-types";
import type { Project } from "@/lib/types";

const { api, serverApi, redirect, notFound } = vi.hoisted(() => ({ api: vi.fn(), serverApi: vi.fn(), redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("@/lib/server", () => ({ serverApi }));
vi.mock("next/navigation", () => ({ redirect, notFound, usePathname: () => "/agent", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/concept-viewer", () => ({ ConceptViewer: () => <div>Concept viewer</div> }));
beforeEach(() => { vi.resetAllMocks(); notFound.mockImplementation(() => {throw new Error("Not found");}); });
const projectId = "00000000-0000-0000-0000-000000000001";
const interactionId = "00000000-0000-0000-0000-000000000002";
const project = { id: projectId, name: "Selected project", currency: "PKR", role: "editor" } as Project;
const evidence: EvidenceBundle = {source: {kind: "project", id: null}, facts: [{id: "name", label: "Saved name", value: "Selected project", unit: null, status: "observed", method: "saved_record", citation: {kind: "project", id: projectId, field: "/name", url: `/projects/${projectId}/overview#project-context`, source_hash: "hash"}}], warnings: [], truncated: false, evidence_hash: "hash", tool_version: "test"};
const interaction: AssistantInteraction = {id: interactionId, project_id: projectId, kind: "brief", question: "Name: Quoted office", source: null, answer: null, claims: [], evidence: null, brief: {fields: {name: {value: "Quoted office", quote: "Name: Quoted office"}}, missing_fields: ["plot_width"], warnings: [], conceptual_only: true, candidate: null}, provider: {provider: "openai", model: "saved-model", model_digest: null, server_version: null, prompt_version: "test", options: {}, input_tokens: 0, output_tokens: 0, duration_ms: 1}, warnings: [], created_at: "2026-10-19T00:00:00Z"};
const event: AgentEvent = {id: "e", kind: "tool", state: "completed", created_at: "", tool: {name: "brief", group: "assistant", title: "Extract brief", method: "POST", path: "/api/v1/projects/{project_id}/assistant/briefs/", confirmation_required: true, multipart: false, artifact: false}, result: {status: "completed", http_status: 201, data: interaction}};
const conversation: AgentConversation = {id: "c", title: "One conversation", project_id: projectId, revision: 0, busy: false, events: [event], attachments: []};

test("legacy links redirect to one canonical chat and preserve saved interaction/evidence without arbitrary redirect parameters", async () => {
  await AssistantPage({params: Promise.resolve({id: projectId}), searchParams: Promise.resolve({interaction: interactionId, kind: "project", hp: "2", next: "https://evil.test"})});
  expect(redirect).toHaveBeenCalledExactlyOnceWith(`/agent?project=${projectId}&interaction=${interactionId}&kind=project&hp=2`);
  expect(serverApi).not.toHaveBeenCalled();
});

test("canonical page authorizes bookmarked projects beyond first list page and restores saved deep links with GET only", async () => {
  serverApi.mockImplementation(async (path: string) => {
    if (path === "/projects/?limit=100") return {items: [], total: 101};
    if (path === `/projects/${projectId}/`) return project;
    if (path === `/projects/${projectId}/assistant/${interactionId}/`) return interaction;
    if (path.includes("/assistant/evidence/?")) return evidence;
    if (path === "/agent/tools/") return {tools: [], exclusions: []};
    return {items: []};
  });
  render(<AgentWidgetProvider>{await AgentPage({searchParams: Promise.resolve({project: projectId, interaction: interactionId, kind: "project"})})}</AgentWidgetProvider>);
  expect(screen.getByLabelText("Project context")).toHaveValue(projectId);
  expect(screen.getByTestId("assistant-saved-question")).toHaveTextContent("Name: Quoted office");
  expect(screen.getByRole("region", {name: "Saved source evidence"})).toBeInTheDocument();
  expect(api).not.toHaveBeenCalled();
  expect(serverApi).toHaveBeenCalledWith(`/projects/${projectId}/`);
});

test("malformed project and interaction paths are rejected before API calls", async () => {
  await expect(AgentPage({searchParams: Promise.resolve({project: "../other"})})).rejects.toThrow("Not found");
  await expect(AgentPage({searchParams: Promise.resolve({project: projectId, interaction: "../other"})})).rejects.toThrow("Not found");
  expect(serverApi).not.toHaveBeenCalled();
});

test("rich confirmed brief results appear in the same conversation with exactly one message composer and explicit review", async () => {
  api.mockResolvedValueOnce(conversation);
  render(<AgentConsole projects={[project]} conversations={[conversation]} catalog={{tools: [], exclusions: []}} initialProject={projectId} />);
  fireEvent.change(screen.getByLabelText("Saved conversation"), {target: {value: "c"}});
  expect(await screen.findByTestId("assistant-brief-name")).toHaveTextContent("Quoted office");
  expect(screen.getAllByRole("form", {name: "Send agent message"})).toHaveLength(1);
  expect(screen.getAllByLabelText("Message", {exact: true})).toHaveLength(1);
  expect(screen.queryByLabelText("Assistant question")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Concept brief")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", {name: "Open source-grounded assistant"})).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Concept name")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Review concept draft"}));
  expect(screen.getByLabelText("Concept name")).toHaveValue("Quoted office");
  expect(screen.getByRole("button", {name: "Save new version"})).toBeDisabled();
  expect(api).toHaveBeenCalledTimes(1);
});

test("viewer, foreign project, unconfirmed, truncated and unrelated tool results cannot expose rich write controls", () => {
  const {rerender} = render(<AgentAssistantResult event={event} projectId={projectId} canWrite={false} />);
  expect(screen.queryByRole("button", {name: "Review concept draft"})).not.toBeInTheDocument();
  for (const value of [{...event, state: "pending"}, {...event, result: {...event.result!, truncated: true}}, {...event, tool: {...event.tool!, path: "/api/v1/projects/{project_id}/other/"}}, {...event, result: {...event.result!, data: {...interaction, project_id: "foreign"}}}]) {
    rerender(<AgentAssistantResult event={value} projectId={projectId} canWrite />);
    expect(screen.queryByTestId("assistant-result")).not.toBeInTheDocument();
  }
});

test("agent evidence results retain exact citations without a model request", () => {
  render(<AgentAssistantResult event={{...event, tool: {...event.tool!, method: "GET", path: "/api/v1/projects/{project_id}/assistant/evidence/"}, result: {status: "completed", data: evidence}}} projectId={projectId} canWrite={false} />);
  expect(screen.getByRole("link", {name: "View source for Saved name"})).toHaveAttribute("href", evidence.facts[0].citation.url);
  expect(api).not.toHaveBeenCalled();
});

test("saved history paginates, opens immutable records and never submits chat or inference", async () => {
  render(<SavedAssistantHistory projectId={projectId} initialInteraction={null} initialEvidence={null} />);
  expect(api).not.toHaveBeenCalled();
  api.mockResolvedValueOnce({items: [interaction], total: 21, offset: 0, limit: 20});
  fireEvent.click(screen.getByRole("button", {name: "Load saved answers and briefs"}));
  await screen.findByText("21 saved interactions");
  api.mockResolvedValueOnce(interaction);
  fireEvent.click(screen.getByRole("button", {name: "Brief · Name: Quoted office"}));
  await screen.findByTestId("assistant-result");
  api.mockResolvedValueOnce({items: [], total: 21, offset: 20, limit: 20});
  fireEvent.click(screen.getByRole("button", {name: "Older interactions"}));
  await screen.findByRole("button", {name: "Newer interactions"});
  expect(api.mock.calls.map(([path]) => path)).toEqual([`/projects/${projectId}/assistant/?offset=0&limit=20`, `/projects/${projectId}/assistant/${interactionId}/`, `/projects/${projectId}/assistant/?offset=20&limit=20`]);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

test("switching project hides earlier history, evidence and brief draft controls", async () => {
  render(<AgentConsole projects={[project, {...project, id: "other", name: "Other project"}]} conversations={[]} catalog={{tools: [], exclusions: []}} initialProject={projectId} initialInteraction={interaction} initialEvidence={evidence} />);
  expect(screen.getByTestId("assistant-result")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Project context"), {target: {value: "other"}});
  await waitFor(() => expect(screen.queryByTestId("assistant-result")).not.toBeInTheDocument());
  expect(screen.queryByRole("region", {name: "Saved source evidence"})).not.toBeInTheDocument();
  expect(api).not.toHaveBeenCalled();
});


test("canonical query navigation resets the selected project and saved interaction state", async () => {
  const other = {...project, id: "00000000-0000-0000-0000-000000000003", name: "Another project"};
  serverApi.mockImplementation(async (path: string) => {
    if (path === "/projects/?limit=100") return {items: [project, other], total: 2};
    if (path.includes("/assistant/")) return interaction;
    if (path === "/agent/tools/") return {tools: [], exclusions: []};
    return {items: []};
  });
  const {rerender} = render(<AgentWidgetProvider>{await AgentPage({searchParams: Promise.resolve({project: projectId, interaction: interactionId})})}</AgentWidgetProvider>);
  expect(screen.getByTestId("assistant-result")).toBeInTheDocument();
  rerender(<AgentWidgetProvider>{await AgentPage({searchParams: Promise.resolve({project: other.id})})}</AgentWidgetProvider>);
  expect(screen.getByLabelText("Project context")).toHaveValue(other.id);
  expect(screen.queryByTestId("assistant-result")).not.toBeInTheDocument();
});

test("opening a saved conversation outside the first project page resolves its current project role", async () => {
  api.mockResolvedValueOnce(conversation).mockResolvedValueOnce(project);
  render(<AgentConsole projects={[]} conversations={[conversation]} catalog={{tools: [], exclusions: []}} />);
  fireEvent.change(screen.getByLabelText("Saved conversation"), {target: {value: "c"}});
  expect(await screen.findByRole("button", {name: "Review concept draft"})).toBeEnabled();
  expect(screen.getByLabelText("Project context")).toHaveValue(projectId);
  expect(api.mock.calls.map(([path]) => path)).toEqual(["/agent/conversations/c/", `/projects/${projectId}/`]);
});
