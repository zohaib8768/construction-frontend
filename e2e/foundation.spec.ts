import { test, expect, type Page } from "@playwright/test";
const password = "browser-test-password";
async function register(page: Page, email: string) {
  await page.goto("/register"); await page.getByLabel("Organization name").fill("E2E Builders"); await page.getByLabel("Email", {exact: true}).fill(email); await page.getByLabel("Password", {exact: true}).fill(password); await page.getByRole("button", {name:"Create workspace"}).click(); await expect(page).toHaveURL(/\/projects$/);
}
async function mutation(page: Page, path: string, body: unknown, method = "PUT") {
  return page.evaluate(async ({path, body, method}) => {
    const csrf = document.cookie.split("; ").find(c=>c.startsWith("csrf="))?.slice(5) || "";
    const r = await fetch(`/api/v1${path}`, {method, headers:{"Content-Type":"application/json","X-CSRF-Token":csrf}, body: JSON.stringify(body)}); return r.status;
  }, {path, body, method});
}
test("register, create, edit, upload, logout and login persist a project", async ({page}) => {
  const email = `e2e-${Date.now()}@example.com`; await register(page, email);
  await page.getByRole("link", {name:"Create your first project"}).click(); await page.getByLabel("Project name").fill("Browser office");
  await expect(page.getByRole("combobox", {name:"Currency code"})).toHaveValue("PKR");
  await page.getByRole("combobox", {name:"Currency code"}).selectOption("USD");
  await page.getByRole("combobox", {name:"Region",exact:true}).selectOption("United States");
  await page.getByRole("combobox", {name:"Timezone",exact:true}).selectOption("America/New_York");
  await page.getByRole("button", {name:"Create project",exact:true}).click(); await expect(page.getByRole("heading", {name:"Browser office"})).toBeVisible();
  const url = page.url(); await page.getByLabel("Text note").setInputFiles({name:"brief.txt",mimeType:"text/plain",buffer:Buffer.from("private project brief")}); await page.getByRole("button",{name:"Upload note"}).click(); await expect(page.getByRole("link",{name:"brief.txt"})).toBeVisible();
  await page.getByRole("link", {name:"Project settings"}).click();
  await expect(page.getByRole("combobox", {name:"Currency code"})).toHaveValue("USD");
  await expect(page.getByRole("combobox", {name:"Region",exact:true})).toHaveValue("United States");
  await expect(page.getByRole("combobox", {name:"Timezone",exact:true})).toHaveValue("America/New_York");
  await page.getByLabel("Project name").fill("Updated browser office"); await page.getByRole("combobox", {name:"Currency code"}).selectOption("GBP"); await page.getByRole("combobox", {name:"Region",exact:true}).selectOption("United Kingdom"); await page.getByRole("combobox", {name:"Timezone",exact:true}).selectOption("Europe/London");
  await page.getByRole("button", {name:"Save changes"}).click(); await expect(page.getByRole("heading", {name:"Updated browser office"})).toBeVisible();
  const details = page.locator("#project-context"); await expect(details).toContainText("GBP"); await expect(details).toContainText("Europe/London");
  await page.getByRole("button",{name:"Sign out"}).click(); await expect(page).toHaveURL(/\/login$/); await page.goto(url); await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email",{exact:true}).fill(email); await page.getByLabel("Password",{exact:true}).fill(password); await page.getByRole("button",{name:"Sign in",exact:true}).click(); await expect(page.getByRole("heading", {name:"Updated browser office"})).toBeVisible();
});
test("another organization cannot open a guessed project", async ({page, browser}) => {
  await register(page, `isolation-${Date.now()}@example.com`); await page.getByRole("link",{name:"Create your first project"}).click(); await page.getByLabel("Project name").fill("Confidential project"); await page.getByRole("button",{name:"Create project",exact:true}).click(); await expect(page.getByRole("heading",{name:"Confidential project"})).toBeVisible(); const url = page.url();
  const context = await browser.newContext(); const other = await context.newPage(); await register(other, `stranger-${Date.now()}@example.com`); await expect(other.getByText("No projects yet")).toBeVisible(); await other.goto(url); await expect(other.getByRole("heading",{name:"Page unavailable"})).toBeVisible(); await other.goto(url.replace("overview", "concept")); await expect(other.getByRole("heading",{name:"Page unavailable"})).toBeVisible(); await context.close();
});
test("viewer sees context and is denied direct write access", async ({page,browser}) => {
  await register(page, `roles-${Date.now()}@example.com`); await page.getByRole("link",{name:"Create your first project"}).click(); await page.getByLabel("Project name").fill("Viewer project"); await page.getByRole("button",{name:"Create project",exact:true}).click(); await expect(page.getByRole("heading",{name:"Viewer project"})).toBeVisible(); const url = page.url(); const id = url.split("/").at(-2)!;
  await page.getByRole("link",{name:"Open concept design"}).click();
  for (const [label, value] of Object.entries({"Concept name":"Viewer concept", "Plot width":"20", "Plot depth":"20", "Footprint width":"10", "Footprint depth":"8", "Storeys":"2", "Floor-to-floor height":"3"})) await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByRole("button",{name:"Save new version"}).click(); await expect(page.getByRole("heading",{name:"Saved version 1",exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Organization members"}).click(); const email = `viewer-${Date.now()}@example.com`; await page.getByLabel("Email",{exact:true}).fill(email); await page.getByLabel("Initial password").fill(password); await page.getByRole("button",{name:"Add member",exact:true}).click(); await expect(page.getByText(email,{exact:true})).toBeVisible();
  await page.goto(`/projects/${id}/settings`); await page.getByLabel("Organization member").selectOption({label:email}); await page.getByLabel("Project role").selectOption("viewer"); await page.getByRole("button",{name:"Assign role"}).click(); await expect(page.getByText(`${email} · viewer`)).toBeVisible();
  const context = await browser.newContext(); const viewer = await context.newPage(); await viewer.goto("/login"); await viewer.getByLabel("Email",{exact:true}).fill(email); await viewer.getByLabel("Password",{exact:true}).fill(password); await viewer.getByRole("button",{name:"Sign in",exact:true}).click(); await expect(viewer).toHaveURL(/\/projects$/); await viewer.goto(url); await expect(viewer.getByRole("heading",{name:"Viewer project"})).toBeVisible(); await expect(viewer.getByRole("link",{name:"Project settings"})).toHaveCount(0);
  expect(await mutation(viewer, `/projects/${id}/`, {name:"Hacked",currency:"PKR",region:"Pakistan",timezone:"Asia/Karachi",unit_preferences:"SI",calendar:{working_weekdays:[0],hours_per_day:8}})).toBe(403);
  await viewer.getByRole("link",{name:"Open concept design"}).click(); await expect(viewer.getByRole("heading",{name:"Saved version 1",exact:true})).toBeVisible(); await expect(viewer.getByTestId("quantity-gross_floor_area").locator("summary strong")).toHaveText("160 m²"); await expect(viewer.getByRole("button",{name:"Save new version"})).toHaveCount(0);
  expect(await mutation(viewer, `/projects/${id}/concept-models/`, {name:"Forbidden", plot:{width:"20",depth:"20",unit:"m"},building:{footprint_width:"10",footprint_depth:"8",storeys:2,floor_to_floor_height:"3",unit:"m",template:"rectangular"}}, "POST")).toBe(403);
  await viewer.goto(`/projects/${id}/estimating`); await expect(viewer.getByRole("heading",{name:"Viewer project"})).toBeVisible(); await expect(viewer.getByRole("button",{name:"Import new rate version"})).toHaveCount(0); await expect(viewer.getByRole("button",{name:"Save estimate version"})).toHaveCount(0);
  expect(await mutation(viewer, `/projects/${id}/estimates/`, {name:"Forbidden",model_version_id:"00000000-0000-0000-0000-000000000001",rate_library_id:"00000000-0000-0000-0000-000000000002",mappings:[{quantity_id:"00000000-0000-0000-0000-000000000003",disposition:"exclude",reason:"forbidden"}],additions:{allowance:"0",overhead:"0",contingency:"0",tax:"0",markup:"0"}}, "POST")).toBe(403);
  await viewer.goto(`/projects/${id}/schedule`); await expect(viewer.getByRole("heading",{name:"Viewer project"})).toBeVisible();
  for (const name of ["Import graph version", "Save calendar version", "Save schedule run"]) await expect(viewer.getByRole("button", {name})).toHaveCount(0);
  expect(await mutation(viewer, `/projects/${id}/calendars/`, {name:"Forbidden",working_weekdays:[0],hours_per_day:8,holidays:[],timezone:"Asia/Karachi"}, "POST")).toBe(403);
  expect(await mutation(viewer, `/projects/${id}/schedules/calculate/`, {name:"Forbidden",activity_version_id:"00000000-0000-0000-0000-000000000001",calendar_id:"00000000-0000-0000-0000-000000000002",start_date:"2026-10-16",duration_mappings:[]}, "POST")).toBe(403);
  await viewer.goto(`/projects/${id}/scenarios`); await expect(viewer.getByRole("heading",{name:"Viewer project"})).toBeVisible();
  await expect(viewer.getByRole("form",{name:"Freeze baseline"})).toHaveCount(0); await expect(viewer.getByRole("form",{name:"Simulate scenario"})).toHaveCount(0);
  expect(await mutation(viewer, `/projects/${id}/baselines/`, {name:"Forbidden",model_version_id:"00000000-0000-0000-0000-000000000001",estimate_id:"00000000-0000-0000-0000-000000000002",schedule_run_id:"00000000-0000-0000-0000-000000000003"}, "POST")).toBe(403);
  expect(await mutation(viewer, `/projects/${id}/scenarios/`, {name:"Forbidden",baseline_id:"00000000-0000-0000-0000-000000000001",changes:[]}, "POST")).toBe(403);
  await viewer.goto(`/projects/${id}/ifc`); await expect(viewer.getByRole("heading",{name:"Viewer project"})).toBeVisible();
  await expect(viewer.getByRole("form",{name:"Upload IFC model"})).toHaveCount(0);
  await expect(viewer.getByRole("form",{name:"Create IFC estimate"})).toHaveCount(0);
  expect(await mutation(viewer, `/projects/${id}/ifc-jobs/00000000-0000-0000-0000-000000000001/retry/`, {}, "POST")).toBe(403);
  await context.close();
});
