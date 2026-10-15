import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

const rates = readFileSync(new URL("../fixtures/rates.csv", import.meta.url));
const golden = JSON.parse(readFileSync(new URL("../fixtures/estimate-baseline.json", import.meta.url), "utf8"));
const source = JSON.parse(readFileSync(new URL("../fixtures/concept-baseline.json", import.meta.url), "utf8")).input;
async function workspace(page: Page, thickness = true) {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("Estimating E2E"); await page.getByLabel("Email", { exact: true }).fill(`estimating-${Date.now()}@example.com`); await page.getByLabel("Password", { exact: true }).fill("browser-test-password"); await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/projects$/); await page.getByRole("link", { name: "Create your first project" }).click(); await page.getByLabel("Project name").fill("Estimate office"); await page.getByRole("button", { name: "Create project", exact: true }).click();
  await page.getByRole("link", { name: "Open concept design" }).click();
  for (const [label, value] of Object.entries({ "Concept name": "Cost source concept", "Plot width": source.plot_width_m, "Plot depth": source.plot_depth_m, "Footprint width": source.footprint_width_m, "Footprint depth": source.footprint_depth_m, "Storeys": String(source.storeys), "Floor-to-floor height": source.floor_height_m })) await page.getByLabel(label, { exact: true }).fill(String(value));
  if (thickness) await page.getByLabel("Slab thickness (optional)").fill(source.slab_thickness_m);
  await page.getByRole("button", { name: "Save new version" }).click(); await expect(page.getByRole("heading", { name: "Saved version 1", exact: true })).toBeVisible();
  const id = page.url().split("/").at(-2)!; await page.goto(`/projects/${id}/estimating`);
  return id;
}
async function importRates(page: Page, raw = rates) {
  await page.getByLabel("Library name").fill("Synthetic test library"); await page.getByLabel("Rate source").fill("fixtures/rates.csv — synthetic"); await page.getByLabel("Effective date").fill("2026-10-14"); await page.getByLabel("Rate CSV").setInputFiles({ name: "rates.csv", mimeType: "text/csv", buffer: raw });
  const responsePromise = page.waitForResponse(r => r.url().endsWith("/rate-libraries/import/") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Import new rate version" }).click();
  const response = await responsePromise; expect(response.status()).toBe(201); const library = await response.json();
  await expect(page).toHaveURL(new RegExp(`library=${library.id}`));
  await expect(page.getByRole("heading", { name: "Map quantities and save an estimate" })).toBeVisible();
}
async function mappings(page: Page, partial = false) {
  await page.getByLabel("Estimate name").fill(partial ? "Incomplete scope" : "Synthetic reference estimate");
  for (const [kind, label] of Object.entries({ footprint: "Footprint", gross_floor_area: "Gross floor area", gross_envelope_wall_area: "Gross envelope wall area", slab_volume: "Slab volume" })) {
    const code = golden.mapped_quantities[kind]; const disposition = partial && kind === "gross_floor_area" ? "unpriced" : code ? "rate" : "exclude";
    await page.getByLabel(`${label} disposition`).selectOption(disposition);
    if (disposition === "rate") await page.getByLabel(`${label} cost code`).selectOption({ label: (await page.getByLabel(`${label} cost code`).locator("option").allTextContents()).find(text => text.startsWith(code))! });
    await page.getByLabel(`${label} scope reason`).fill(disposition === "exclude" ? "Explicit exclusion; avoid overlapping scope" : partial ? "Awaiting quantity or quote" : "Explicit synthetic mapping");
  }
  for (const [kind, value] of Object.entries(golden.additions)) await page.getByLabel(`${kind} %`).fill(String(value));
  await page.getByRole("checkbox", { name: /reviewed the quantity scope/ }).check();
  const responsePromise = page.waitForResponse(r => r.url().endsWith("/estimates/") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Save estimate version" }).click();
  const response = await responsePromise; expect(response.status()).toBe(201); const estimate = await response.json();
  await expect(page).toHaveURL(new RegExp(`estimate=${estimate.id}`));
  await expect(page.getByRole("heading", { name: /Estimate version/ })).toBeVisible();
}
test("user CSV produces a traceable golden BOQ, export and immutable history", async ({ page, browser }) => {
  const id = await workspace(page);
  const downloadPromise = page.waitForEvent("download"); await page.getByRole("link", { name: "Download blank CSV template" }).click(); expect((await downloadPromise).suggestedFilename()).toBe("rate-template.csv");
  await importRates(page); await mappings(page);
  await expect(page.getByTestId("direct-subtotal")).toHaveText(`PKR ${golden.expected.direct_subtotal}`); await expect(page.getByTestId("priced-subtotal")).toHaveText(`PKR ${golden.expected.priced_subtotal}`);
  await expect(page.getByText("Declared scope priced", { exact: true })).toBeVisible();
  const oldUrl = page.url();
  const slab = page.getByTestId("cost-slab_volume"); await slab.getByText("Line evidence", { exact: true }).click(); await expect(slab).toContainText("CONC-001"); await expect(slab).toContainText("Unrounded amount: 640000");
  const exportPromise = page.waitForEvent("download"); await page.getByRole("link", { name: "Download BOQ CSV" }).click(); const exported = await exportPromise; expect(exported.suggestedFilename()).toMatch(/^boq-.*\.csv$/);
  const exportPath = await exported.path(); const text = readFileSync(exportPath!, "utf8"); expect(text).toContain("settings_snapshot"); expect(text).toContain(golden.expected.priced_subtotal);
  await importRates(page, Buffer.from(rates.toString().replace("2000.00", "3000.00"))); await mappings(page);
  await expect(page.getByRole("heading", { name: "Estimate version 2 · Synthetic reference estimate" })).toBeVisible();
  await expect(page.getByTestId("direct-subtotal")).toHaveText("PKR 1120000.00");
  await page.goto(oldUrl); await page.reload(); await expect(page.getByTestId("direct-subtotal")).toHaveText(`PKR ${golden.expected.direct_subtotal}`);
  await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  const context = await browser.newContext(); const other = await context.newPage(); await other.goto("/register"); await other.getByLabel("Organization name").fill("Foreign estimating"); await other.getByLabel("Email", { exact: true }).fill(`foreign-cost-${Date.now()}@example.com`); await other.getByLabel("Password", { exact: true }).fill("browser-test-password"); await other.getByRole("button", { name: "Create workspace" }).click(); await expect(other).toHaveURL(/\/projects$/); await other.goto(`/projects/${id}/estimating`); await expect(other.getByRole("heading", { name: "Page unavailable" })).toBeVisible(); await context.close();
});
test("missing quote and thickness remain unresolved and no zero budget appears", async ({ page }) => {
  await workspace(page, false); await importRates(page); await mappings(page, true);
  await expect(page.getByText("Incomplete pricing", { exact: true })).toBeVisible(); await expect(page.getByTestId("direct-subtotal")).toHaveText("Unavailable"); await expect(page.getByTestId("priced-subtotal")).toHaveText("Unavailable");
  await expect(page.getByTestId("cost-slab_volume")).toContainText("unavailable"); await expect(page.getByTestId("cost-gross_floor_area")).toContainText("unpriced");
  await page.reload(); await expect(page.getByTestId("priced-subtotal")).toHaveText("Unavailable");
});
