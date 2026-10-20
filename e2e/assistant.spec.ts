import { test, expect, type Page } from "@playwright/test";
import { agentTool, confirmAgentTool, startProjectConversation } from "./helpers/agent";

async function project(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Organization name").fill("Assistant browser checks");
  await page.getByLabel("Email", { exact: true }).fill(`assistant-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Assistant reference project");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/overview$/);
  const id = page.url().match(/projects\/([^/]+)/)![1];
  await startProjectConversation(page, id);
  return id;
}

test("one chat retains source evidence, legacy redirects and mobile layout without inference", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  const id = await project(page);
  await expect(page.getByRole("heading", { name: "Chat history", exact: true })).toBeVisible();
  await expect(page.getByLabel("Message", {exact: true})).toHaveCount(1);
  await expect(page.getByLabel("Assistant question", {exact: true})).toHaveCount(0);
  await expect(page.getByLabel("Concept brief", {exact: true})).toHaveCount(0);
  const result = await agentTool(page, "GET", "/assistant/evidence/", {query: {kind: "project"}});
  expect(result.result.status).toBe("completed");
  await expect(page.locator(`a[href='/projects/${id}/overview#project-context']`).first()).toBeVisible();
  await page.getByRole("button", {name: "Load saved answers and briefs"}).click();
  await expect(page.getByText("0 saved interactions", {exact: true})).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.goto(`/projects/${id}/assistant?kind=project`);
  await expect(page).toHaveURL(`/agent?project=${id}&kind=project`);
  await expect(page.getByRole("region", {name: "Saved source evidence"})).toBeVisible();
  await expect(page.getByLabel("Project context")).toHaveValue(id);
  await page.getByRole("dialog", {name: "Project agent chat"}).getByRole("button", {name: "Minimize agent chat"}).click();
  await page.getByRole("link", {name: "Chat history", exact: true}).click();
  await page.getByRole("button", {name: "Open project agent", exact: true}).click();
  await expect(page).toHaveURL("/agent");
  await expect(page.getByLabel("Project context")).toHaveValue(id);
  await expect(page.getByRole("region", {name: "Saved source evidence"})).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Project context")).toHaveValue(id);
  await expect(page.getByRole("region", {name: "Saved source evidence"})).toBeVisible();
  expect(errors).toEqual([]);
});

test("genuine local Ollama answer, history and reviewed brief use normal concept flow", async ({ page }) => {
  test.skip(process.env.P06_LIVE_AI !== "1", "Legacy local evaluation requires P06_LIVE_AI=1, AI_PROVIDER=ollama and an available local model");
  test.setTimeout(300_000);
  const id = await project(page);
  const status = (await agentTool(page, "GET", "/assistant/status/", {})).result.data;
  expect(status.provider).toBe("ollama"); expect(status.available).toBe(true);
  await agentTool(page, "POST", "/assistant/", {body: {question: "What is the saved project name and currency?", source: {kind: "project", id: null}}});
  const answer = (await confirmAgentTool(page)).result.data;
  await expect(page.getByTestId("assistant-answer")).toContainText("Assistant reference project", { timeout: 130_000 });
  await expect(page.getByTestId("assistant-result")).toContainText(answer.provider.model);
  const answerUrl = `/projects/${id}/assistant?interaction=${answer.id}`;
  await agentTool(page, "POST", "/assistant/briefs/", {body: {brief: "Concept name: Local office. Plot width: 20 m. Plot depth: 30 m. Plot unit: m. Footprint width: 10 m. Footprint depth: 8 m. Building unit: m. Storeys: 2. Floor-to-floor height: 3 m. Template: rectangular."}});
  await confirmAgentTool(page);
  await expect(page.getByRole("button", { name: "Review concept draft" })).toBeVisible({ timeout: 130_000 });
  await page.getByRole("button", { name: "Review concept draft" }).click();
  await expect(page.getByLabel("Concept name", { exact: true })).toHaveValue("Local office");
  await expect(page.getByLabel("Plot width", { exact: true })).toHaveValue("20");
  await expect(page.getByRole("button", { name: "Save new version" })).toBeDisabled();
  await page.getByLabel("I reviewed the source quotes, dimensions and units. This is a conceptual model only.").check();
  await page.getByRole("button", { name: "Preview concept" }).click();
  await expect(page.getByRole("region", { name: "Reviewed concept preview" }).getByTestId("quantity-footprint").locator("summary strong")).toHaveText("80 m²");
  await page.getByRole("button", { name: "Save new version" }).click();
  await expect(page.getByRole("heading", { name: "Saved version 1", exact: true })).toBeVisible();
  await page.goto(answerUrl);
  await expect(page.getByTestId("assistant-answer")).toContainText("Assistant reference project");
  await expect(page.locator(`a[href='/projects/${id}/overview#project-context']`).first()).toBeVisible();
});
