import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { ConceptVersion } from "../lib/concept-types";
import { quantityLabels, type Estimate, type RateLibrary } from "../lib/estimating-types";
import type { CalendarVersion, Graph, Schedule } from "../lib/scheduling-types";
import type { Baseline, Scenario } from "../lib/scenario-types";
import type { AssistantInteraction, EvidenceBundle } from "../lib/assistant-types";

const fixtureRoot = new URL("../fixtures/case-study/", import.meta.url);
const manifestBytes = readFileSync(new URL("manifest.json", fixtureRoot));
const fixture = JSON.parse(manifestBytes.toString("utf8"));
const files = Object.fromEntries(["rates.csv", "activities.csv", "dependencies.csv"].map(name => [name, readFileSync(new URL(name, fixtureRoot))]));
const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

async function save<T>(page: Page, endpoint: string, button: string): Promise<T> {
  const pending = page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().method() === "POST");
  await page.getByRole("button", { name: button, exact: true }).click();
  const response = await pending; expect(response.status(), endpoint).toBe(201);
  return response.json() as Promise<T>;
}
async function screenshot(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path, mask: [page.locator(".sidebar-bottom")], maskColor: "#e2e8f0" });
  await info.attach(name, { path, contentType: "image/png" });
}

// One synthetic automated UI sample: not a human usability or engine CPU benchmark.
test("synthetic case study: guided concept to exact scenario, evidence and reports", async ({ page, browserName, browser }, info) => {
  test.setTimeout(process.env.P08_LIVE_AI === "1" ? 300_000 : 180_000);
  page.setDefaultTimeout(30_000);
  const stages: { name: string; wall_ms: number; completed: boolean }[] = [];
  const observed: Record<string, unknown> = {}; const provenance: Record<string, unknown> = {};
  const ai: Record<string, unknown> = { status: "not_requested", opt_in: "P08_LIVE_AI=1" };
  let complete = false; const started = performance.now();
  async function stage<T>(name: string, action: () => Promise<T>): Promise<T> {
    const item = { name, wall_ms: 0, completed: false }; stages.push(item); const start = performance.now();
    try { const result = await test.step(name, action); item.completed = true; return result; }
    finally { item.wall_ms = Math.round((performance.now() - start) * 100) / 100; }
  }
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const [name, bytes] of Object.entries(files)) expect(sha256(bytes), name).toBe(fixture.files[name].sha256);
    const base = await stage("registration_and_explicit_project_setup_ui", async () => {
      await page.goto("/register");
      await page.getByLabel("Organization name").fill("Synthetic case-study browser workspace");
      await page.getByLabel("Email", { exact: true }).fill(`case-study-${Date.now()}@example.com`);
      await page.getByLabel("Password", { exact: true }).fill("browser-test-password");
      await page.getByRole("button", { name: "Create workspace", exact: true }).click();
      await expect(page).toHaveURL(/\/projects$/);
      await page.getByRole("link", { name: "Create your first project" }).click();
      await page.getByLabel("Project name").fill(fixture.project.name);
      await page.getByLabel("Currency code").fill(fixture.project.currency);
      await page.getByLabel("Region", { exact: true }).fill(fixture.project.region);
      await page.getByLabel("Timezone", { exact: true }).fill(fixture.project.timezone);
      await page.getByLabel("Display units").selectOption(fixture.project.unit_preferences);
      await page.getByLabel("Hours per working day").fill(String(fixture.project.calendar.hours_per_day));
      for (const [index, day] of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].entries())
        await page.getByRole("checkbox", { name: day, exact: true }).setChecked(fixture.project.calendar.working_weekdays.includes(index));
      await page.getByRole("button", { name: "Create project", exact: true }).click();
      await expect(page.getByRole("heading", { name: fixture.project.name, exact: true })).toBeVisible();
      return `/projects/${page.url().split("/").at(-2)}`;
    });
    await stage("onboarding_keyboard_and_desktop_evidence", async () => {
      await page.getByRole("link", { name: "Follow the project guide" }).click();
      await expect(page.getByRole("heading", { name: "Getting started", exact: true })).toBeVisible();
      await expect(page.getByRole("main")).toHaveCount(1); await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await page.goto(page.url()); await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
      await page.keyboard.press("Enter"); await expect(page.getByRole("main")).toBeFocused();
      await page.getByText("Show the synthetic practice inputs", { exact: true }).click();
      await expect(page.getByRole("main")).toContainText("10 × 8 m");
      await screenshot(page, info, "case-study-desktop-guide");
      await page.getByRole("link", { name: "Open concept workflow", exact: true }).click();
    });
    const concept = await stage("concept_preview_and_save_ui", async () => {
      await page.getByLabel("Concept name", { exact: true }).fill(fixture.concept.name);
      await page.getByRole("combobox", { name: "Plot units", exact: true }).selectOption(fixture.concept.plot.unit);
      await page.getByLabel("Plot width", { exact: true }).fill(fixture.concept.plot.width);
      await page.getByLabel("Plot depth", { exact: true }).fill(fixture.concept.plot.depth);
      await page.getByRole("combobox", { name: "Building units", exact: true }).selectOption(fixture.concept.building.unit);
      for (const [label, key] of [["Footprint width", "footprint_width"], ["Footprint depth", "footprint_depth"], ["Floor-to-floor height", "floor_to_floor_height"], ["Slab thickness (optional)", "slab_thickness"]])
        await page.getByLabel(label, { exact: true }).fill(fixture.concept.building[key]);
      await page.getByLabel("Storeys", { exact: true }).fill(String(fixture.concept.building.storeys));
      await page.getByRole("button", { name: "Preview concept", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Unsaved preview", exact: true })).toBeVisible();
      const saved = await save<ConceptVersion>(page, "/concept-models/", "Save new version");
      await expect(page.getByRole("heading", { name: "Saved version 1", exact: true })).toBeVisible();
      const quantities = Object.fromEntries(saved.snapshot.quantities.map(q => [q.kind, q.value]));
      expect(quantities).toEqual(fixture.expected.baseline.quantities); observed.baseline_quantities = quantities;
      provenance.concept = { content_hash: saved.snapshot.content_hash, engine_version: saved.snapshot.engine_version }; return saved;
    });
    const estimate = await stage("rate_csv_scope_and_estimate_ui", async () => {
      await page.goto(`${base}/estimating`); const form = page.getByRole("form", { name: "Import rate library" });
      await form.getByLabel("Library name").fill(fixture.rate_library.name);
      await form.getByLabel("Rate source").fill(fixture.rate_library.source);
      await form.getByLabel("Rate region").fill(fixture.rate_library.region);
      await form.getByLabel("Effective date").fill(fixture.rate_library.effective_date);
      await form.getByLabel("Rate CSV").setInputFiles({ name: "rates.csv", mimeType: "text/csv", buffer: files["rates.csv"] });
      const library = await save<RateLibrary>(page, "/rate-libraries/import/", "Import new rate version");
      await expect(page).toHaveURL(new RegExp(`library=${library.id}`));
      const mapping = page.getByRole("form", { name: "Create estimate" });
      await mapping.getByLabel("Estimate name").fill("Synthetic case-study BOQ");
      for (const quantity of concept.snapshot.quantities) {
        const label = quantityLabels[quantity.kind]; const code = fixture.mapped_quantities[quantity.kind];
        await mapping.getByLabel(`${label} disposition`).selectOption(code ? "rate" : "exclude");
        if (code) await mapping.getByLabel(`${label} cost code`).selectOption(library.items.find(rate => rate.cost_code === code)!.id);
        await mapping.getByLabel(`${label} scope reason`).fill(code ? "Explicit synthetic scope; invented demonstration rate" : "Explicit exclusion to avoid overlapping priced scope");
      }
      for (const [kind, percent] of Object.entries(fixture.additions)) await mapping.getByLabel(`${kind} %`).fill(String(percent));
      await mapping.getByRole("checkbox", { name: /reviewed the quantity scope/ }).check();
      const saved = await save<Estimate>(page, "/estimates/", "Save estimate version");
      await expect(page.getByTestId("priced-subtotal")).toHaveText(`PKR ${fixture.expected.baseline.priced_subtotal}`);
      expect(saved.direct_subtotal).toBe(fixture.expected.baseline.direct_subtotal); expect(saved.priced_subtotal).toBe(fixture.expected.baseline.priced_subtotal);
      expect(saved.is_demo_data).toBe(true); expect(saved.coverage).toEqual({ total: 4, priced: 2, excluded: 2, unavailable: 0, unpriced: 0, status: "priced_scope" });
      observed.baseline_estimate = { direct_subtotal: saved.direct_subtotal, priced_subtotal: saved.priced_subtotal, currency: saved.currency, coverage: saved.coverage };
      provenance.estimate = { content_hash: saved.content_hash, engine_version: saved.calculation_rules_version, rate_source_hash: saved.rate_source_hash }; return saved;
    });
    const schedule = await stage("activity_csv_calendar_productivity_and_schedule_ui", async () => {
      await page.goto(`${base}/schedule`); const graphForm = page.getByRole("form", { name: "Import activity graph" });
      await graphForm.getByLabel("Graph name").fill(fixture.activity_metadata.name);
      await graphForm.getByLabel("Activity source").fill(fixture.activity_metadata.source);
      await graphForm.getByLabel("Source classification").selectOption("true");
      for (const [label, name] of [["Activities CSV", "activities.csv"], ["Dependencies CSV", "dependencies.csv"]])
        await graphForm.getByLabel(label).setInputFiles({ name, mimeType: "text/csv", buffer: files[name] });
      const graph = await save<Graph>(page, "/activities/import/", "Import graph version");
      await expect(page).toHaveURL(new RegExp(`graph=${graph.id}`));
      const calendarForm = page.getByRole("form", { name: "Create work calendar" });
      await calendarForm.getByLabel("Calendar name").fill(fixture.calendar.name);
      await calendarForm.getByLabel("Calendar hours per day").fill(String(fixture.calendar.hours_per_day));
      await calendarForm.getByLabel("Calendar timezone").fill(fixture.calendar.timezone);
      await calendarForm.getByLabel("Holidays", { exact: true }).fill("");
      await calendarForm.getByRole("checkbox", { name: /reviewed the working week/ }).check();
      const calendar = await save<CalendarVersion>(page, "/calendars/", "Save calendar version");
      await expect(page).toHaveURL(new RegExp(`calendar=${calendar.id}`));
      const form = page.getByRole("form", { name: "Calculate schedule" });
      await form.getByLabel("Schedule name").fill("Synthetic case-study productivity schedule");
      await form.getByLabel("Schedule start date").fill(fixture.start_date);
      await form.getByLabel("C duration source").selectOption(concept.snapshot.quantities.find(q => q.kind === fixture.productivity.quantity_kind)!.id!);
      await form.getByLabel("C daily productivity (m2/workday)").fill(fixture.productivity.daily_productivity);
      await form.getByLabel("C duration scope reason").fill(fixture.productivity.reason);
      await form.getByRole("checkbox", { name: /reviewed the durations/ }).check();
      const saved = await save<Schedule>(page, "/schedules/calculate/", "Save schedule run");
      await expect(page.getByTestId("schedule-duration")).toHaveText("11 working days");
      expect(saved.project_duration_workdays).toBe(fixture.expected.baseline.duration_workdays); expect(saved.project_finish_date).toBe(fixture.expected.baseline.finish_date);
      expect(saved.critical_activities).toEqual(fixture.expected.baseline.critical_activities);
      expect(saved.lines.find(line => line.key === "C")?.duration_workdays).toBe(fixture.expected.baseline.activity_C_duration);
      observed.baseline_schedule = { workdays: saved.project_duration_workdays, finish_date: saved.project_finish_date, critical_activities: saved.critical_activities };
      provenance.schedule = { content_hash: saved.content_hash, engine_version: saved.engine_version, calendar_hash: calendar.content_hash }; return saved;
    });
    const baseline = await stage("freeze_coherent_baseline_ui", async () => {
      await page.goto(`${base}/scenarios`);
      await page.getByLabel("Baseline design version").selectOption(concept.id); await page.getByLabel("Baseline estimate version").selectOption(estimate.id); await page.getByLabel("Baseline schedule run").selectOption(schedule.id);
      await page.getByLabel("Baseline name").fill("Frozen synthetic case-study baseline");
      await page.getByRole("checkbox", { name: "I reviewed these saved versions and their coverage." }).check();
      const saved = await save<Baseline>(page, "/baselines/", "Freeze baseline"); await expect(page.getByRole("form", { name: "Simulate scenario" })).toBeVisible();
      provenance.baseline = { content_hash: saved.content_hash, engine_version: saved.engine_version }; return saved;
    });
    const scenario = await stage("explicit_width_scenario_ui", async () => {
      await page.getByLabel("Scenario name").fill("Synthetic case-study width 12 m");
      await page.getByRole("checkbox", { name: "Change concept dimensions", exact: true }).check(); await page.getByRole("checkbox", { name: "Change footprint width", exact: true }).check();
      await page.getByLabel("Proposed footprint width", { exact: true }).fill(fixture.scenario_change.footprint_width);
      await page.getByLabel("Dimension change reason").fill(fixture.scenario_change.reason);
      await page.getByRole("checkbox", { name: "I reviewed the proposed changes and understand that the baseline stays unchanged." }).check();
      const saved = await save<Scenario>(page, "/scenarios/", "Simulate and save scenario"); await expect(page).toHaveURL(new RegExp(`scenario=${saved.id}`));
      const metric = (key: string) => saved.metrics.find(value => value.key === key)!;
      expect(metric("cost:priced_subtotal")).toMatchObject({ baseline: fixture.expected.baseline.priced_subtotal, proposed: fixture.expected.scenario.priced_subtotal, delta: fixture.expected.scenario.priced_subtotal_delta, percent_change: fixture.expected.scenario.priced_subtotal_percent, status: "available" });
      expect(metric("schedule:project_duration_workdays")).toMatchObject({ baseline: "11", proposed: "12", delta: "1", status: "available" });
      const quantities = Object.fromEntries(saved.proposed_concept.quantities.map(q => [q.kind, q.value])); expect(quantities).toEqual(fixture.expected.scenario.quantities);
      expect(saved.proposed_schedule.project_finish_date).toBe(fixture.expected.scenario.finish_date); expect(saved.proposed_schedule.critical_activities).toEqual(fixture.expected.scenario.critical_activities);
      const uiMetric = page.getByTestId("scenario-metric-cost:priced_subtotal"); await expect(uiMetric).toContainText(fixture.expected.scenario.priced_subtotal_delta);
      await uiMetric.scrollIntoViewIfNeeded(); await screenshot(page, info, "case-study-desktop-scenario");
      observed.scenario = { quantities, priced_subtotal: saved.proposed_estimate.priced_subtotal, cost_delta: metric("cost:priced_subtotal").delta, percent_change: metric("cost:priced_subtotal").percent_change, workdays: saved.proposed_schedule.project_duration_workdays, finish_date: saved.proposed_schedule.project_finish_date };
      provenance.scenario = { content_hash: saved.content_hash, engine_version: saved.engine_version, report_version: saved.report_version }; return saved;
    });
    await stage("saved_evidence_and_optional_ai_ui", async () => {
      await page.goto(`${base}/assistant`); await page.getByLabel("Assistant evidence source").selectOption(`scenario:${scenario.id}`);
      const pending = page.waitForResponse(response => response.url().includes("/assistant/evidence/?") && response.request().method() === "GET");
      await page.getByRole("button", { name: "View saved evidence", exact: true }).click(); const response = await pending; expect(response.status()).toBe(200);
      const evidence: EvidenceBundle = await response.json();
      const delta = evidence.facts.find(fact => fact.value === fixture.expected.scenario.priced_subtotal_delta && fact.unit === "PKR" && fact.citation.field.endsWith("/delta"))!;
      expect(delta).toBeDefined(); expect(delta.citation.source_hash).toBe(scenario.content_hash);
      const fact = page.getByTestId(`assistant-evidence-${delta.id}`); await expect(fact).toContainText(`${fixture.expected.scenario.priced_subtotal_delta} PKR`);
      await expect(fact.getByRole("link")).toHaveAttribute("href", `${base}/scenarios?scenario=${scenario.id}#scenario-metric-cost:priced_subtotal`);
      provenance.evidence = { evidence_hash: evidence.evidence_hash, tool_version: evidence.tool_version, truncated: evidence.truncated };
      observed.saved_evidence = { delta: delta.value, unit: delta.unit, status: delta.status, source_hash_matches_scenario: true };
      ai.provider_status = await page.getByTestId("assistant-status").innerText();
      if (process.env.P08_LIVE_AI === "1") {
        await expect(page.getByTestId("assistant-configured-provider"), "Legacy P08_LIVE_AI evaluation requires AI_PROVIDER=ollama").toContainText("Provider: Ollama");
        expect(ai.provider_status, "Opted-in local AI must be available").toBe("Available"); const ids = new Set(evidence.facts.map(value => value.id));
        await page.getByLabel("Assistant question").fill("Explain the saved priced subtotal change and its recorded contributors, preserving missingness.");
        const pendingAnswer = page.waitForResponse(response => response.url().endsWith("/assistant/") && response.request().method() === "POST", { timeout: 130_000 });
        const aiStart = performance.now(); await page.getByRole("button", { name: "Ask project assistant", exact: true }).click(); const answerResponse = await pendingAnswer; expect(answerResponse.status()).toBe(201);
        const answer: AssistantInteraction = await answerResponse.json(); expect(answer.claims.some(value => value.id === delta.id)).toBe(true); expect(answer.claims.every(value => ids.has(value.id))).toBe(true);
        Object.assign(ai, { status: "completed", wall_ms: Math.round(performance.now() - aiStart), model_digest: answer.provider.model_digest, prompt_version: answer.provider.prompt_version, input_tokens: answer.provider.input_tokens, output_tokens: answer.provider.output_tokens, provider_duration_ms: answer.provider.duration_ms });
      }
      await fact.getByRole("link").click(); await expect(page.getByTestId("scenario-metric-cost:priced_subtotal")).toContainText(fixture.expected.scenario.priced_subtotal_delta);
    });
    await stage("download_reports_immutable_sources_and_mobile_ui", async () => {
      const reports: Record<string, unknown> = {};
      for (const [format, label] of [["html", "Download scenario report"], ["json", "Download scenario JSON"]]) {
        const pending = page.waitForEvent("download"); await page.getByRole("link", { name: label, exact: true }).click(); const download = await pending;
        expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`)); const bytes = readFileSync((await download.path())!);
        if (format === "json") expect(JSON.parse(bytes.toString("utf8")).scenario).toEqual(scenario);
        else { expect(bytes.toString("utf8")).toContain(scenario.content_hash); expect(bytes.toString("utf8")).toContain("human review"); }
        reports[format] = { sha256: sha256(bytes), bytes: bytes.length };
      }
      provenance.reports = reports;
      // Read-only public routes verify simulation/export left frozen sources unchanged.
      const unchanged = await page.evaluate(async path => { const response = await fetch(`/api/v1${path}`); return { status: response.status, body: await response.json() }; }, `${base}/baselines/${baseline.id}/`);
      expect(unchanged.status).toBe(200); expect(unchanged.body).toEqual(baseline);
      await page.reload(); await expect(page.getByTestId("scenario-metric-cost:priced_subtotal")).toContainText(fixture.expected.scenario.priced_subtotal_delta);
      await page.setViewportSize({ width: 390, height: 844 }); await page.getByTestId("scenario-metric-cost:priced_subtotal").scrollIntoViewIfNeeded();
      const metrics = page.getByRole("region", { name: "Baseline and proposed quantities, cost and schedule", exact: true });
      await metrics.focus(); await expect(metrics).toBeFocused(); await page.keyboard.press("ArrowRight");
      await expect.poll(() => metrics.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
      const mobileDelta = page.getByTestId("scenario-metric-cost:priced_subtotal").locator("td").nth(3);
      await mobileDelta.scrollIntoViewIfNeeded(); await expect(mobileDelta).toBeInViewport({ ratio: 1 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await screenshot(page, info, "case-study-mobile-scenario");
      observed.accessibility = { one_main_and_h1_on_guide: true, keyboard_skip_link: true, keyboard_table_pan: true, mobile_delta_in_view: true, mobile_viewport: { width: 390, height: 844 }, horizontal_overflow: false, full_accessibility_audit: false };
    });
    complete = true;
  } finally {
    const artifact = {
      schema_version: "case-study-browser-benchmark/1.0.0", synthetic: true, dataset_version: fixture.dataset_version, status: complete ? "completed" : "incomplete", samples: 1,
      environment: { browser: browserName, browser_version: browser.version(), origin: new URL(info.project.use.baseURL || "http://localhost:3000").origin, platform: process.platform, architecture: process.arch, node: process.version, workers: info.config.workers, live_ai_requested: process.env.P08_LIVE_AI === "1" },
      measurement: { clock: "node:perf_hooks.performance.now", unit: "milliseconds", scope: "Browser automation wall time, including UI actions, network, rendering and assertions against an already-running local stack", total_wall_ms: Math.round((performance.now() - started) * 100) / 100, stages },
      fixtures: { manifest_sha256: sha256(manifestBytes), ...Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, { sha256: sha256(bytes), bytes: bytes.length }])) },
      expected: fixture.expected, observed, provenance, ai,
      limitations: ["One automated synthetic sample; no percentile, engine CPU, throughput, human task-duration or time-saved claim.", "Start-up and image-build times are excluded; local cache and host load are uncontrolled.", "Keyboard skip navigation, accessible control names and mobile overflow are basic checks, not a full WCAG audit.", "IFC import and review are exercised by the separate existing IFC and revision browser tests.", "Screenshots mask account identity. No credentials, authentication headers or cookies are captured in this JSON."],
    };
    const path = info.outputPath("case-study-benchmark.json"); writeFileSync(path, `${JSON.stringify(artifact, null, 2)}\n`);
    await info.attach("case-study-benchmark", { path, contentType: "application/json" });
  }
});
