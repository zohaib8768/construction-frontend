export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); this.name = "ApiError"; }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const csrf = document.cookie.split("; ").find((part) => part.startsWith("csrf="))?.slice(5);
  if (csrf) headers.set("X-CSRF-Token", decodeURIComponent(csrf));
  const response = await fetch(`/api/v1${path}`, { ...options, headers, credentials: "same-origin", cache: "no-store" });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const fields = error.details?.map((detail: {field: string; message: string}) => `${detail.field}: ${detail.message}`).join("; ");
    throw new ApiError(fields || error.message || "The request failed. Please try again.", response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}
