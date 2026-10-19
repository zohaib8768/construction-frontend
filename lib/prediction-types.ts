export type ResearchReport = {
  schema_version: "prediction-research/1.0.0"; engine_version: "baseline-log-ols/1.0.0";
  dataset_hash: string; dataset_kind: "historical" | "synthetic"; currency: string;
  hours_per_working_day: number; forecast_input: {planned_cost: string; planned_working_days: number; as_of: string} | null;
  status: "evaluated" | "unsupported"; reason: string | null;
  partition_counts: Record<string, number>; project_counts: Record<string, number>;
  metrics: Array<{target: "final_cost" | "final_working_days"; unit: string; test_mae: number; baseline_mae: number; test_mean_absolute_relative_error: number; beats_baseline: boolean; calibration_log_residual_min: number; calibration_log_residual_max: number}>;
  model_parameters: Record<string, unknown>;
  forecast: {final_cost: string; final_working_days: number; cost_calibration_envelope: string[]; days_calibration_envelope: number[]; research_only: true} | null;
  limitations: string[]; persisted: false; authoritative: false; content_hash: string;
};
