export type Account = { id: string; email: string; organization_id: string; organization_name: string; role: string };
export type Calendar = { working_weekdays: number[]; hours_per_day: number };
export type ProjectInput = { name: string; currency: string; region: string; timezone: string; unit_preferences: "SI" | "imperial"; status: "active" | "archived"; calendar: Calendar };
export type Project = ProjectInput & { id: string; organization_id: string; created_at: string; role: string };
export type ProjectList = { items: Project[]; total: number; offset: number; limit: number };
export type Member = { id: string; email: string; role: string };
export type Asset = { id: string; filename: string; size: number; sha256: string };
