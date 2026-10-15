import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Account } from "@/lib/types";

export async function serverApi<T>(path: string): Promise<T> {
  const jar = await cookies();
  let response: Response;
  try {
    response = await fetch(`${process.env.API_INTERNAL_URL || "http://api:8000"}/api/v1${path}`, {
      headers: { Cookie: jar.toString() }, cache: "no-store", signal: AbortSignal.timeout(10000),
    });
  } catch { throw new Error("The local API is unavailable. Check Docker Compose service health."); }
  if (response.status === 401) redirect("/login");
  if (response.status === 404 || response.status === 403) notFound();
  if (!response.ok) throw new Error("The local API could not complete this request.");
  return response.json();
}
export const account = () => serverApi<Account>("/auth/me");
