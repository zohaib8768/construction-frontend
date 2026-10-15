import { serverApi } from "@/lib/server";
import type { Member } from "@/lib/types";
import { OrganizationMembers } from "@/components/members";
export default async function Members() { const members = await serverApi<Member[]>("/auth/members"); return <><div className="eyebrow">WORKSPACE SETTINGS</div><h1>Members & access</h1><p>Provision local accounts, then assign access within each project.</p><OrganizationMembers members={members} /></>; }
