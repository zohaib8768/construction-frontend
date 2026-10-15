import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import AssistantPage from "@/app/(workspace)/projects/[id]/assistant/page";
import { AssistantForms } from "@/components/assistant-forms";
import { AssistantResults } from "@/components/assistant-results";
import { AssistantFacts } from "@/components/assistant-evidence";
import type { AssistantInteraction, AssistantSourceChoice, AssistantStatus, BriefDraft, EvidenceBundle, EvidenceFact } from "@/lib/assistant-types";

const { api, serverApi, push, refresh } = vi.hoisted(() => ({ api: vi.fn(), serverApi: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("@/lib/server", () => ({ serverApi }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/components/concept-viewer", () => ({ ConceptViewer: () => <div>Canonical concept viewer</div> }));
beforeEach(() => vi.resetAllMocks());

const status: AssistantStatus = { enabled: true, available: true, provider: "ollama", model: "local-fixture", message: "Local model available" };
const choices: AssistantSourceChoice[] = [{ kind: "project", id: null, label: "Current project context" }, { kind: "scenario", id: "scenario-version", label: "Scenario 2 · Reviewed width" }, { kind: "estimate", id: "estimate-version", label: "Estimate 3 · Declared scope" }];
const fact: EvidenceFact = { id: "saved-amount", label: "Saved cost delta", value: "000.120000", unit: "PKR", status: "derived", method: "stored_scenario_comparison", citation: { kind: "scenario", id: "scenario-version", field: "/metrics/2/delta", url: "/projects/project/scenarios?scenario=scenario-version#scenario-metric-cost:priced_subtotal", source_hash: "retained-source-hash" } };
const missing: EvidenceFact = { ...fact, id: "missing-volume", label: "Slab volume", value: null, unit: "m3", status: "unavailable" };
const evidence: EvidenceBundle = { source: { kind: "scenario", id: "scenario-version" }, facts: [fact, missing], warnings: ["Some priced scope is excluded"], truncated: false, evidence_hash: "retained-evidence-hash", tool_version: "test-tool" };
const interaction: AssistantInteraction = { id: "interaction", project_id: "project", kind: "answer", question: "Why did budget change?", source: evidence.source, answer: "Cited saved cost delta: 000.120000 PKR.", claims: [fact, missing], evidence, brief: null, provider: { provider: "ollama", model: "local-fixture", model_digest: "actual-digest", server_version: "local-version", prompt_version: "test-prompt", options: { temperature: 0 }, input_tokens: null, output_tokens: 10, duration_ms: 321 }, warnings: [], created_at: "2026-10-14T12:00:00Z" };
const partial: BriefDraft = { fields: { name: { value: "Quoted office", quote: "name Quoted office" }, footprint_width: { value: "10.1234", quote: "footprint width 10.1234" } }, missing_fields: ["plot_width", "plot_depth", "plot_unit", "footprint_depth", "storeys", "floor_to_floor_height", "building_unit", "template"], warnings: ["Additional dimensions are required"], conceptual_only: true, candidate: null };
const briefInteraction = (brief: BriefDraft): AssistantInteraction => ({ ...interaction, kind: "brief", source: null, answer: null, claims: [], evidence: null, question: "name Quoted office; footprint width 10.1234", brief });

const openaiStatus: AssistantStatus = { enabled: true, available: true, provider: "openai", model: "gpt-5.4-mini", message: "OpenAI is configured; connectivity and model access are checked on request." };

test("configured OpenAI displays readiness, actual configured model and transfer scope without probing on render", () => {
  render(<AssistantForms projectId="project" status={openaiStatus} choices={choices} initialSource={evidence.source} initialEvidence={null} />);
  expect(screen.getByTestId("assistant-status")).toHaveTextContent("Ready"); expect(screen.getByTestId("assistant-configured-provider")).toHaveTextContent("Provider: OpenAI · Model: gpt-5.4-mini");
  expect(screen.getByRole("region", { name: "AI provider status" })).toHaveTextContent("connectivity and model access are checked on request"); expect(screen.getByText(/Questions send your question and selected saved evidence to OpenAI/)).toHaveTextContent("Brief extraction sends your brief to OpenAI");
  expect(screen.getByRole("button", { name: "Ask project assistant" })).toBeEnabled(); expect(screen.getByRole("button", { name: "Structure concept brief" })).toBeEnabled(); expect(api).not.toHaveBeenCalled();
});

test("disabled OpenAI retains evidence access and does not send an inference request", async () => {
  api.mockResolvedValue(evidence); render(<AssistantForms projectId="project" status={{ ...openaiStatus, enabled: false, available: false, message: "AI is disabled" }} choices={choices} initialSource={evidence.source} initialEvidence={null} />);
  expect(screen.getByTestId("assistant-status")).toHaveTextContent("Disabled"); expect(screen.getByTestId("assistant-configured-provider")).toHaveTextContent("OpenAI"); expect(screen.getByRole("button", { name: "Ask project assistant" })).toBeDisabled(); expect(screen.getByRole("button", { name: "Structure concept brief" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "View saved evidence" })); expect(await screen.findByTestId("assistant-evidence-saved-amount")).toHaveTextContent("000.120000 PKR"); expect(api).toHaveBeenCalledExactlyOnceWith("/projects/project/assistant/evidence/?kind=scenario&id=scenario-version");
});

test("unavailable OpenAI can refresh configured status without submitting questions or briefs", async () => {
  api.mockResolvedValue({ ...status, model: "configured-ollama-model" }); render(<AssistantForms projectId="project" status={{ ...openaiStatus, available: false, message: "OpenAI credentials are not configured." }} choices={choices} initialSource={evidence.source} initialEvidence={null} />);
  expect(screen.getByTestId("assistant-status")).toHaveTextContent("Unavailable"); expect(screen.getByRole("button", { name: "Ask project assistant" })).toBeDisabled(); expect(screen.getByRole("button", { name: "Structure concept brief" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Check AI status" })); await waitFor(() => expect(screen.getByTestId("assistant-configured-provider")).toHaveTextContent("Provider: Ollama · Model: configured-ollama-model")); expect(screen.getByTestId("assistant-status")).toHaveTextContent("Available"); expect(screen.getByText("Ollama processes questions, selected saved evidence and briefs locally.")).toBeInTheDocument(); expect(screen.queryByText(/Questions send your question and selected saved evidence to OpenAI/)).not.toBeInTheDocument(); expect(api).toHaveBeenCalledExactlyOnceWith("/projects/project/assistant/status/");
});

test("OpenAI history displays the actual returned model and response ID with nullable metadata explicitly unavailable", () => {
  render(<AssistantResults interaction={{ ...interaction, provider: { ...interaction.provider, provider: "openai", model: "gpt-5.4-mini-returned-version", model_digest: null, server_version: null, options: { response_id: "resp_actual_saved_id" }, input_tokens: 0, output_tokens: null } }} canWrite={false} />);
  const trace = screen.getByText("Provider trace and saved provenance").closest("details")!; expect(trace).toHaveTextContent("Provider: OpenAI"); expect(trace).toHaveTextContent("Model: gpt-5.4-mini-returned-version"); expect(trace).toHaveTextContent("Model digest: Unavailable"); expect(trace).toHaveTextContent("Server version: Unavailable"); expect(trace).toHaveTextContent("Response ID: resp_actual_saved_id"); expect(trace).toHaveTextContent("Input tokens: 0"); expect(trace).toHaveTextContent("Output tokens: Unavailable"); expect(api).not.toHaveBeenCalled();
});

test("saved Ollama history retains its original model/digest/server without an invented response ID", () => {
  render(<AssistantResults interaction={interaction} canWrite={false} />); const trace = screen.getByText("Provider trace and saved provenance").closest("details")!; expect(trace).toHaveTextContent("Provider: Ollama"); expect(trace).toHaveTextContent("Model: local-fixture"); expect(trace).toHaveTextContent("Model digest: actual-digest"); expect(trace).toHaveTextContent("Server version: local-version"); expect(trace).toHaveTextContent("Response ID: Unavailable");
});

test("disabled AI leaves exact saved evidence accessible without an inference request", async () => {
  api.mockResolvedValue(evidence);
  render(<AssistantForms projectId="project" status={{ ...status, enabled: false, available: false, message: "AI is disabled" }} choices={choices} initialSource={evidence.source} initialEvidence={null} />);
  expect(screen.getByRole("button", { name: "Ask project assistant" })).toBeDisabled(); expect(screen.getByRole("button", { name: "Structure concept brief" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "View saved evidence" }));
  expect(await screen.findByTestId("assistant-evidence-saved-amount")).toHaveTextContent("000.120000 PKR");
  expect(screen.getByTestId("assistant-evidence-missing-volume")).toHaveTextContent("Unavailable");
  expect(api).toHaveBeenCalledWith("/projects/project/assistant/evidence/?kind=scenario&id=scenario-version");
  expect(api).toHaveBeenCalledTimes(1); expect(push).not.toHaveBeenCalled();
});

test("question uses exactly the selected immutable source and preserves inputs after server rejection", async () => {
  api.mockRejectedValueOnce(new Error("Local model unavailable")).mockResolvedValueOnce(interaction);
  render(<AssistantForms projectId="project" status={status} choices={choices} initialSource={{ kind: "project", id: null }} initialEvidence={null} />);
  fireEvent.change(screen.getByLabelText("Assistant evidence source"), { target: { value: "estimate:estimate-version" } });
  fireEvent.change(screen.getByLabelText("Assistant question"), { target: { value: "What is the priced scope?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask project assistant" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Local model unavailable");
  expect(screen.getByLabelText("Assistant question")).toHaveValue("What is the priced scope?"); expect(screen.getByLabelText("Assistant evidence source")).toHaveValue("estimate:estimate-version");
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ question: "What is the priced scope?", source: { kind: "estimate", id: "estimate-version" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask project assistant" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/assistant?interaction=interaction")); expect(refresh).toHaveBeenCalled();
  expect(api.mock.calls.every(([path]) => path === "/projects/project/assistant/")).toBe(true);
});

test("project context is explicit null-ID source and changing sources removes stale evidence", async () => {
  api.mockResolvedValue(interaction);
  render(<AssistantForms projectId="project" status={status} choices={choices} initialSource={evidence.source} initialEvidence={evidence} />);
  fireEvent.change(screen.getByLabelText("Assistant evidence source"), { target: { value: "project:" } });
  expect(screen.queryByRole("region", { name: "Saved source evidence" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Assistant question"), { target: { value: "What project context is saved?" } }); fireEvent.click(screen.getByRole("button", { name: "Ask project assistant" }));
  await waitFor(() => expect(api).toHaveBeenCalled()); expect(JSON.parse(api.mock.calls[0][1].body).source).toEqual({ kind: "project", id: null });
});

test("brief extraction sends only the literal brief and does not save or preview a concept", async () => {
  api.mockResolvedValue(briefInteraction(partial));
  render(<AssistantForms projectId="project" status={status} choices={choices} initialSource={{ kind: "project", id: null }} initialEvidence={null} />);
  fireEvent.change(screen.getByLabelText("Concept brief"), { target: { value: "name Quoted office; footprint width 10.1234" } }); fireEvent.click(screen.getByRole("button", { name: "Structure concept brief" }));
  await waitFor(() => expect(push).toHaveBeenCalled()); expect(api).toHaveBeenCalledWith("/projects/project/assistant/briefs/", { method: "POST", body: JSON.stringify({ brief: "name Quoted office; footprint width 10.1234" }) }); expect(api).toHaveBeenCalledTimes(1);
});

test("saved answer preserves exact strings, zero, missingness, provenance and real citation links", () => {
  const zero = { ...fact, id: "zero", label: "Zero adjustment", value: "0", unit: "%" };
  render(<AssistantResults interaction={{ ...interaction, claims: [fact, missing, zero], evidence: { ...evidence, truncated: true } }} canWrite={false} />);
  expect(screen.getByTestId("assistant-answer")).toHaveTextContent("000.120000 PKR"); expect(screen.getByTestId("assistant-claim-zero")).toHaveTextContent("0 %"); expect(screen.getByTestId("assistant-claim-missing-volume")).toHaveTextContent("Unavailable");
  expect(within(screen.getByTestId("assistant-claim-saved-amount")).getByRole("link", { name: "View source for Saved cost delta" })).toHaveAttribute("href", fact.citation.url);
  expect(screen.getByTestId("assistant-claim-saved-amount")).toHaveTextContent("/metrics/2/delta"); expect(screen.getByTestId("assistant-claim-saved-amount")).toHaveTextContent("retained-source-hash");
  expect(screen.getByText(/Evidence is truncated/)).toBeInTheDocument(); expect(screen.getByText(/Input tokens: Unavailable/)).toBeInTheDocument(); expect(screen.getByText(/Model digest: actual-digest/)).toBeInTheDocument();
});

test("citation rendering refuses external and other-project destinations and escapes untrusted labels", () => {
  render(<AssistantFacts projectId="project" scope="claim" facts={[
    { ...fact, id: "external", label: "<img src=x onerror=alert(1)>", citation: { ...fact.citation, url: "https://example.test/" } },
    { ...fact, id: "foreign", label: "Foreign project", citation: { ...fact.citation, url: "/projects/other/scenarios?scenario=id" } },
  ]} />);
  expect(screen.queryByRole("link")).not.toBeInTheDocument(); expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument(); expect(document.querySelector("img")).toBeNull();
});

test("partial brief opens an explicit review form with missing values blank and no domain request", () => {
  render(<AssistantResults interaction={briefInteraction(partial)} canWrite />);
  expect(screen.queryByLabelText("Concept name")).not.toBeInTheDocument(); expect(screen.getByTestId("assistant-brief-footprint_width")).toHaveTextContent("footprint width 10.1234");
  fireEvent.click(screen.getByRole("button", { name: "Review concept draft" }));
  expect(screen.getByLabelText("Concept name")).toHaveValue("Quoted office"); expect(screen.getByLabelText("Footprint width")).toHaveValue(10.1234);
  for (const label of ["Plot width", "Plot depth", "Footprint depth", "Storeys", "Floor-to-floor height", "Slab thickness (optional)"]) expect(screen.getByLabelText(label)).toHaveValue(null);
  for (const label of ["Plot units", "Building units", "Building template"]) expect(screen.getByLabelText(label)).toHaveValue("");
  expect(screen.getByRole("checkbox")).toBeRequired(); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByRole("button", { name: "Save new version" })).toBeDisabled(); expect(api).not.toHaveBeenCalled();
});

test("reviewed draft uses normal deterministic preview and explicit save with exact user inputs", async () => {
  const fields = Object.fromEntries(Object.entries({ name: "Reviewed office", plot_width: "20", plot_depth: "20", plot_unit: "m", footprint_width: "10.1234", footprint_depth: "8", storeys: "2", floor_to_floor_height: "3", building_unit: "m", template: "rectangular" }).map(([key, value]) => [key, { value, quote: value }]));
  const draft: BriefDraft = { ...partial, fields, missing_fields: [], warnings: [] };
  api.mockResolvedValueOnce({ quantities: [{ kind: "gross_floor_area", value: "161.9744", unit: "m2" }], assumptions: [], exclusions: [] }).mockResolvedValueOnce({ id: "saved-concept" });
  render(<AssistantResults interaction={briefInteraction(draft)} canWrite />); fireEvent.click(screen.getByRole("button", { name: "Review concept draft" }));
  fireEvent.submit(screen.getByRole("checkbox").closest("form")!); expect(await screen.findByRole("alert")).toHaveTextContent("Review the source quotes"); expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Preview concept" }));
  expect(await screen.findByRole("region", { name: "Reviewed concept preview" })).toHaveTextContent("161.9744 m²"); expect(api.mock.calls[0][0]).toBe("/projects/project/concept-models/preview/"); expect(push).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Footprint depth"), { target: { value: "8.4321" } }); expect(screen.queryByRole("region", { name: "Reviewed concept preview" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save new version" })); await waitFor(() => expect(push).toHaveBeenCalledWith("/projects/project/concept?version=saved-concept"));
  expect(api.mock.calls[1][0]).toBe("/projects/project/concept-models/"); expect(JSON.parse(api.mock.calls[1][1].body)).toEqual({ name: "Reviewed office", plot: { width: "20", depth: "20", unit: "m" }, building: { footprint_width: "10.1234", footprint_depth: "8.4321", storeys: 2, floor_to_floor_height: "3", slab_thickness: null, unit: "m", template: "rectangular" }, parent_version_id: null });
});

test("read-only members can read brief extraction without concept review/save controls", () => {
  render(<AssistantResults interaction={briefInteraction(partial)} canWrite={false} />);
  expect(screen.getByRole("region", { name: "Extracted concept brief" })).toHaveTextContent("Additional dimensions are required"); expect(screen.queryByRole("button", { name: "Review concept draft" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Save new version" })).not.toBeInTheDocument();
});

test("assistant page scopes history, loads older immutable interactions and paginates source choices", async () => {
  serverApi.mockImplementation(async (path: string) => {
    if (path === "/projects/project/") return { name: "Project", role: "viewer" };
    if (path.endsWith("/assistant/status/")) return { ...status, enabled: false, available: false };
    if (path === "/projects/project/assistant/?offset=20&limit=20") return { items: [], total: 41, offset: 20, limit: 20 };
    if (path === "/projects/project/assistant/interaction/") return interaction;
    if (path.includes("/assistant/evidence/?")) return evidence;
    return { items: [], total: path.includes("/model-versions/") ? 21 : 0, offset: 0, limit: 20 };
  });
  render(await AssistantPage({ params: Promise.resolve({ id: "project" }), searchParams: Promise.resolve({ interaction: "interaction", hp: "1" }) }));
  expect(screen.getByTestId("assistant-saved-question")).toHaveTextContent("Why did budget change?"); expect(screen.getByLabelText("Assistant evidence source")).toHaveValue("scenario:scenario-version");
  expect(screen.getByRole("link", { name: "Newer interactions" })).toHaveAttribute("href", "?interaction=interaction&hp=0"); expect(screen.getByRole("link", { name: "Older interactions" })).toHaveAttribute("href", "?interaction=interaction&hp=2"); expect(screen.getByRole("link", { name: "Older concept versions" })).toHaveAttribute("href", "?interaction=interaction&hp=1&mp=1");
  expect(serverApi).toHaveBeenCalledWith("/projects/project/assistant/evidence/?kind=scenario&id=scenario-version"); expect(screen.getByRole("button", { name: "Ask project assistant" })).toBeDisabled();
});
