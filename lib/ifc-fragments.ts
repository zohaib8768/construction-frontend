import { EditRequestType, EditUtils, RenderedFaces, RepresentationClass, ShellType, Stroke, type EditRequest, type RawRepresentation } from "@thatopen/fragments";
import type { IfcViewerAsset } from "./ifc-types";

export const FRAGMENTS_WORKER_URL = "/vendor/fragments/worker-3.4.8.mjs";
const identity = { position: [0, 0, 0], xDirection: [1, 0, 0], yDirection: [0, 1, 0] };

/** Render-only adaptation of the saved native triangulation. No IFC parsing or takeoff. */
export function canonicalFragments(asset: IfcViewerAsset) {
  if (asset.schema !== "ifc-mesh/1.0.0" || asset.coordinate_system !== "local_x_width_y_up_z_depth" || asset.meshes.length > 200) throw new Error("Unsupported IFC viewer asset");
  const elementIds = new Set<string>(); const localIds = new Set<number>();
  const mapping = new Map<number, string>(); const requests: EditRequest[] = [];
  let vertices = 0; let triangles = 0; let auxiliaryId = 1;
  for (const mesh of asset.meshes) {
    if (!Number.isSafeInteger(mesh.express_id) || mesh.express_id < 1 || mesh.express_id >= 4294966000 || !mesh.element_id || localIds.has(mesh.express_id) || elementIds.has(mesh.element_id)) throw new Error("Invalid or duplicate IFC selection mapping");
    localIds.add(mesh.express_id); elementIds.add(mesh.element_id); auxiliaryId = Math.max(auxiliaryId, mesh.express_id + 1);
    vertices += mesh.positions.length / 3; triangles += mesh.indices.length / 3;
    if (!mesh.positions.length || mesh.positions.length % 3 || !mesh.indices.length || mesh.indices.length % 3 || mesh.positions.some(v => !Number.isFinite(v)) || mesh.indices.some(i => !Number.isInteger(i) || i < 0 || i >= mesh.positions.length / 3) || mesh.color.length !== 4 || mesh.color.some(v => !Number.isFinite(v) || v < 0 || v > 1)) throw new Error("Invalid IFC triangulation");
  }
  if (vertices > 250000 || triangles > 500000 || auxiliaryId + asset.meshes.length * 5 >= 4294967295) throw new Error("IFC viewer geometry exceeds the bounded renderer limits");
  for (const mesh of asset.meshes) {
    const points: number[][] = []; const profiles = new Map<number, number[]>();
    const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const point = mesh.positions.slice(i, i + 3); points.push(point);
      for (let axis = 0; axis < 3; axis++) { min[axis] = Math.min(min[axis], point[axis]); max[axis] = Math.max(max[axis], point[axis]); }
    }
    for (let i = 0; i < mesh.indices.length; i += 3) profiles.set(i / 3, mesh.indices.slice(i, i + 3));
    const big = points.length > 65000;
    const representation: RawRepresentation = { bbox: [...min, ...max], representationClass: RepresentationClass.SHELL, geometry: { points, type: big ? ShellType.BIG : ShellType.NONE, profiles: big ? new Map() : profiles, bigProfiles: big ? profiles : new Map(), holes: new Map(), bigHoles: new Map(), profilesFaceIds: Array.from(profiles.keys()) } };
    const representationId = auxiliaryId++; const materialId = auxiliaryId++; const globalId = auxiliaryId++; const localId = auxiliaryId++; const sampleId = auxiliaryId++;
    requests.push(
      { type: EditRequestType.CREATE_ITEM, localId: mesh.express_id, data: { category: mesh.ifc_class, ...(mesh.ifc_guid ? { guid: mesh.ifc_guid } : {}), data: { element_id: { value: mesh.element_id }, element_key: { value: mesh.element_key }, express_id: { value: mesh.express_id }, name: { value: mesh.name } } } },
      { type: EditRequestType.CREATE_REPRESENTATION, localId: representationId, data: representation },
      { type: EditRequestType.CREATE_MATERIAL, localId: materialId, data: { r: Math.round(mesh.color[0] * 255), g: Math.round(mesh.color[1] * 255), b: Math.round(mesh.color[2] * 255), a: Math.round(mesh.color[3] * 255), renderedFaces: RenderedFaces.TWO, stroke: Stroke.DEFAULT } },
      { type: EditRequestType.CREATE_GLOBAL_TRANSFORM, localId: globalId, data: { ...identity, itemId: mesh.express_id } },
      { type: EditRequestType.CREATE_LOCAL_TRANSFORM, localId, data: identity },
      { type: EditRequestType.CREATE_SAMPLE, localId: sampleId, data: { item: globalId, representation: representationId, material: materialId, localTransform: localId } },
    );
    mapping.set(mesh.express_id, mesh.element_id);
  }
  const seed = EditUtils.getModelFromBuffer(EditUtils.newModel({ raw: true }), true);
  return { buffer: EditUtils.edit(seed, requests, { raw: true }).model, mapping };
}
