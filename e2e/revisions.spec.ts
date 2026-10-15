import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

const beforeSource = readFileSync(new URL("../fixtures/revisions/clean-before.ifc", import.meta.url));
const afterSource = readFileSync(new URL("../fixtures/revisions/clean-after.ifc", import.meta.url));
type Model = { id: string; source_hash: string; snapshot: { elements: { id: string; express_id: number; name: string }[] } };
type Comparison = { id: string; content_hash: string; result: { entries: { key: string; category: string }[]; counts: Record<string, number> } };
type Review = { id: string; status_after: string; previous_review_id: string | null };

async function workspace(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Organization name").fill("Revision E2E");
  await page.getByLabel("Email", { exact: true }).fill(`revision-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Synthetic IFC revision test project");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Synthetic IFC revision test project" })).toBeVisible();
  const projectId = page.url().split("/").at(-2)!;
  await page.getByRole("link", { name: "Open IFC models" }).click();
  return projectId;
}

async function importModel(page: Page, projectId: string, raw: Buffer, name: string) {
  await page.goto(`/projects/${projectId}/ifc`);
  await page.getByLabel("IFC name").fill(name);
  await page.getByLabel("IFC source", { exact: true }).fill("fixtures/revisions — original synthetic CC0 test-only dataset");
  await page.getByLabel("IFC source classification").selectOption("true");
  await page.getByLabel("IFC file").setInputFiles({ name: "synthetic-revision.ifc", mimeType: "application/x-step", buffer: raw });
  await page.getByRole("checkbox", { name: "I have permission to use this model and understand the import limits." }).check();
  const pending = page.waitForResponse(response => response.url().endsWith("/ifc-uploads/") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Upload and process IFC" }).click();
  const response = await pending;
  expect(response.status()).toBe(202);
  const queued = await response.json();
  await expect.poll(async () => page.evaluate(async ({ projectId, id }) => (await (await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${id}/`)).json()).status, { projectId, id: queued.id }), { timeout: 60000 }).toBe("completed");
  const job = await page.evaluate(async ({ projectId, id }) => (await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${id}/`)).json(), { projectId, id: queued.id });
  await expect(page).toHaveURL(new RegExp(`model=${job.model_version_id}`));
  const model: Model = await page.evaluate(async ({ projectId, id }) => (await fetch(`/api/v1/projects/${projectId}/ifc-models/${id}/`)).json(), { projectId, id: job.model_version_id });
  expect(model.source_hash).toBe(createHash("sha256").update(raw).digest("hex"));
  return model;
}

async function download(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: label, exact: true }).click();
  const artifact = await pending;
  return { name: artifact.suggestedFilename(), bytes: readFileSync((await artifact.path())!) };
}

async function appendReview(page: Page, decision: string, comment: string) {
  await page.getByLabel("Review decision").selectOption(decision);
  await page.getByLabel("Review comment").fill(comment);
  if (decision === "approve") {
    await expect(page.getByRole("button", { name: "Append review", exact: true })).toBeDisabled();
    await page.getByRole("checkbox", { name: "I reviewed the frozen comparison and understand that approval does not change models, costs or schedules." }).check();
  }
  const pending = page.waitForResponse(response => response.url().endsWith("/reviews/") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Append review", exact: true }).click();
  const response = await pending;
  expect(response.status()).toBe(201);
  const review: Review = await response.json();
  await expect(page).toHaveURL(new RegExp(`review=${review.id}`));
  await expect(page.getByTestId(`revision-review-${review.id}`)).toBeVisible();
  return review;
}

test("two genuine synthetic IFC revisions preserve source evidence, explicit approval and reproducible exports", async ({ page, browser }) => {
  test.setTimeout(150000);
  const projectId = await workspace(page);
  const before = await importModel(page, projectId, beforeSource, "Synthetic test-only before IFC");
  const after = await importModel(page, projectId, afterSource, "Synthetic test-only after IFC");
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto(`/projects/${projectId}/revisions`);
  await page.getByLabel("Comparison name").fill("Synthetic test-only property revision");
  await page.getByLabel("Before IFC version").selectOption(before.id);
  await page.getByLabel("After IFC version").selectOption(after.id);
  const pending = page.waitForResponse(response => response.url().endsWith("/ifc-comparisons/") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Compare and save IFC revisions" }).click();
  const response = await pending;
  expect(response.status()).toBe(201);
  const comparison: Comparison = await response.json();
  await expect(page).toHaveURL(new RegExp(`comparison=${comparison.id}`));
  for (const category of ["added", "removed", "changed", "unchanged"]) await expect(page.getByTestId(`revision-count-${category}`)).toHaveText("1");
  await expect(page.getByTestId("revision-count-ambiguous")).toHaveText("0");
  await expect(page.getByTestId("revision-count-unmatched")).toHaveText("0");
  const changed = comparison.result.entries.find(entry => entry.category === "changed")!;
  const entry = page.getByTestId(`revision-entry-${changed.key}`);
  await entry.locator("summary").click();
  await expect(entry).toContainText("IfcWall");
  await expect(entry).toContainText("IfcColumn");
  await expect(entry).toContainText("FireRating");
  await expect(entry).toContainText("net_volume");
  await expect(entry).toContainText("net_area");
  await expect(entry.locator(".revision-quantity-context").filter({ hasText: "m3 · net_volume" }).first()).toContainText("Status: available");
  await expect(entry.locator(".revision-quantity-context").filter({ hasText: "m2 · net_area" }).filter({ hasText: "Status: unavailable" }).first()).toBeVisible();
  await expect(entry).toContainText("Changed <script>alert(1)</script> column");
  await expect(page.getByTestId("revision-recalculation")).toContainText("Explicit cost and schedule recalculation is required");
  const approved = await appendReview(page, "approve", "Reviewed synthetic source evidence <svg onload=alert(2)>; no engineering certification.");
  expect(approved.status_after).toBe("approved");
  await expect(page.getByTestId("revision-review-status")).toHaveText("approved");
  const plain = await download(page, "Download comparison JSON");
  const comparisonDocument = JSON.parse(plain.bytes.toString("utf8"));
  expect(comparisonDocument.review_cutoff_id).toBeNull();
  expect(comparisonDocument.reviews).toEqual([]);
  expect(comparisonDocument.comparison.content_hash).toBe(comparison.content_hash);
  expect(comparisonDocument.comparison.result.before.source_hash).toBe(before.source_hash);
  expect(comparisonDocument.comparison.result.after.source_hash).toBe(after.source_hash);
  const pinned = await download(page, "Download selected review JSON");
  const document = JSON.parse(pinned.bytes.toString("utf8"));
  expect(document.review_cutoff_id).toBe(approved.id);
  expect(document.review_status).toBe("approved");
  expect(document.comparison.review_status).toBe("approved");
  expect(document.reviews).toHaveLength(1);
  const html = await download(page, "Download selected review HTML");
  expect(html.name).toMatch(/\.html$/);
  expect(html.bytes.toString("utf8")).toContain(comparison.content_hash);
  expect(html.bytes.toString("utf8")).toContain("&lt;script&gt;");
  expect(html.bytes.toString("utf8")).toContain("&lt;svg");
  expect(html.bytes.toString("utf8")).not.toContain("<svg onload");
  const neutral = await appendReview(page, "comment", "Later neutral comment is outside the approved report cutoff.");
  expect(neutral.status_after).toBe("approved");
  expect(neutral.previous_review_id).toBe(approved.id);
  await page.getByRole("link", { name: "Review 1 · approve", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`review=${approved.id}`));
  expect((await download(page, "Download selected review JSON")).bytes.equals(pinned.bytes)).toBe(true);
  expect((await download(page, "Download selected review HTML")).bytes.equals(html.bytes)).toBe(true);
  expect((await download(page, "Download comparison JSON")).bytes.equals(plain.bytes)).toBe(true);
  await page.reload();
  await expect(page.getByTestId(`revision-review-${approved.id}`)).toContainText("Reviewed synthetic source evidence");
  await expect(page.getByTestId("revision-review-status")).toHaveText("approved");
  for (const source of [before, after]) {
    const retained = await page.evaluate(async ({ projectId, id }) => (await fetch(`/api/v1/projects/${projectId}/ifc-models/${id}/`)).json(), { projectId, id: source.id });
    expect(retained).toEqual(source);
  }
  await page.locator('.revision-entry[data-category="changed"] summary').click();
  await page.screenshot({ path: test.info().outputPath("revisions-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.screenshot({ path: test.info().outputPath("revisions-mobile.png"), fullPage: true });
  expect(pageErrors).toEqual([]);
  const context = await browser.newContext();
  const stranger = await context.newPage();
  await stranger.goto("/register");
  await stranger.getByLabel("Organization name").fill("Foreign revision test workspace");
  await stranger.getByLabel("Email", { exact: true }).fill(`foreign-revision-${Date.now()}@example.com`);
  await stranger.getByLabel("Password", { exact: true }).fill("browser-test-password");
  await stranger.getByRole("button", { name: "Create workspace" }).click();
  await expect(stranger).toHaveURL(/\/projects$/);
  await stranger.goto(`/projects/${projectId}/revisions?comparison=${comparison.id}&review=${approved.id}`);
  await expect(stranger.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
  await context.close();
});
