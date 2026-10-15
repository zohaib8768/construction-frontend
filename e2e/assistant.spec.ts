import { test, expect, type Page } from "@playwright/test";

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
  await page.goto(`/projects/${id}/assistant`);
  return id;
}

test("saved evidence remains available and assistant layout fits mobile", async ({ page }) => {
  const id = await project(page);
  await expect(page.getByRole("heading", { name: "Assistant reference project" })).toBeVisible();
  await page.getByRole("button", { name: "View saved evidence" }).click();
  await expect(page.locator(`a[href='/projects/${id}/overview#project-context']`).first()).toBeVisible();
  const status = await page.getByTestId("assistant-status").textContent();
  if (status !== "Available" && status !== "Ready") {
    await expect(page.getByRole("button", { name: "Ask project assistant", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Structure concept brief", exact: true })).toBeDisabled();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("genuine local Ollama answer, history and reviewed brief use normal concept flow", async ({ page }) => {
  test.skip(process.env.P06_LIVE_AI !== "1", "Legacy local evaluation requires P06_LIVE_AI=1, AI_PROVIDER=ollama and an available local model");
  test.setTimeout(300_000);
  const id = await project(page);
  await expect(page.getByTestId("assistant-configured-provider")).toContainText("Provider: Ollama");
  await expect(page.getByTestId("assistant-status")).toHaveText("Available");
  await page.getByLabel("Assistant question").fill("What is the saved project name and currency?");
  const pendingAnswer = page.waitForResponse(response => response.url().endsWith("/assistant/") && response.request().method() === "POST", { timeout: 130_000 });
  await page.getByRole("button", { name: "Ask project assistant", exact: true }).click();
  const answerResponse = await pendingAnswer; expect(answerResponse.status()).toBe(201); const answer = await answerResponse.json();
  await expect(page.getByTestId("assistant-answer")).toContainText("Assistant reference project", { timeout: 130_000 });
  await expect(page.getByTestId("assistant-result")).toContainText(answer.provider.model);
  const answerUrl = page.url();
  await page.getByLabel("Concept brief", { exact: true }).fill("Concept name: Local office. Plot width: 20 m. Plot depth: 30 m. Plot unit: m. Footprint width: 10 m. Footprint depth: 8 m. Building unit: m. Storeys: 2. Floor-to-floor height: 3 m. Template: rectangular.");
  await page.getByRole("button", { name: "Structure concept brief", exact: true }).click();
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
