import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
const activities = readFileSync(new URL("../fixtures/activities.csv", import.meta.url));
const dependencies = readFileSync(new URL("../fixtures/dependencies.csv", import.meta.url));
const golden = JSON.parse(readFileSync(new URL("../fixtures/schedule-baseline.json", import.meta.url), "utf8"));
async function workspace(page: Page) {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("Scheduling E2E"); await page.getByLabel("Email", { exact: true }).fill(`schedule-${Date.now()}@example.com`); await page.getByLabel("Password", { exact: true }).fill("browser-test-password"); await page.getByRole("button", { name: "Create workspace" }).click(); await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Create your first project" }).click(); await page.getByLabel("Project name").fill("Synthetic schedule project"); await page.getByRole("button", { name: "Create project", exact: true }).click(); await page.getByRole("link", { name: "Open schedule" }).click();
  return page.url().split("/").at(-2)!;
}
async function upload(page: Page, raw = activities, deps = dependencies) {
  await page.getByLabel("Graph name").fill("Synthetic FS0 benchmark"); await page.getByLabel("Activity source").fill("fixtures — synthetic activities"); await page.getByLabel("Source classification").selectOption("true");
  await page.getByLabel("Activities CSV").setInputFiles({ name: "activities.csv", mimeType: "text/csv", buffer: raw }); await page.getByLabel("Dependencies CSV").setInputFiles({ name: "dependencies.csv", mimeType: "text/csv", buffer: deps });
  const pending = page.waitForResponse(r => r.url().endsWith("/activities/import/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Import graph version" }).click(); const response = await pending; return response;
}
async function calendar(page: Page) {
  await page.getByLabel("Calendar name").fill("Reviewed weekdays"); await page.getByRole("checkbox", { name: /reviewed the working week/ }).check();
  const pending = page.waitForResponse(r => r.url().endsWith("/calendars/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Save calendar version" }).click(); const response = await pending; expect(response.status()).toBe(201); await expect(page).toHaveURL(new RegExp(`calendar=${(await response.json()).id}`));
}
async function save(page: Page) {
  await page.getByLabel("Schedule name").fill("Synthetic reference plan"); await page.getByLabel("Schedule start date").fill(golden.start_date); await page.getByRole("checkbox", { name: /reviewed the durations/ }).check();
  const pending = page.waitForResponse(r => r.url().endsWith("/schedules/calculate/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Save schedule run" }).click(); const response = await pending; expect(response.status()).toBe(201); await expect(page).toHaveURL(new RegExp(`run=${(await response.json()).id}`));
}
test("FS0 benchmark Gantt, revised critical branch and immutable history", async ({ page, browser }) => {
  const id = await workspace(page);
  const download = page.waitForEvent("download"); await page.getByRole("link", { name: "Download activity template" }).click(); expect((await download).suggestedFilename()).toBe("activities-template.csv");
  const response = await upload(page); expect(response.status()).toBe(201); await expect(page).toHaveURL(new RegExp(`graph=${(await response.json()).id}`)); await calendar(page); await save(page);
  await expect(page.getByTestId("schedule-duration")).toHaveText(`${golden.baseline.duration_workdays} working days`); await expect(page.getByTestId("schedule-critical")).toHaveText("A → B → D"); await expect(page.getByTestId("schedule-finish")).toHaveText(golden.baseline.finish_date); await expect(page.getByRole("img", { name: /working-day Gantt/ })).toBeVisible();
  const old = page.url(); const sourceDownload = page.waitForEvent("download"); await page.getByText(/Activity graph 1 ·/).click(); await page.getByRole("link", { name: "Download original activities as text" }).click(); const sourcePath = await (await sourceDownload).path(); expect(readFileSync(sourcePath!)).toEqual(activities);
  const revised = await upload(page, Buffer.from(activities.toString().replace("Procurement,2", "Procurement,6"))); expect(revised.status()).toBe(201); await expect(page).toHaveURL(new RegExp(`graph=${(await revised.json()).id}`)); await save(page); await expect(page.getByTestId("schedule-duration")).toHaveText("11 working days"); await expect(page.getByTestId("schedule-critical")).toHaveText("A → C → D");
  await page.goto(old); await page.reload(); await expect(page.getByTestId("schedule-duration")).toHaveText("10 working days"); await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  const context = await browser.newContext(); const other = await context.newPage(); await other.goto("/register"); await other.getByLabel("Organization name").fill("Other scheduling"); await other.getByLabel("Email", { exact: true }).fill(`foreign-schedule-${Date.now()}@example.com`); await other.getByLabel("Password", { exact: true }).fill("browser-test-password"); await other.getByRole("button", { name: "Create workspace" }).click(); await expect(other).toHaveURL(/\/projects$/); await other.goto(`/projects/${id}/schedule`); await expect(other.getByRole("heading", { name: "Page unavailable" })).toBeVisible(); await context.close();
});
test("cycle rejection and missing duration remain explicit", async ({ page }) => {
  await workspace(page); const response = await upload(page, activities, Buffer.concat([dependencies, Buffer.from("D,A,FS,0\n")])); expect(response.status()).toBe(422); await expect(page.getByRole("form", { name: "Import activity graph" }).getByRole("alert")).toContainText("cycle");
  const valid = await upload(page, Buffer.from(activities.toString().replace("Procurement,2", "Procurement,"))); expect(valid.status()).toBe(201); await expect(page).toHaveURL(new RegExp(`graph=${(await valid.json()).id}`)); await calendar(page); await save(page); await expect(page.getByTestId("schedule-duration")).toHaveText("Unavailable"); await expect(page.getByTestId("schedule-finish")).toHaveText("Unavailable"); await expect(page.getByRole("img")).toHaveCount(0); await page.reload(); await expect(page.getByTestId("schedule-C")).toContainText("Unavailable");
});
test("saved concept quantity and explicit productivity calculate a traced duration", async ({ page }) => {
  const id = await workspace(page); await page.goto(`/projects/${id}/concept`);
  for (const [label, value] of Object.entries({ "Concept name": "Productivity source", "Plot width": "20", "Plot depth": "20", "Footprint width": "10", "Footprint depth": "10", "Storeys": "1", "Floor-to-floor height": "3" })) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Save new version" }).click(); await expect(page.getByRole("heading", { name: "Saved version 1", exact: true })).toBeVisible(); await page.goto(`/projects/${id}/schedule`);
  const response = await upload(page, Buffer.from(activities.toString().replace("Procurement,2", "Procurement,"))); expect(response.status()).toBe(201); await expect(page).toHaveURL(new RegExp(`graph=${(await response.json()).id}`)); await calendar(page);
  const label = (await page.getByLabel("C duration source").locator("option").allTextContents()).find(text => text.startsWith("gross_floor_area"))!;
  await page.getByLabel("C duration source").selectOption({ label }); await page.getByLabel("C daily productivity (m2/workday)").fill("30"); await page.getByLabel("C duration scope reason").fill("Synthetic explicit area work; no inferred productivity");
  await save(page); await expect(page.getByTestId("schedule-duration")).toHaveText("10 working days"); const line = page.getByTestId("schedule-C"); await line.getByText("Duration evidence").click(); await expect(line).toContainText("quantity_productivity_ceiling"); await expect(line).toContainText('"quantity": "100"'); await expect(line).toContainText('"daily_productivity": "30"'); await page.reload(); await expect(page.getByTestId("schedule-duration")).toHaveText("10 working days");
});
