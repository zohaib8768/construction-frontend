import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

const column = readFileSync(new URL("../fixtures/ifc/column-straight-rectangle-tessellation.ifc", import.meta.url));
const architecture = readFileSync(new URL("../fixtures/ifc/Building-Architecture.ifc", import.meta.url));
const rates = readFileSync(new URL("../fixtures/rates.csv", import.meta.url), "utf8");
type Quantity = { id: string; element_id: string; kind: string; value: string | null; unit: string };
type Element = { id: string; express_id: number; name: string; geometry: { render: boolean } };
type Model = { id: string; source_hash: string; snapshot: { quantities: Quantity[]; elements: Element[] }; coverage: { elements: number; rendered: number; geometry_unavailable: number } };

async function workspace(page: Page) {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("IFC E2E"); await page.getByLabel("Email", { exact: true }).fill(`ifc-${Date.now()}@example.com`); await page.getByLabel("Password", { exact: true }).fill("browser-test-password"); await page.getByRole("button", { name: "Create workspace" }).click(); await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: "Create your first project" }).click(); await page.getByLabel("Project name").fill("Licensed IFC test project"); await page.getByRole("button", { name: "Create project", exact: true }).click(); await expect(page.getByRole("heading", { name: "Licensed IFC test project" })).toBeVisible();
  const id = page.url().split("/").at(-2)!; await page.getByRole("link", { name: "Open IFC models" }).click(); return id;
}
async function importModel(page: Page, projectId: string, raw: Buffer, name: string) {
  await page.getByLabel("IFC name").fill(name); await page.getByLabel("IFC source", { exact: true }).fill("buildingSMART CC BY 4.0 interoperability fixture — permitted test use"); await page.getByLabel("IFC source classification").selectOption("true"); await page.getByLabel("IFC file").setInputFiles({ name: "licensed-fixture.ifc", mimeType: "application/x-step", buffer: raw }); await page.getByRole("checkbox", { name: "I have permission to use this model and understand the import limits." }).check();
  const pending = page.waitForResponse(r => r.url().endsWith("/ifc-uploads/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Upload and process IFC" }).click(); const response = await pending; expect(response.status()).toBe(202); const queued = await response.json();
  await expect(page.getByTestId("ifc-job-status")).toHaveText("completed", { timeout: 60000 });
  const job = await page.evaluate(async ({ projectId, jobId }) => (await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${jobId}/`)).json(), { projectId, jobId: queued.id });
  expect(job.model_version_id).toBeTruthy(); await expect(page).toHaveURL(new RegExp(`model=${job.model_version_id}`));
  const model: Model = await page.evaluate(async ({ projectId, modelId }) => (await fetch(`/api/v1/projects/${projectId}/ifc-models/${modelId}/`)).json(), { projectId, modelId: job.model_version_id }); return { model, job };
}

test("real inch-unit IFC is processed by Celery and selectable in the local Fragments viewer", async ({ page, browser }) => {
  test.setTimeout(90000); const projectId = await workspace(page); const external: string[] = []; const pageErrors: string[] = []; page.on("pageerror", e => pageErrors.push(e.message));
  page.on("request", request => { const url = request.url(); if (url.startsWith("http") && new URL(url).origin !== new URL(page.url()).origin) external.push(url); });
  const { model } = await importModel(page, projectId, column, "Licensed inch column"); expect(model.source_hash).toBe(createHash("sha256").update(column).digest("hex")); expect(model.coverage.elements).toBe(1); expect(model.coverage.rendered).toBe(1);
  await expect(page.getByTestId("ifc-viewer-ready")).toHaveText("Viewer ready", { timeout: 30000 }); const canvas = page.getByTestId("ifc-canvas"); await expect(canvas).toHaveAttribute("data-renderer", "thatopen-fragments/3.4.8");
  const element = model.snapshot.elements[0]; const box = (await canvas.boundingBox())!; await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } }); await expect(page.getByTestId("ifc-picked-element")).toContainText(element.id); await expect(canvas).toHaveAttribute("data-picked-express-id", String(element.express_id)); await expect(page.getByTestId(`ifc-element-${element.id}`)).toBeVisible();
  const volume = model.snapshot.quantities.find(q => q.kind === "geometry_volume")!; await expect(page.getByTestId(`ifc-quantity-${volume.id}`).locator("summary strong")).toHaveText("0.125852652 m3"); const net = model.snapshot.quantities.find(q => q.kind === "net_volume")!; await expect(page.getByTestId(`ifc-quantity-${net.id}`).locator("summary strong")).toHaveText("Unavailable");
  const pendingDownload = page.waitForEvent("download"); await page.getByRole("link", { name: "Download imported IFC source" }).click(); const download = await pendingDownload; expect(createHash("sha256").update(readFileSync((await download.path())!)).digest("hex")).toBe(model.source_hash);
  await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false); expect(external).toEqual([]); expect(pageErrors).toEqual([]);
  const otherContext = await browser.newContext(); const other = await otherContext.newPage(); await other.goto("/register"); await other.getByLabel("Organization name").fill("Foreign IFC"); await other.getByLabel("Email", { exact: true }).fill(`foreign-ifc-${Date.now()}@example.com`); await other.getByLabel("Password", { exact: true }).fill("browser-test-password"); await other.getByRole("button", { name: "Create workspace" }).click(); await expect(other).toHaveURL(/\/projects$/); await other.goto(`/projects/${projectId}/ifc?model=${model.id}`); await expect(other.getByRole("heading", { name: "Page unavailable" })).toBeVisible(); await otherContext.close();
});

test("licensed architecture exposes partial geometry and maps authored IFC quantities to a traced estimate", async ({ page }) => {
  test.setTimeout(90000); const projectId = await workspace(page); const { model } = await importModel(page, projectId, architecture, "Licensed architecture"); expect(model.coverage.elements).toBe(13); expect(model.coverage.rendered).toBe(11); expect(model.coverage.geometry_unavailable).toBe(2);
  const missing = model.snapshot.elements.find(e => !e.geometry.render)!; await page.getByTestId(`ifc-select-${missing.express_id}`).click(); await expect(page.getByTestId(`ifc-element-${missing.id}`)).toBeVisible();
  const library = await page.evaluate(async ({ projectId, rates }) => { const form = new FormData(); form.set("file", new File([rates], "rates.csv", { type: "text/csv" })); form.set("metadata", JSON.stringify({ name: "Synthetic IFC test rates", source: "fixtures/rates.csv — synthetic", currency: "PKR", region: "Pakistan", effective_date: "2026-10-14" })); const csrf = document.cookie.split("; ").find(c => c.startsWith("csrf="))?.slice(5) || ""; const response = await fetch(`/api/v1/projects/${projectId}/rate-libraries/import/`, { method: "POST", headers: { "X-CSRF-Token": csrf }, body: form }); return { status: response.status, body: await response.json() }; }, { projectId, rates }); expect(library.status).toBe(201);
  await page.goto(`/projects/${projectId}/ifc?model=${model.id}&library=${library.body.id}`); const quantity = model.snapshot.quantities.find(q => q.kind === "net_volume" && q.value !== null)!; const rate = library.body.items.find((r: { cost_code: string }) => r.cost_code === "CONC-001");
  await page.getByLabel("IFC estimate name").fill("Synthetic IFC volume scope");
  for (const q of model.snapshot.quantities) { await page.getByTestId(`ifc-disposition-${q.id}`).selectOption(q.id === quantity.id ? "rate" : "exclude"); await page.getByTestId(`ifc-reason-${q.id}`).fill(q.id === quantity.id ? "Explicit authored net-volume test scope" : "Explicitly excluded overlap or unavailable scope"); }
  await page.locator(`select[name="rate-${quantity.id}"]`).selectOption(rate.id); await page.getByRole("checkbox", { name: "I reviewed imported quantity coverage, overlapping gross/net scope and all five addition percentages." }).check(); const pending = page.waitForResponse(r => r.url().endsWith("/estimates/") && r.request().method() === "POST"); await page.getByRole("button", { name: "Save IFC estimate version" }).click(); const response = await pending; expect(response.status()).toBe(201); const estimate = await response.json();
  const line = estimate.lines.find((l: { quantity_id: string }) => l.quantity_id === quantity.id); expect(line.quantity).toBe(quantity.value); expect(line.quantity_source_type).toBe("ifc"); expect(line.quantity_inputs.quantity_express_id).toBeTruthy(); await expect(page.getByTestId("priced-subtotal")).toContainText(estimate.priced_subtotal); await expect(page.getByTestId(`cost-${quantity.id}`)).toContainText(line.amount);
  const pendingDownload = page.waitForEvent("download"); await page.getByRole("link", { name: "Download BOQ CSV" }).click(); const csv = readFileSync((await (await pendingDownload).path())!, "utf8"); expect(csv).toContain(model.id); expect(csv).toContain(quantity.id); expect(csv).toContain("ifc"); expect(csv).toContain(estimate.priced_subtotal);
  const unchanged = await page.evaluate(async ({ projectId, modelId }) => (await fetch(`/api/v1/projects/${projectId}/ifc-models/${modelId}/`)).json(), { projectId, modelId: model.id }); expect(unchanged).toEqual(model); await page.reload(); await expect(page.getByTestId("priced-subtotal")).toContainText(estimate.priced_subtotal);
});

test("reviewed column translation creates a native immutable revision and professional handoff", async ({page}) => {
  test.setTimeout(120000);const projectId=await workspace(page);const {model}=await importModel(page,projectId,column,"Licensed column edit source");
  const originalHash=model.source_hash;
  await page.getByLabel("Column to translate").selectOption(model.snapshot.elements[0].id);
  await page.getByLabel("World X translation (m)").fill("1");await page.getByLabel("World Y translation (m)").fill("0.5");
  const pendingPreview=page.waitForResponse(r=>r.url().endsWith("/edit-preview/"));await page.getByRole("button",{name:"Preview native translation",exact:true}).click();const previewResponse=await pendingPreview;expect(previewResponse.status()).toBe(200);const report=await previewResponse.json();expect(report.status).toBe("validated");expect(report.validation.selected_volume_before_m3).toBe(report.validation.selected_volume_after_m3);
  await expect(page.getByRole("region",{name:"Native IFC edit preview"})).toContainText("Needs professional review");
  const before=await page.evaluate(async projectId=>(await fetch(`/api/v1/projects/${projectId}/ifc-models/`)).json(),projectId);expect(before.total).toBe(1);
  await page.getByLabel("Revision review reason").fill("Synthetic acceptance: move isolated column by 1m X and 0.5m Y; request professional review");await page.getByLabel(/I reviewed this exact translation/).check();
  const pendingApply=page.waitForResponse(r=>r.url().endsWith("/edits/"));await page.getByRole("button",{name:"Create separate IFC revision",exact:true}).click();const applied=await pendingApply;expect(applied.status()).toBe(202);const job=await applied.json();
  // The displayed status may still belong to the initial import while React updates.
  await expect.poll(async()=>page.evaluate(async ({projectId,jobId})=>(await(await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${jobId}/`)).json()).status,{projectId,jobId:job.id}),{timeout:60000}).toBe("completed");
  const completed=await page.evaluate(async ({projectId,jobId})=>(await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${jobId}/`)).json(),{projectId,jobId:job.id});
  await expect(page).toHaveURL(new RegExp(`model=${completed.model_version_id}`),{timeout:30000});
  await expect(page.getByTestId("ifc-job-status")).toHaveText("completed",{timeout:60000});
  await expect(page.getByRole("region",{name:"IFC edit professional handoff"})).toBeVisible();
  const state=await page.evaluate(async ({projectId,modelId,jobId})=>{
    const original=await (await fetch(`/api/v1/projects/${projectId}/ifc-models/${modelId}/`)).json();const latest=await (await fetch(`/api/v1/projects/${projectId}/ifc-jobs/${jobId}/`)).json();const child=await (await fetch(`/api/v1/projects/${projectId}/ifc-models/${latest.model_version_id}/`)).json();
    return {original,child};
  },{projectId,modelId:model.id,jobId:job.id});
  expect(state.original.source_hash).toBe(originalHash);expect(state.child.parent_version_id).toBe(model.id);expect(state.child.source_hash).toBe(report.output_hash);expect(state.child.snapshot.original_input.edit_provenance.proof_hash).toBe(report.proof_hash);
  const pendingDownload=page.waitForEvent("download");await page.getByRole("button",{name:"Download professional handoff JSON"}).click();const handoff=JSON.parse(readFileSync((await(await pendingDownload).path())!,"utf8"));expect(handoff.model_version_id).toBe(state.child.id);expect(handoff.structural_analysis).toBe("unsupported");expect(handoff.review_status).toBe("needs_review");
  await page.setViewportSize({width:390,height:844});await page.getByText("Retained immutable native edit proof",{exact:true}).click();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);await page.screenshot({path:test.info().outputPath("ifc-edit-mobile.png")});
  await page.getByRole("link",{name:"Compare this edit with its source"}).click();await expect(page).toHaveURL(new RegExp(`before=${model.id}&after=${state.child.id}`));await expect(page.getByRole("heading",{name:"Compare two saved IFC revisions",exact:true})).toBeVisible();
  await expect(page.getByLabel("Before IFC version")).toHaveValue(model.id);await expect(page.getByLabel("After IFC version")).toHaveValue(state.child.id);await page.getByLabel("Comparison name").fill("Synthetic native placement review");const pendingComparison=page.waitForResponse(r=>r.url().endsWith("/ifc-comparisons/")&&r.request().method()==="POST");await page.getByRole("button",{name:"Compare and save IFC revisions",exact:true}).click();const compared=await pendingComparison;expect(compared.status()).toBe(201);const comparison=await compared.json();expect(comparison.review_status).toBe("needs_review");expect(comparison.result.after.snapshot.original_input.edit_provenance.proof_hash).toBe(report.proof_hash);await expect(page.getByRole("complementary",{name:"After retained native edit evidence"})).toContainText("counts exclude placement");await expect(page.getByTestId("revision-review-status")).toHaveText("needs review");

});
