import type { Metadata } from "next";
import { account, serverApi } from "@/lib/server";
import { WorkflowGuide } from "@/components/workflow-guide";
import type { Project } from "@/lib/types";

export const metadata: Metadata = { title: "Getting started · Construction AI" };

export default async function GettingStarted({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project: id } = await searchParams; const user = await account();
  const project = id ? await serverApi<Project>(`/projects/${encodeURIComponent(id)}/`) : null;
  return <WorkflowGuide project={project} canCreateProject={user.role === "admin"} />;
}
