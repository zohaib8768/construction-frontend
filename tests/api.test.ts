import { afterEach, expect, test, vi } from "vitest";
import { api, ApiError } from "@/lib/api";
afterEach(() => { vi.unstubAllGlobals(); document.cookie = "csrf=; max-age=0"; });
test("mutation sends the CSRF cookie token in its header", async () => {
  document.cookie = "csrf=test-token"; const fetcher = vi.fn().mockResolvedValue({ok: true, status: 204}); vi.stubGlobal("fetch", fetcher);
  await api("/auth/logout", {method: "POST"});
  expect(fetcher.mock.calls[0][1].headers.get("X-CSRF-Token")).toBe("test-token");
});
test("field errors are exposed as actionable messages", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok: false, status: 422, json: async () => ({details: [{field: "body.timezone", message: "Invalid timezone"}]})}));
  await expect(api("/projects/", {method: "POST"})).rejects.toThrow("body.timezone: Invalid timezone");
});
test("API errors retain HTTP status for stale review recovery while preserving Error messages", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok: false, status: 409, json: async () => ({message: "The review chain changed. Refresh before appending."})}));
  const error = await api("/projects/project/ifc-comparisons/comparison/reviews/", {method: "POST"}).catch(value => value);
  expect(error).toBeInstanceOf(Error); expect(error).toBeInstanceOf(ApiError); if (!(error instanceof ApiError)) throw error;
  expect(error.status).toBe(409); expect(error.message).toBe("The review chain changed. Refresh before appending.");
});
