import {readFileSync} from "node:fs";
import {test, expect} from "@playwright/test";
const dataset = readFileSync(new URL("../fixtures/predictions/synthetic-baseline.json", import.meta.url), "utf8");

test("permissioned synthetic research evaluates and forecasts locally without changing project estimates", async ({page}) => {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("Synthetic predictive research"); await page.getByLabel("Email", {exact: true}).fill(`research-${Date.now()}@example.com`); await page.getByLabel("Password", {exact: true}).fill("browser-test-password"); await page.getByRole("button", {name: "Create workspace"}).click(); await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", {name: "Create your first project"}).click(); await page.getByLabel("Project name").fill("Synthetic research workbench"); await page.getByRole("button", {name: "Create project", exact: true}).click(); await expect(page.getByRole("heading", {name: "Synthetic research workbench"})).toBeVisible(); const id = page.url().split("/").at(-2)!;
  await page.getByRole("link", {name: "Open predictive research"}).click(); await expect(page.getByLabel("Historical dataset JSON", {exact: true})).toHaveValue("");
  await page.getByLabel("Import historical dataset JSON").setInputFiles({name: "synthetic-baseline.json", mimeType: "application/json", buffer: Buffer.from(dataset)}); await expect(page.getByLabel("Historical dataset JSON", {exact: true})).toHaveValue(dataset);
  await page.getByLabel(/I have permission/).check(); await page.getByLabel(/I confirm every feature/).check(); await page.getByLabel("Include a research forecast after evaluation").check();
  await page.getByLabel("Forecast planned cost (PKR)").fill("2000"); await page.getByLabel("Forecast planned working days").fill("15"); await page.getByLabel("Forecast as-of timestamp with timezone").fill("2026-10-19T00:00:00Z");
  const pending = page.waitForResponse(response => response.url().endsWith("/predictive-research/evaluate/")); await page.getByRole("button", {name: "Evaluate local research", exact: true}).click(); const response = await pending; expect(response.status()).toBe(200); const report = await response.json(); expect(report.forecast.final_cost).toBe("2400.00"); expect(report.forecast.final_working_days).toBeCloseTo(16.5, 8); expect(report.authoritative).toBe(false); expect(report.persisted).toBe(false);
  const results = page.getByRole("region", {name: "Predictive research results", exact: true}); await expect(results).toContainText("Synthetic arithmetic only"); await expect(results).toContainText("not a confidence interval");
  const download = page.waitForEvent("download"); await page.getByRole("button", {name: "Download research report"}).click(); expect((await download).suggestedFilename()).toContain(report.content_hash.slice(0,12));
  const counts = await page.evaluate(async id => { const values=[]; for (const path of ["estimates/", "schedule-runs/", "scenarios/"]) { const response=await fetch(`/api/v1/projects/${id}/${path}`); values.push({status: response.status, body: await response.json()}); } return values; }, id);
  expect(counts.every(value => value.status === 200 && value.body.total === 0)).toBe(true);
  await page.setViewportSize({width:390,height:844}); await results.getByText("Dataset hash, fitted coefficients and evaluation provenance", {exact:true}).click(); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false); await results.screenshot({path: test.info().outputPath("synthetic-research-mobile.png")});
  await page.getByLabel("Forecast planned cost (PKR)").fill("90000"); await expect(results).toHaveCount(0);
});
