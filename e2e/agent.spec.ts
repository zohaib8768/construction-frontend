import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

// Real API/worker acceptance with AI disabled; this does not evaluate model accuracy.
type Tool = { name: string; method: string; path: string };
const projectInput = { name: "Agent browser project", currency: "PKR", region: "Pakistan", timezone: "Asia/Karachi", unit_preferences: "SI", calendar: { working_weekdays: [0, 1, 2, 3, 4], hours_per_day: 8 } };

async function workspace(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Organization name").fill("Agent browser acceptance");
  await page.getByLabel("Email", { exact: true }).fill(`agent-${crypto.randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Chat history", exact: true }).click();
  await page.getByRole("button", {name: "New chat", exact: true}).click();
  await page.getByRole("button", {name: "More", exact: true}).click();
  await page.getByRole("button", {name: "Start tool session", exact: true}).click();
  await expect(page.getByRole("region", { name: "Agent conversation" })).toBeVisible();
  return page.evaluate(async () => (await (await fetch("/api/v1/agent/tools/")).json()).tools as Tool[]);
}

async function tool(page: Page, tools: Tool[], method: string, suffix: string, args: unknown) {
  const selected = tools.find(item => item.method === method && item.path.endsWith(suffix));
  expect(selected).toBeTruthy();
  const panel = page.getByText("Explicit tool panel · works without AI planning", { exact: true });
  if (!(await page.getByLabel("Application tool").isVisible())) await panel.click();
  await page.getByLabel("Application tool").selectOption(selected!.name);
  await page.getByRole("button", { name: "Inspect tool schema", exact: true }).click();
  await expect(page.getByLabel("Tool schema")).toContainText(selected!.name);
  await page.getByLabel("Tool inputs JSON").fill(JSON.stringify(args));
  const response = page.waitForResponse(value => value.url().endsWith("/tools/") && value.request().method() === "POST");
  const run = page.getByRole("button", { name: method === "GET" ? "Run read tool" : "Propose tool action", exact: true });
  await run.click();
  expect((await response).status()).toBe(200);
  await expect(run).toBeEnabled();
  if (method === "GET") {const step = page.locator(".agent-tool-step").last(); if (await step.getAttribute("open") === null) await step.locator("summary").first().click();}
}

async function confirm(page: Page) {
  const review = page.getByRole("region", { name: /^Review / });
  await expect(review.getByRole("button", { name: "Confirm action", exact: true })).toBeDisabled();
  await review.getByText("Exact inputs and source", {exact: true}).click();
  await expect(review.getByLabel("Exact proposed inputs")).toBeVisible();
  await review.getByLabel("I reviewed these exact inputs and want to run this action", { exact: true }).check();
  await review.getByRole("button", { name: "Confirm action", exact: true }).click();
  await expect(review).toHaveCount(0);
}

async function createProject(page: Page, tools: Tool[]) {
  await tool(page, tools, "POST", "/projects/", { body: projectInput });
  const before = await page.evaluate(async () => (await (await fetch("/api/v1/projects/")).json()).total);
  expect(before).toBe(0);
  await confirm(page);
  const projects = await page.evaluate(async () => (await (await fetch("/api/v1/projects/")).json()).items);
  expect(projects).toHaveLength(1);
  await page.getByLabel("Project context").selectOption(projects[0].id);
  await expect(page.getByLabel("Project context")).toHaveValue(projects[0].id);
  return projects[0].id as string;
}

test("agent confirms project and attachment tools, preserves state and fits mobile", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  const tools = await workspace(page);
  await tool(page, tools, "GET", "/projects/", {});
  await expect(page.getByRole("region", { name: "Saved tool result" }).last()).toContainText("HTTP 200");
  await createProject(page, tools);
  await tool(page, tools, "GET", "/projects/{project_id}/", {});
  await expect(page.getByRole("cell", { name: '"Agent browser project"', exact: true }).last()).toBeVisible();
  await expect(page.getByRole("cell", { name: '"PKR"', exact: true }).first()).toBeVisible();
  const upload = page.waitForResponse(response => response.url().endsWith("/attachments/") && response.request().method() === "POST");
  await page.getByLabel("Add local attachment").setInputFiles({ name: "agent-note.txt", mimeType: "text/plain", buffer: Buffer.from("Agent local attachment acceptance\n") });
  const attachment = await (await upload).json();
  await expect(page.getByRole("region", { name: "Local attachments" })).toContainText(attachment.id);
  await tool(page, tools, "POST", "/assets/", { files: { file: attachment.id } });
  await confirm(page);
  const saved = await page.evaluate(async () => {
    const id = (document.querySelector('[aria-label="Saved conversation"]') as HTMLSelectElement).value;
    return (await fetch(`/api/v1/agent/conversations/${id}/`)).json();
  });
  const asset = saved.events.find((event: { tool?: Tool }) => event.tool?.method === "POST" && event.tool.path.endsWith("/assets/"))!.result.data;
  await tool(page, tools, "GET", "/assets/{asset_id}/download", { path: { asset_id: asset.id } });
  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Open authenticated download", exact: true }).click();
  const download = await pendingDownload;
  expect(readFileSync((await download.path())!, "utf8")).toBe("Agent local attachment acceptance\n");
  await page.reload();
  await page.getByRole("button", {name: "Open project agent", exact: true}).click();
  await page.getByRole("button", {name: "Chat history", exact: true}).click();
  const previousTitle = await page.getByLabel("Saved conversation").locator(`option[value="${saved.id}"]`).textContent();
  await page.getByRole("navigation", {name: "Previous chats"}).getByRole("button", {name: previousTitle!, exact: true}).click();
  await page.locator(".agent-tool-step").last().locator("summary").first().click();
  await expect(page.getByRole("link", { name: "Open authenticated download", exact: true })).toBeVisible();
  await page.getByLabel("Message", { exact: true }).fill("Show the selected project");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(page.getByRole("region", { name: "Agent conversation" })).toContainText("disabled");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.screenshot({ path: test.info().outputPath("agent-mobile.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("agent confirms IFC metadata and reads the real Celery import job", async ({ page }) => {
  test.setTimeout(120_000);
  const tools = await workspace(page); const projectId = await createProject(page, tools);
  const upload = page.waitForResponse(response => response.url().endsWith("/attachments/") && response.request().method() === "POST");
  await page.getByLabel("Add local attachment").setInputFiles(new URL("../fixtures/ifc/column-straight-rectangle-tessellation.ifc", import.meta.url).pathname);
  const attachment = await (await upload).json();
  await expect(page.getByRole("region", { name: "Local attachments" })).toContainText(attachment.id);
  await tool(page, tools, "POST", "/ifc-uploads/", { files: { file: attachment.id }, body: { metadata: JSON.stringify({ name: "Agent licensed column", source: "buildingSMART CC BY 4.0 interoperability fixture; permitted evaluation use", is_demo_data: true, idempotency_key: crypto.randomUUID() }) } });
  await confirm(page);
  await expect(page.getByRole("button", { name: "Check import job", exact: true })).toBeVisible();
  const saved = await page.evaluate(async () => {
    const id = (document.querySelector('[aria-label="Saved conversation"]') as HTMLSelectElement).value;
    return (await fetch(`/api/v1/agent/conversations/${id}/`)).json();
  });
  const job = saved.events.find((event: { tool?: Tool }) => event.tool?.path.endsWith("/ifc-uploads/"))!.result.data;
  await expect.poll(async () => page.evaluate(async ({ projectId, jobId }) => (await (await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${jobId}/`)).json()).status, { projectId, jobId: job.id }), { timeout: 60_000 }).toBe("completed");
  await page.getByRole("button", { name: "Check import job", exact: true }).click();
  await expect(page.getByRole("cell", { name: '"completed"', exact: true })).toBeVisible();
  const result = page.getByRole("region", { name: "Saved tool result" }).last();
  await result.getByText("Exact tool response", { exact: true }).click();
  await expect(result).toContainText('"model_version_id":');
  await expect(result).not.toContainText('"model_version_id": null');
});
