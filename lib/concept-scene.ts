import { BoxGeometry, Mesh, MeshStandardMaterial } from "three";
import type { ConceptElement } from "@/lib/concept-types";

// Rendering consumes canonical SI geometry. Quantities stay on the server.
export function canonicalBox(element: ConceptElement) {
  const [width, height, depth] = element.geometry.size_m.map(Number);
  const mesh = new Mesh(
    new BoxGeometry(width, height, depth),
    new MeshStandardMaterial({ color: element.element_type === "slab" ? 0x52625b : 0x92b7a6, transparent: element.element_type !== "slab", opacity: element.element_type === "slab" ? 1 : 0.65 }),
  );
  mesh.position.set(...element.geometry.center_m.map(Number) as [number, number, number]);
  mesh.name = element.key;
  mesh.userData.elementId = element.id;
  return mesh;
}
