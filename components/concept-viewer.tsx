"use client";
import { useEffect, useRef, useState } from "react";
import { Box3, Color, DirectionalLight, EdgesGeometry, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { canonicalBox } from "@/lib/concept-scene";
import type { DesignPreview } from "@/lib/concept-types";

export function ConceptViewer({ design }: { design: DesignPreview }) {
  const host = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: WebGLRenderer;
    try { renderer = new WebGLRenderer({ antialias: true }); }
    catch { queueMicrotask(() => setUnavailable(true)); return; }
    queueMicrotask(() => setUnavailable(false));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.setAttribute("aria-label", "Interactive rectangular concept massing");
    renderer.domElement.dataset.contentHash = design.content_hash;
    container.appendChild(renderer.domElement);
    const scene = new Scene();
    scene.background = new Color(0xeff3ee);
    scene.add(new HemisphereLight(0xffffff, 0x596d60, 2));
    const light = new DirectionalLight(0xffffff, 2);
    light.position.set(20, 40, 20); scene.add(light);
    for (const element of design.elements.filter(e => e.geometry.render)) {
      if (element.geometry.primitive === "plane") {
        const [w, , d] = element.geometry.size_m.map(Number);
        const plot = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ color: 0xd2dfcb }));
        plot.rotation.x = -Math.PI / 2;
        plot.position.set(...element.geometry.center_m.map(Number) as [number, number, number]);
        plot.position.y -= 0.005; // Display-only offset prevents coincident surface flicker.
        scene.add(plot);
      } else {
        const mesh = canonicalBox(element);
        const edges = new LineSegments(new EdgesGeometry(mesh.geometry), new LineBasicMaterial({ color: 0x44685a }));
        mesh.add(edges); scene.add(mesh);
      }
    }
    const bounds = new Box3().setFromObject(scene);
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const span = Math.max(size.x, size.y, size.z);
    const camera = new PerspectiveCamera(42, 1, Math.max(span / 10000, 0.001), span * 30);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.minDistance = span * 0.15; controls.maxDistance = span * 8;
    function fit() {
      camera.position.copy(center).add(new Vector3(span * 1.4, span, span * 1.4));
      controls.target.copy(center); controls.update();
    }
    function render() { renderer.render(scene, camera); }
    function resize() {
      const width = container!.clientWidth;
      const height = container!.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height); camera.aspect = width / height;
      camera.updateProjectionMatrix(); render();
    }
    controls.addEventListener("change", render);
    const reset = () => { fit(); render(); };
    container.addEventListener("reset-view", reset);
    const lost = (event: Event) => { event.preventDefault(); setUnavailable(true); };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    const observer = new ResizeObserver(resize);
    observer.observe(container); fit(); resize();
    // Expose canonical mesh IDs for inspection and browser consistency checks.
    renderer.domElement.dataset.elementKeys = scene.children.filter(c => c instanceof Mesh && c.name).map(c => c.name).join(",");
    return () => {
      observer.disconnect(); controls.dispose(); container.removeEventListener("reset-view", reset);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      scene.traverse(object => {
        if (object instanceof Mesh || object instanceof LineSegments) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => material.dispose());
        }
      });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [design]);
  return <div className="concept-viewer-wrap">
    <div className="concept-viewer" ref={host} data-testid="concept-viewer" />
    {unavailable && <p role="status" className="error">3D preview is unavailable in this browser. The canonical dimensions and quantities remain available below.</p>}
    <div className="viewer-tools"><small>Drag to orbit · scroll to zoom · right-drag to pan</small><button type="button" className="secondary" onClick={() => host.current?.dispatchEvent(new Event("reset-view"))}>Reset view</button></div>
  </div>;
}
