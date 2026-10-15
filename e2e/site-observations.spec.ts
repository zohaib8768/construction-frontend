import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import type { SiteObservation, SiteObservationReview } from "../lib/site-observation-types";

const source = readFileSync(new URL("../fixtures/site-observations/synthetic-grid.png", import.meta.url));
const password = "browser-test-password";
const verifyLabel = "I reviewed the stored photo, provenance and manual observation, and explicitly confirm this human verification.";

async function register(page: Page, email: string) {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("Synthetic photo evidence E2E");
  await page.getByLabel("Email", { exact: true }).fill(email); await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create workspace" }).click(); await expect(page).toHaveURL(/\/projects$/);
}
async function mutation(page: Page, path: string, body: unknown, method = "POST") {
  return page.evaluate(async ({ path, body, method }) => {
    const csrf = decodeURIComponent(document.cookie.split("; ").find(part => part.startsWith("csrf="))?.slice(5) || "");
    const response = await fetch(`/api/v1${path}`, { method, headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }, { path, body, method });
}
async function readPhoto(page: Page, path: string) {
  // Browser fetch uses the configured Chromium Compose host mapping and session.
  const result = await page.evaluate(async path => {
    const response = await fetch(path);
    return { status: response.status, headers: Object.fromEntries(response.headers), bytes: Array.from(new Uint8Array(await response.arrayBuffer())) };
  }, path);
  return { ...result, bytes: Buffer.from(result.bytes) };
}
async function appendReview(page: Page, decision: string, comment: string, expectedStatus = 201) {
  await page.getByLabel("Observation review decision").selectOption(decision); await page.getByLabel("Observation review comment").fill(comment);
  if (decision === "verify") { await expect(page.getByRole("button", { name: "Append observation review" })).toBeDisabled(); await page.getByRole("checkbox", { name: verifyLabel }).check(); }
  const pending = page.waitForResponse(response => response.url().endsWith("/reviews/") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Append observation review" }).click(); const response = await pending; expect(response.status()).toBe(expectedStatus); return response;
}
function pngChunks(bytes: Buffer) {
  const names: string[] = [];
  for (let offset = 8; offset + 12 <= bytes.length;) { const size = bytes.readUInt32BE(offset); names.push(bytes.toString("ascii", offset + 4, offset + 8)); offset += 12 + size; }
  return names;
}

test("synthetic photo evidence preserves private source, sanitized preview and explicit append-only human review", async ({ page, browser }) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await register(page, `photo-admin-${Date.now()}@example.com`); await page.getByRole("link", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Synthetic manual photo observation study"); await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Synthetic manual photo observation study" })).toBeVisible(); const projectId = page.url().split("/").at(-2)!;
  await page.getByRole("link", { name: "Open site observations", exact: true }).click(); await expect(page.getByRole("heading", { name: "Site observations" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Photo data classification" })).toHaveValue("");
  await page.getByLabel("Observation photo").setInputFiles({ name: "synthetic-grid.png", mimeType: "image/png", buffer: source });
  await page.getByLabel("Capture timestamp with timezone").fill("2026-10-15T09:30:00+05:00"); await page.getByLabel("Photo location").fill("Synthetic checkerboard fixture — no real site");
  await page.getByLabel("Manual observation", { exact: true }).fill("Manually described synthetic checkerboard <script>alert(1)</script>. It depicts no construction site and provides no progress evidence.");
  await page.getByRole("combobox", { name: "Photo data classification" }).selectOption("true");
  await page.getByRole("checkbox", { name: "I have permission to use this photo and understand that this is a manual observation, with no automatic progress or cost/schedule updates." }).check();
  const pending = page.waitForResponse(response => response.url().endsWith("/site-observations/") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Save photo and manual observation" }).click(); const created = await pending; expect(created.status()).toBe(201); const observation: SiteObservation = await created.json();
  expect(observation.is_demo_data).toBe(true); expect(observation.photo.source_hash).toBe(createHash("sha256").update(source).digest("hex")); expect(Date.parse(observation.observed_at)).toBe(Date.parse("2026-10-15T09:30:00+05:00"));
  const url = `/projects/${projectId}/site-observations?observation=${observation.id}`; await expect(page).toHaveURL(new RegExp(`observation=${observation.id}`));
  await expect(page.getByTestId("site-observation-status")).toHaveText("needs review"); await expect(page.getByTestId(`site-observation-${observation.id}`)).toContainText("<script>alert(1)</script>");
  const preview = page.getByRole("img", { name: /Sanitized photo preview/ }); await expect(preview).toBeVisible(); await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth === 96 && image.naturalHeight === 64)).toBe(true);
  const photoBase = `/api/v1/projects/${projectId}/site-observations/${observation.id}/photo`;
  const previewResponse = await readPhoto(page, `${photoBase}/preview/`); expect(previewResponse.status).toBe(200); expect(previewResponse.headers["content-type"]).toContain("image/png"); expect(previewResponse.headers["cache-control"]).toContain("no-store"); expect(previewResponse.headers["x-content-type-options"]).toBe("nosniff");
  const previewBytes = previewResponse.bytes; expect(createHash("sha256").update(previewBytes).digest("hex")).toBe(observation.photo.preview_hash); expect(pngChunks(source)).toContain("tEXt"); expect(pngChunks(previewBytes)).not.toEqual(expect.arrayContaining(["tEXt"])); for (const metadata of ["eXIf", "iTXt", "zTXt"]) expect(pngChunks(previewBytes)).not.toContain(metadata);
  await page.getByText("Exact photo and observation provenance").click(); await expect(page.getByTestId("site-photo-source-hash")).toHaveText(observation.photo.source_hash);
  const downloading = page.waitForEvent("download"); await page.getByRole("link", { name: "Download private original photo" }).click(); const original = await downloading; expect(readFileSync((await original.path())!)).toEqual(source);
  const stale = await page.context().newPage(); await stale.goto(url);
  const verification = await appendReview(page, "verify", "Reviewed only the synthetic photo and manual declaration; no construction progress or engineering certification."); const verified: SiteObservationReview = await verification.json();
  await expect(page).toHaveURL(new RegExp(`review=${verified.id}`)); await expect(page.getByTestId("site-observation-status")).toHaveText("verified"); await expect(page.getByTestId(`site-review-${verified.id}`)).toContainText("Status after this record: verified");
  await appendReview(stale, "verify", "Preserve this stale review explanation for explicit refresh.", 409); await expect(stale.getByRole("form", { name: "Review manual site observation" }).getByRole("alert")).toBeVisible(); await expect(stale.getByLabel("Observation review comment")).toHaveValue("Preserve this stale review explanation for explicit refresh."); await expect(stale.getByRole("button", { name: "Append observation review" })).toBeDisabled(); await expect(stale.getByRole("checkbox", { name: verifyLabel })).not.toBeChecked();
  await stale.getByRole("button", { name: "Refresh observation reviews" }).click(); await expect(stale.getByRole("form", { name: "Review manual site observation" })).toContainText(`Expected latest review: ${verified.id}`); await expect(stale.getByLabel("Observation review comment")).toHaveValue("Preserve this stale review explanation for explicit refresh.");
  const rejectionResponse = await appendReview(stale, "reject", "Reject any interpretation of this checkerboard as actual site progress."); const rejected: SiteObservationReview = await rejectionResponse.json(); await expect(stale.getByTestId("site-observation-status")).toHaveText("rejected"); expect(rejected.previous_review_id).toBe(verified.id); await stale.close();
  await page.reload(); await expect(page.getByTestId("site-observation-status")).toHaveText("rejected"); const commentResponse = await appendReview(page, "comment", "Neutral comment preserves the rejection and all original evidence."); const commented: SiteObservationReview = await commentResponse.json(); expect(commented.status_after).toBe("rejected"); expect(commented.previous_review_id).toBe(rejected.id);
  await expect(page.getByTestId(`site-review-${commented.id}`)).toBeVisible(); await page.reload(); await expect(page.getByTestId(`site-review-${verified.id}`)).toContainText("verified"); await expect(page.getByTestId("site-observation-status")).toHaveText("rejected");
  await page.getByText("Exact photo and observation provenance").click(); await expect(page.getByTestId("site-photo-source-hash")).toHaveText(observation.photo.source_hash);
  await page.screenshot({ path: test.info().outputPath("manual-site-observations-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false); await page.screenshot({ path: test.info().outputPath("manual-site-observations-mobile.png"), fullPage: true });
  await page.goto(url); await page.keyboard.press("Tab"); await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused(); await page.keyboard.press("Enter"); await expect(page.getByRole("main")).toBeFocused(); expect(errors).toEqual([]);

  // A real read-only account may inspect private evidence but may not create or review it.
  const viewerEmail = `photo-viewer-${Date.now()}@example.com`; const member = await mutation(page, "/auth/members", { email: viewerEmail, password }); expect(member.status).toBe(201);
  expect((await mutation(page, `/projects/${projectId}/members/`, { user_id: member.body.id, role: "viewer" }, "PUT")).status).toBe(200);
  const readContext = await browser.newContext(); const viewer = await readContext.newPage(); await viewer.goto("/login"); await viewer.getByLabel("Email", { exact: true }).fill(viewerEmail); await viewer.getByLabel("Password", { exact: true }).fill(password); await viewer.getByRole("button", { name: "Sign in", exact: true }).click(); await expect(viewer).toHaveURL(/\/projects$/); await viewer.goto(url);
  await expect(viewer.getByRole("img", { name: /Sanitized photo preview/ })).toBeVisible(); await expect(viewer.getByRole("form", { name: "Record manual site observation" })).toHaveCount(0); await expect(viewer.getByRole("form", { name: "Review manual site observation" })).toHaveCount(0);
  expect((await mutation(viewer, `/projects/${projectId}/site-observations/${observation.id}/reviews/`, { decision: "verify", comment: "Forbidden review", expected_review_id: commented.id, confirm_review: true })).status).toBe(403); await readContext.close();
  const foreignContext = await browser.newContext(); const stranger = await foreignContext.newPage(); await register(stranger, `photo-foreign-${Date.now()}@example.com`); await stranger.goto(url); await expect(stranger.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
  for (const suffix of ["preview", "source"]) expect((await readPhoto(stranger, `${photoBase}/${suffix}/`)).status).toBe(404); await foreignContext.close();
  const anonymous = await browser.newContext(); const anonymousPage = await anonymous.newPage(); await anonymousPage.goto("/login"); expect((await readPhoto(anonymousPage, `${photoBase}/preview/`)).status).toBe(401); await anonymous.close();
});
