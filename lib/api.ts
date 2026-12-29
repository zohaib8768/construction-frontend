export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); this.name = "ApiError"; }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function requestHeaders(options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const csrf = document.cookie.split("; ").find((part) => part.startsWith("csrf="))?.slice(5);
  if (csrf) headers.set("X-CSRF-Token", decodeURIComponent(csrf));
  return headers;
}

export async function errorFrom(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  const error = record(payload) ? payload : {};
  const fields = Array.isArray(error.details) ? error.details
    .filter((detail): detail is {field: string; message: string} => record(detail) && typeof detail.field === "string" && typeof detail.message === "string" && Boolean(detail.message.trim()))
    .map(detail => `${detail.field}: ${detail.message}`).join("; ") : "";
  const message = typeof error.message === "string" && error.message.trim() ? error.message : "The request failed. Please try again.";
  return new ApiError(fields || message, response.status);
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { ...options, headers: requestHeaders(options), credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw await errorFrom(response);
  return response.status === 204 ? undefined as T : response.json();
}
