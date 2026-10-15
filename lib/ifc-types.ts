export type IfcJob = {
  id: string; project_id: string; status: "queued" | "running" | "completed" | "failed";
  attempt: number; name: string; source: string; is_demo_data: boolean; filename: string; size: number;
  source_hash: string; scan_status: "not_scanned"; engine_version: string; model_version_id: string | null;
  error_code: string | null; error_message: string | null; warnings: string[];
  created_at: string; started_at: string | null; finished_at: string | null;
};
export type IfcQuantity = { id: string; element_id: string; element_key: string; kind: string; value: string | null; unit: "m" | "m2" | "m3" | "each"; status: "available" | "unavailable"; source_type: "ifc"; method: string; inputs: Record<string, string | number | null>; warnings: string[] };
export type IfcElement = { id: string; key: string; external_guid: string | null; express_id: number; element_type: string; name: string; storey: number | null; geometry: Record<string, unknown>; source_type: "ifc"; method: string; inputs: Record<string, unknown>; properties: Array<Record<string, unknown>> };
export type IfcModelSummary = { id: string; project_id: string; name: string; ordinal: number; parent_version_id: string | null; source_type: "ifc"; design_status: "model_assisted"; created_at: string; source: string; schema: "IFC4"; source_hash: string; is_demo_data: boolean; import_job_id: string; viewer_hash: string; warnings: string[]; coverage: Record<string, number> };
export type IfcModel = IfcModelSummary & { snapshot: { id: string; model_version_id: string; original_input: Record<string, unknown>; parameters: Record<string, unknown>; coordinate_system: "ifc_world_z_up"; canonical_unit_system: "SI"; engine_version: string; content_hash: string; assumptions: string[]; exclusions: string[]; elements: IfcElement[]; quantities: IfcQuantity[] } };
export type IfcMesh = { express_id: number; element_key: string; element_id: string; ifc_guid: string | null; ifc_class: string; name: string; positions: number[]; indices: number[]; color: [number, number, number, number] };
export type IfcViewerAsset = { schema: "ifc-mesh/1.0.0"; engine_version: string; source_hash: string; coordinate_system: "local_x_width_y_up_z_depth"; origin_m: [number, number, number]; world_to_view: string; meshes: IfcMesh[] };
export const ifcQuantityLabels: Record<string, string> = { net_volume: "Net volume", gross_volume: "Gross volume", net_area: "Net area", gross_area: "Gross area", geometry_volume: "Geometry-derived volume", length: "Length", count: "Observed element count" };
