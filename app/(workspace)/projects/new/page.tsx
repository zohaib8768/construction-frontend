import { notFound } from "next/navigation";
import { account } from "@/lib/server";
import { ProjectForm } from "@/components/project-form";
export default async function NewProject() {
  if ((await account()).role !== "admin") notFound();
  return <><div className="eyebrow">PROJECT SETUP</div><h1>Create project</h1><p>Set the context before adding a concept or building model.</p><ProjectForm /></>;
}
