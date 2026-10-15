import type { ConceptVersion, DesignPreview } from "./concept-types";
import type { Estimate, RateLibrary } from "./estimating-types";
import type { Graph, Schedule } from "./scheduling-types";

export type BaselineInput = { name: string; model_version_id: string; estimate_id: string; schedule_run_id: string };
export type BaselineSummary = BaselineInput & { id: string; project_id: string; ordinal: number; created_at: string; content_hash: string; engine_version: string };
export type Baseline = BaselineSummary & { project_context: Record<string, unknown>; concept: ConceptVersion; estimate: Estimate; schedule: Schedule; library: RateLibrary; graph: Graph };
export type DimensionChange = { operation: "concept_dimension_update"; footprint_width?: string; footprint_depth?: string; storeys?: number; floor_to_floor_height?: string; slab_thickness?: string; unit: "m" | "ft"; reason: string };
export type RateChange = { operation: "rate_override"; rate_item_id: string; unit_rate: string; reason: string };
export type DurationChange = { operation: "activity_duration_override"; activity_id: string; duration_workdays: number; reason: string };
export type ScenarioChange = DimensionChange | RateChange | DurationChange;
export type ScenarioInput = { name: string; baseline_id: string; changes: ScenarioChange[] };
export type ScenarioMetric = { key: string; category: "quantity" | "cost" | "schedule"; label: string; unit: string; baseline: string | null; proposed: string | null; delta: string | null; percent_change: string | null; status: "available" | "unavailable"; percentage_status: "available" | "not_applicable" | "unavailable"; method: string; evidence: Record<string, unknown>; warnings: string[] };
export type ScenarioSummary = { id: string; project_id: string; ordinal: number; name: string; created_at: string; baseline_id: string; engine_version: string; content_hash: string };
export type Scenario = ScenarioSummary & {
  baseline: Baseline; changes: ScenarioChange[]; proposed_concept: DesignPreview;
  proposed_estimate: Omit<Estimate, "id" | "project_id" | "ordinal" | "name" | "created_at" | "lines"> & { lines: Array<Omit<Estimate["lines"][number], "id"> & { id?: string | null }> };
  proposed_schedule: Omit<Schedule, "id" | "project_id" | "ordinal" | "name" | "created_at">;
  metrics: ScenarioMetric[]; top_cost_contributors: ScenarioMetric[]; top_schedule_contributors: ScenarioMetric[];
  added_element_keys: string[]; removed_element_keys: string[]; warnings: string[]; assumptions: string[]; exclusions: string[];
  status: "compared" | "needs_review"; report_version: string;
};
