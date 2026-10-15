import { defineConfig, devices } from "@playwright/test";
const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000";
// Resolve trusted localhost to the Compose web service in the browser container.
const hostRules = process.env.E2E_CHROMIUM_HOST_RULES;
// Multi-save/history workflows share a bounded budget on resource-limited local hosts.
// Individual stalled actions stay bounded; assertion timeouts and retries are unchanged.
export default defineConfig({testDir: "./e2e", timeout: 90_000, fullyParallel: false, workers: 1, reporter: "list", use: {baseURL, actionTimeout: 30_000, navigationTimeout: 30_000, trace: "retain-on-failure", launchOptions: {args: [...(hostRules ? [`--host-resolver-rules=${hostRules}`, "--no-proxy-server"] : []), "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}}, projects: [{name:"chromium", use:{...devices["Desktop Chrome"]}}]});
