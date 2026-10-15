import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

const source = JSON.parse(readFileSync(new URL("../fixtures/concept-baseline.json", import.meta.url), "utf8")).input;
const estimateFixture = JSON.parse(readFileSync(new URL("../fixtures/estimate-baseline.json", import.meta.url), "utf8"));
const golden = JSON.parse(readFileSync(new URL("../fixtures/scenario-baseline.json", import.meta.url), "utf8"));
const rates = readFileSync(new URL("../fixtures/rates.csv", import.meta.url), "utf8");
const activities = readFileSync(new URL("../fixtures/activities.csv", import.meta.url), "utf8");
const dependencies = readFileSync(new URL("../fixtures/dependencies.csv", import.meta.url), "utf8");
type Quantity = { id: string; kind: string };
type Rate = { id: string; cost_code: string };
type Activity = { id: string; key: string };

async function request(page: Page, path: string, payload: unknown) {
  return page.evaluate(async ({ path, payload }) => {
    const csrf = document.cookie.split("; ").find(c => c.startsWith("csrf="))?.slice(5) || "";
    const response = await fetch(`/api/v1${path}`, { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload) });
    return { status: response.status, body: await response.json() };
  }, { path, payload });
}
async function upload(page: Page, path: string, files: Record<string, string>, metadata: unknown) {
  return page.evaluate(async ({ path, files, metadata }) => {
    const form = new FormData();
    for (const [key, contents] of Object.entries(files)) form.set(key, new File([contents], `${key}.csv`, { type: "text/csv" }));
    form.set("metadata", JSON.stringify(metadata));
    const csrf = document.cookie.split("; ").find(c => c.startsWith("csrf="))?.slice(5) || "";
    const response = await fetch(`/api/v1${path}`, { method: "POST", headers: { "X-CSRF-Token": csrf }, body: form });
    return { status: response.status, body: await response.json() };
  }, { path, files, metadata });
}
async function workspace(page: Page, missing = false) {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("Scenario E2E"); await page.getByLabel("Email", { exact: true }).fill(`scenario-${Date.now()}@example.com`); await page.getByLabel("Password", { exact: true }).fill("browser-test-password"); await page.getByRole("button", { name: "Create workspace" }).click(); await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Create your first project" }).click(); await page.getByLabel("Project name").fill("Synthetic scenario project"); await page.getByRole("button", { name: "Create project", exact: true }).click(); await expect(page.getByRole("heading", { name: "Synthetic scenario project" })).toBeVisible();
  const id = page.url().split("/").at(-2)!; const base = `/projects/${id}`;
  const concept = await request(page, `${base}/concept-models/`, { name: "Synthetic baseline concept", plot: { width: source.plot_width_m, depth: source.plot_depth_m, unit: "m" }, building: { footprint_width: source.footprint_width_m, footprint_depth: source.footprint_depth_m, storeys: source.storeys, floor_to_floor_height: source.floor_height_m, slab_thickness: missing ? null : source.slab_thickness_m, unit: "m", template: "rectangular" }, parent_version_id: null }); expect(concept.status).toBe(201);
  const library = await upload(page, `${base}/rate-libraries/import/`, { file: rates }, { name: "Synthetic scenario rates", source: "fixtures/rates.csv — synthetic", currency: "PKR", region: "Pakistan", effective_date: "2026-10-14" }); expect(library.status).toBe(201);
  const estimate = await request(page, `${base}/estimates/`, { name: "Synthetic baseline BOQ", model_version_id: concept.body.id, rate_library_id: library.body.id, additions: estimateFixture.additions, mappings: concept.body.snapshot.quantities.map((q: Quantity) => ({ quantity_id: q.id, disposition: estimateFixture.mapped_quantities[q.kind] ? "rate" : "exclude", rate_item_id: library.body.items.find((r: Rate) => r.cost_code === estimateFixture.mapped_quantities[q.kind])?.id || null, reason: "Explicit synthetic scope for scenario test" })) }); expect(estimate.status).toBe(201);
  const graph = await upload(page, `${base}/activities/import/`, { activities: activities.replace("Procurement,2", "Procurement,"), dependencies }, { name: "Synthetic scenario graph", source: "fixtures — explicit productivity", is_demo_data: true }); expect(graph.status).toBe(201);
  const calendar = await request(page, `${base}/calendars/`, { name: "Synthetic weekday calendar", working_weekdays: [0, 1, 2, 3, 4], hours_per_day: 8, holidays: [], timezone: "Asia/Karachi" }); expect(calendar.status).toBe(201);
  const q = concept.body.snapshot.quantities.find((q: Quantity) => q.kind === "gross_floor_area"); const activity = graph.body.activities.find((a: Activity) => a.key === "C");
  const schedule = await request(page, `${base}/schedules/calculate/`, { name: "Synthetic baseline schedule", activity_version_id: graph.body.id, calendar_id: calendar.body.id, model_version_id: concept.body.id, start_date: "2026-10-16", duration_mappings: missing ? [] : [{ activity_id: activity.id, quantity_id: q.id, unit: golden.productivity.unit, daily_productivity: golden.productivity.daily_productivity, reason: golden.productivity.reason }] }); expect(schedule.status).toBe(201);
  await page.goto(`${base}/scenarios`);
  return { id, concept: concept.body, estimate: estimate.body, schedule: schedule.body };
}

