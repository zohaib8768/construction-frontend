export type ConceptInput = {
  name: string;
  plot: { width: string; depth: string; unit: "m" | "ft" };
  building: {
    footprint_width: string; footprint_depth: string; storeys: number;
    floor_to_floor_height: string; slab_thickness: string | null;
    unit: "m" | "ft"; template: "rectangular";
  };
  parent_version_id: string | null;
};
export type ConceptFormDraft = {
  name?: string; plot?: Partial<ConceptInput["plot"]>;
  building?: Omit<Partial<ConceptInput["building"]>, "storeys"> & { storeys?: number | string };
};
export type ConceptElement = {
  id: string | null; key: string; name: string; storey: number | null;
  element_type: "plot" | "building" | "storey_massing" | "slab";
  geometry: { primitive: "box" | "plane"; size_m: [string, string, string]; center_m: [string, string, string]; render: boolean };
  source_type: "concept"; method: string; inputs: Record<string, string | number | null>;
};
export type ConceptQuantity = {
  id: string | null; element_id: string | null; element_key: string;
  kind: string; value: string | null; unit: "m2" | "m3";
  status: "available" | "unavailable"; source_type: "concept";
  method: string; inputs: Record<string, string | number | null>; warnings: string[];
};
export type DesignPreview = {
  engine_version: string; content_hash: string; design_status: "conceptual";
  coordinate_system: "local_x_width_y_up_z_depth"; canonical_unit_system: "SI";
  parameters: {
    plot_width_m: string; plot_depth_m: string; footprint_width_m: string;
    footprint_depth_m: string; storeys: number; floor_height_m: string;
    slab_thickness_m: string | null;
  };
  elements: ConceptElement[]; quantities: ConceptQuantity[];
  assumptions: string[]; exclusions: string[];
};
export type VersionSummary = {
  id: string; project_id: string; name: string; ordinal: number;
  parent_version_id: string | null; created_at: string;
  source_type: "concept"; design_status: "conceptual";
};
export type VersionList = { items: VersionSummary[]; total: number; offset: number; limit: number };
export type ConceptVersion = VersionSummary & {
  snapshot: DesignPreview & { id: string; model_version_id: string; original_input: ConceptInput };
};
