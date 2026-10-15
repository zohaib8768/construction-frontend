import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

const fixture = JSON.parse(readFileSync(new URL("../fixtures/concept-baseline.json", import.meta.url), "utf8"));
async function openNewConcept(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Organization name").fill("Concept E2E");
  await page.getByLabel("Email", { exact: true }).fill(`concept-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Concept office");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await page.getByRole("link", { name: "Open concept design" }).click();
  const source = fixture.input;
  for (const [label, value] of Object.entries({ "Concept name": "Reference concept", "Plot width": source.plot_width_m, "Plot depth": source.plot_depth_m, "Footprint width": source.footprint_width_m, "Footprint depth": source.footprint_depth_m, "Storeys": String(source.storeys), "Floor-to-floor height": source.floor_height_m })) {
    await page.getByLabel(label, { exact: true }).fill(String(value));
  }
}
async function assertQuantities(page: Page, values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    const kind = key.replace(/_m[23]$/, "");
    const unit = key.endsWith("m3") ? "m³" : "m²";
    await expect(page.getByTestId(`quantity-${kind}`).locator("summary strong")).toHaveText(`${value} ${unit}`);
  }
}
test("canonical preview, save, revision and historical snapshot stay consistent", async ({ page }) => {
  await openNewConcept(page);
  await page.getByLabel("Slab thickness (optional)").fill(fixture.input.slab_thickness_m);
  await page.getByRole("button", { name: "Preview concept" }).click();
  await expect(page.getByRole("heading", { name: "Unsaved preview" })).toBeVisible();
  await assertQuantities(page, fixture.expected_baseline);
  const responsePromise = page.waitForResponse(r => r.url().endsWith("/concept-models/") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Save new version" }).click();
  const first = await (await responsePromise).json();
  await expect(page.getByRole("heading", { name: "Saved version 1", exact: true })).toBeVisible();
  await assertQuantities(page, fixture.expected_baseline);
  const firstUrl = page.url();
  const canvas = page.getByTestId("concept-viewer").locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-content-hash", first.snapshot.content_hash);
  const rendered = first.snapshot.elements.filter((e: { geometry: { primitive: string; render: boolean } }) => e.geometry.render && e.geometry.primitive === "box").map((e: { key: string }) => e.key).join(",");
  await expect(canvas).toHaveAttribute("data-element-keys", rendered);
  const box = first.snapshot.elements.find((e: { key: string }) => e.key === "storey-2");
  expect(box.geometry.size_m).toEqual(["10", "3", "8"]);
  expect(box.geometry.center_m).toEqual(["0", "4.5", "0"]);
  await page.getByLabel("Footprint width", { exact: true }).fill(fixture.scenario.footprint_width_m);
  await page.getByRole("button", { name: "Preview concept" }).click();
  await assertQuantities(page, fixture.expected_scenario);
  const secondResponsePromise = page.waitForResponse(r => r.url().endsWith("/concept-models/") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Save new version" }).click();
  const second = await (await secondResponsePromise).json();
  expect(second.parent_version_id).toBe(first.id);
  await expect(page.getByRole("heading", { name: "Saved version 2", exact: true })).toBeVisible();
  await page.reload(); await assertQuantities(page, fixture.expected_scenario);
  await page.goto(firstUrl); await assertQuantities(page, fixture.expected_baseline);
  await expect(page.getByLabel("Footprint width", { exact: true })).toHaveValue("10");
  await expect(canvas).toHaveAttribute("data-content-hash", first.snapshot.content_hash);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await expect(canvas).toBeVisible();
});
test("missing thickness is unavailable; invalid geometry cannot be saved", async ({ page }) => {
  await openNewConcept(page);
  await page.getByRole("button", { name: "Preview concept" }).click();
  await expect(page.getByTestId("quantity-slab_volume").locator("summary strong")).toHaveText("Unavailable");
  await page.getByTestId("quantity-slab_volume").locator("summary").click();
  await expect(page.getByText("Slab thickness was not provided; volume is unavailable.", { exact: true })).toBeVisible();
  await page.getByLabel("Footprint width", { exact: true }).fill("21");
  await page.getByRole("button", { name: "Save new version" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("fit within the plot");
  await expect(page.getByText("0 saved versions", { exact: true })).toBeVisible();
});
