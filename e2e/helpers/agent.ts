import { expect, type Page } from "@playwright/test";

type Tool = {name: string; method: string; path: string};

export async function openLatestToolResult(page: Page) {
  const activity = page.locator(".agent-turn-activity").last();
  if (await activity.getAttribute("open") === null) await activity.locator("summary").first().click();
  const step = activity.locator(".agent-tool-step").last();
  if (await step.getAttribute("open") === null) await step.locator("summary").first().click();
}

export async function startProjectConversation(page: Page, projectId: string) {
  await page.goto(`/projects/${projectId}/assistant`);
  await expect(page).toHaveURL(`/agent?project=${projectId}`);
  await expect(page.getByRole("dialog", {name: "Project agent chat"})).toBeVisible();
  await page.getByRole("button", {name: "More", exact: true}).click();
  await expect(page.getByLabel("Project context")).toHaveValue(projectId);
  await page.getByRole("button", {name: "Start tool session", exact: true}).click();
  await expect(page.getByRole("region", {name: "Agent conversation"})).toBeVisible();
}
export async function agentTool(page: Page, method: string, suffix: string, args: unknown) {
  const tools = await page.evaluate(async () => (await (await fetch("/api/v1/agent/tools/")).json()).tools as Tool[]);
  const selected = tools.find(item => item.method === method && item.path.endsWith(suffix));
  expect(selected).toBeTruthy();
  if (!(await page.getByLabel("Application tool").isVisible())) await page.getByText("Explicit tool panel · works without AI planning", {exact: true}).click();
  await page.getByLabel("Application tool").selectOption(selected!.name);
  await page.getByRole("button", {name: "Inspect tool schema", exact: true}).click();
  await expect(page.getByLabel("Tool schema")).toContainText(selected!.name);
  await page.getByLabel("Tool inputs JSON").fill(JSON.stringify(args));
  const pending = page.waitForResponse(response => response.url().endsWith("/tools/") && response.request().method() === "POST");
  const button = page.getByRole("button", {name: method === "GET" ? "Run read tool" : "Propose tool action", exact: true});
  await button.click();
  const response = await pending; expect(response.status()).toBe(200);
  const saved = await response.json();
  await expect(button).toBeEnabled();
  if (method === "GET") await openLatestToolResult(page);
  return saved.events.findLast((event: {tool?: Tool}) => event.tool?.name === selected!.name);
}
export async function confirmAgentTool(page: Page) {
  const review = page.getByRole("region", {name: /^Review /});
  await expect(review.getByRole("button", {name: "Confirm action", exact: true})).toBeDisabled();
  await review.getByText("Technical details", {exact: true}).click();
  await expect(review.getByLabel("Exact proposed inputs")).toBeVisible();
  await review.getByLabel("I reviewed these details and want to run this action", {exact: true}).check();
  const pending = page.waitForResponse(response => response.url().endsWith("/confirm/stream/") && response.request().method() === "POST", {timeout: 215_000});
  await review.getByRole("button", {name: "Confirm action", exact: true}).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/event-stream");
  await expect(review).toHaveCount(0);
  await openLatestToolResult(page);
  const conversationUrl = response.url().replace(/\/actions\/[^/]+\/confirm\/stream\/$/, "/");
  const saved = await page.evaluate(async url => (await fetch(url)).json(), conversationUrl);
  return saved.events.findLast((event: {kind: string}) => event.kind === "tool");
}