async function freeze(page: Page, saved: { concept: { id: string }; estimate: { id: string }; schedule: { id: string } }) {
  await page.getByLabel("Baseline design version").selectOption(saved.concept.id); await page.getByLabel("Baseline estimate version").selectOption(saved.estimate.id); await page.getByLabel("Baseline schedule run").selectOption(saved.schedule.id);
  await page.getByLabel("Baseline name").fill("Frozen synthetic baseline"); await page.getByRole("checkbox", { name: "I reviewed these saved versions and their coverage." }).check();
  const pending = page.waitForResponse(r => r.url().endsWith("/baselines/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Freeze baseline", exact: true }).click(); const response = await pending; expect(response.status()).toBe(201); const baseline = await response.json();
  await expect(page.getByRole("form", { name: "Simulate scenario" })).toBeVisible(); return baseline;
}
async function widthScenario(page: Page) {
  await page.getByLabel("Scenario name").fill("Width plus two — synthetic"); await page.getByRole("checkbox", { name: "Change concept dimensions", exact: true }).check(); await page.getByRole("checkbox", { name: "Change footprint width", exact: true }).check(); await page.getByLabel("Proposed footprint width", { exact: true }).fill("12"); await page.getByLabel("Dimension change reason").fill("Explicit width change for fixture arithmetic"); await page.getByRole("checkbox", { name: "I reviewed the proposed changes and understand that the baseline stays unchanged." }).check();
  const pending = page.waitForResponse(r => r.url().endsWith("/scenarios/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Simulate and save scenario" }).click(); const response = await pending; expect(response.status()).toBe(201); return await response.json();
}

test("frozen baseline produces exact quantity/cost/time comparison and review reports", async ({ page, browser }) => {
  const saved = await workspace(page); const baseline = await freeze(page, saved); const scenario = await widthScenario(page);
  await expect(page).toHaveURL(new RegExp(`scenario=${scenario.id}`));
  await expect(page.getByTestId("scenario-metric-quantity:gross_floor_area")).toContainText(golden.width_12.quantities.gross_floor_area);
  await expect(page.getByTestId("scenario-metric-cost:priced_subtotal")).toContainText(golden.width_12.priced_subtotal_delta);
  await expect(page.getByTestId("scenario-metric-schedule:project_duration_workdays")).toContainText(String(golden.width_12.duration_workdays));
  const htmlDownload = page.waitForEvent("download"); await page.getByRole("link", { name: "Download scenario report" }).click(); const report = await htmlDownload; expect(report.suggestedFilename()).toMatch(/\.html$/); const reportText = readFileSync((await report.path())!, "utf8"); expect(reportText).toContain(golden.width_12.priced_subtotal); expect(reportText).toContain(scenario.content_hash); expect(reportText).toContain("human review");
  const jsonDownload = page.waitForEvent("download"); await page.getByRole("link", { name: "Download scenario JSON" }).click(); const reportJSON = JSON.parse(readFileSync((await (await jsonDownload).path())!, "utf8")); expect(reportJSON.scenario.content_hash).toBe(scenario.content_hash);
  const unchanged = await page.evaluate(async ({ id, baselineId }) => (await fetch(`/api/v1/projects/${id}/baselines/${baselineId}/`)).json(), { id: saved.id, baselineId: baseline.id }); expect(unchanged).toEqual(baseline);
  await page.reload(); await expect(page.getByTestId("scenario-metric-cost:priced_subtotal")).toContainText(golden.width_12.priced_subtotal_delta); await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const context = await browser.newContext(); const other = await context.newPage(); await other.goto("/register"); await other.getByLabel("Organization name").fill("Foreign scenarios"); await other.getByLabel("Email", { exact: true }).fill(`foreign-scenario-${Date.now()}@example.com`); await other.getByLabel("Password", { exact: true }).fill("browser-test-password"); await other.getByRole("button", { name: "Create workspace" }).click(); await expect(other).toHaveURL(/\/projects$/); await other.goto(`/projects/${saved.id}/scenarios`); await expect(other.getByRole("heading", { name: "Page unavailable" })).toBeVisible(); await context.close();
});

test("missing scope remains unavailable after a dimension scenario", async ({ page }) => {
  const saved = await workspace(page, true); await freeze(page, saved); const scenario = await widthScenario(page); await expect(page).toHaveURL(new RegExp(`scenario=${scenario.id}`));
  await expect(page.getByTestId("scenario-metric-quantity:slab_volume")).toContainText("Unavailable"); await expect(page.getByTestId("scenario-metric-schedule:project_duration_workdays")).toContainText("Unavailable");
});
