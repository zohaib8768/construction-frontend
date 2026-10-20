import { redirect } from "next/navigation";

// Keep bookmarked saved interactions and evidence in the canonical conversation UI.
export default async function AssistantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const query = await searchParams;
  const values = new URLSearchParams({ project: id });
  for (const key of ["interaction", "kind", "source", "hp"]) if (query[key]) values.set(key, query[key]!);
  redirect(`/agent?${values}`);
}
