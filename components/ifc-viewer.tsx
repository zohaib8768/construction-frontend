"use client";
import { useEffect, useRef, useState } from "react";
import { Box3, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { FragmentsModels, RenderedFaces, type FragmentsModel } from "@thatopen/fragments";
import { canonicalFragments, FRAGMENTS_WORKER_URL } from "@/lib/ifc-fragments";
import type { IfcModel, IfcViewerAsset } from "@/lib/ifc-types";

export function IfcViewer({ model, selectedElementId, onSelect }: { model: IfcModel; selectedElementId: string | null; onSelect: (id: string | null) => void }) {
  const host = useRef<HTMLDivElement>(null); const fragments = useRef<FragmentsModel | null>(null); const select = useRef(onSelect);
  const [state, setState] = useState("Loading the saved viewer geometry…"); const [ready, setReady] = useState(false); const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { select.current = onSelect; }, [onSelect]);
  useEffect(() => {
    const container = host.current; if (!container) return;
    let renderer: WebGLRenderer;
    try { renderer = new WebGLRenderer({ antialias: true }); }
    catch { queueMicrotask(() => setState("3D viewer is unavailable in this browser. The saved elements, properties and quantities remain accessible below.")); return; }
    const scene = new Scene(); scene.background = new Color(0xeff3ee); scene.add(new HemisphereLight(0xffffff, 0x53695d, 2));
    const light = new DirectionalLight(0xffffff, 2); light.position.set(20, 40, 20); scene.add(light);
    const camera = new PerspectiveCamera(45, 1, 0.001, 10000); const controls = new OrbitControls(camera, renderer.domElement);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.domElement.setAttribute("aria-label", "Imported IFC model"); renderer.domElement.dataset.testid = "ifc-canvas"; renderer.domElement.dataset.renderer = "thatopen-fragments/3.4.8"; renderer.domElement.dataset.viewerHash = model.viewer_hash;
    container.appendChild(renderer.domElement);
    const core = new FragmentsModels(FRAGMENTS_WORKER_URL, { maxWorkers: 2 }); core.settings.autoCoordinate = false;
    const abort = new AbortController(); let disposed = false; let fitting = () => {}; let pointer = { x: 0, y: 0 };
    const render = () => { if (!disposed) renderer.render(scene, camera); };
    function resize() { if (!container!.clientWidth || !container!.clientHeight) return; renderer.setSize(container!.clientWidth, container!.clientHeight); camera.aspect = container!.clientWidth / container!.clientHeight; camera.updateProjectionMatrix(); render(); }
    const change = () => { render(); if (fragments.current) void core.update().catch(() => { if (!disposed) setState("Viewer update failed. Saved element evidence remains available."); }); };
    const observer = new ResizeObserver(resize); observer.observe(container); controls.addEventListener("change", change);
    const reset = () => { fitting(); change(); }; container.addEventListener("reset-view", reset);
    const down = (event: PointerEvent) => { pointer = { x: event.clientX, y: event.clientY }; };
    const up = async (event: PointerEvent) => {
      if (event.button !== 0 || Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 4 || !fragments.current) return;
      try {
        const result = await fragments.current.raycast({ camera, mouse: new Vector2(event.clientX, event.clientY), dom: renderer.domElement });
        if (disposed) return;
        const id = result ? model.snapshot.elements.find(e => e.express_id === result.localId)?.id ?? null : null;
        renderer.domElement.dataset.pickedExpressId = result ? String(result.localId) : ""; setPicked(id); select.current(id);
      } catch { if (!disposed) setState("Element selection failed. Use the accessible element list below."); }
    };
    const lost = (event: Event) => { event.preventDefault(); setState("3D viewer lost its graphics context. Saved element evidence remains available."); setReady(false); };
    renderer.domElement.addEventListener("pointerdown", down); renderer.domElement.addEventListener("pointerup", up); renderer.domElement.addEventListener("webglcontextlost", lost);
    async function load() {
      try {
        const response = await fetch(`/api/v1/projects/${model.project_id}/ifc-models/${model.id}/viewer-asset/`, { credentials: "same-origin", cache: "no-store", signal: abort.signal });
        if (!response.ok) throw new Error("The private viewer asset is unavailable. Refresh your project access or retry later.");
        const bytes = await response.arrayBuffer(); if (bytes.byteLength > 32 * 1024 * 1024) throw new Error("Viewer asset exceeds the bounded renderer limits.");
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
        if (hash !== model.viewer_hash) throw new Error("Viewer asset hash does not match the saved model.");
        const asset = JSON.parse(new TextDecoder().decode(bytes)) as IfcViewerAsset;
        if (asset.source_hash !== model.source_hash || asset.meshes.some(mesh => !model.snapshot.elements.some(e => e.id === mesh.element_id && e.express_id === mesh.express_id))) throw new Error("Viewer selection mappings do not match the saved elements.");
        if (!asset.meshes.length) { setState("No renderable geometry was imported. Inspect the saved element warnings and quantities below."); return; }
        const converted = canonicalFragments(asset); if (disposed) return;
        const box = new Box3(); for (const mesh of asset.meshes) for (let i = 0; i < mesh.positions.length; i += 3) box.expandByPoint(new Vector3(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]));
        const center = box.getCenter(new Vector3()); const size = box.getSize(new Vector3()); const span = Math.max(size.x, size.y, size.z, 0.1);
        camera.near = Math.max(span / 10000, 0.0001); camera.far = span * 50; camera.updateProjectionMatrix(); controls.minDistance = span * 0.03; controls.maxDistance = span * 10;
        fitting = () => { camera.position.copy(center).add(new Vector3(span * 1.3, span, span * 1.3)); controls.target.copy(center); controls.update(); };
        fitting(); resize();
        const loaded = await core.load(converted.buffer, { modelId: model.id, camera, raw: true }); if (disposed) { await core.dispose(); return; }
        fragments.current = loaded; scene.add(loaded.object); loaded.onViewUpdated.add(render); await core.update(true); if (disposed) return;
        renderer.domElement.dataset.fragmentLocalIds = [...converted.mapping.keys()].join(","); renderer.domElement.dataset.elementIds = [...converted.mapping.values()].join(","); renderer.domElement.dataset.ready = "true";
        render(); setState(""); setReady(true);
      } catch (err) { if (!disposed) { setReady(false); setState((err as Error).message || "3D viewer is unavailable. Saved element evidence remains available."); } }
    }
    void load();
    return () => { disposed = true; abort.abort(); core.abort(model.id); fragments.current = null; observer.disconnect(); controls.removeEventListener("change", change); controls.dispose(); container.removeEventListener("reset-view", reset); renderer.domElement.removeEventListener("pointerdown", down); renderer.domElement.removeEventListener("pointerup", up); renderer.domElement.removeEventListener("webglcontextlost", lost); void core.dispose().catch(() => {}); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); };
  }, [model]);
  useEffect(() => {
    const fragment = fragments.current; if (!fragment || !ready) return;
    let cancelled = false;
    async function highlight() {
      try { await fragment!.resetHighlight(); if (cancelled) return;
        const element = model.snapshot.elements.find(e => e.id === selectedElementId);
        if (element?.geometry.render) await fragment!.highlight([element.express_id], { color: new Color(0xffaa35), renderedFaces: RenderedFaces.TWO, opacity: 1, transparent: false });
        const canvas = host.current?.querySelector("canvas"); if (canvas) canvas.dataset.selectedElementId = element?.id ?? "";
      } catch { if (!cancelled) setState("Highlighting is unavailable. The selected element evidence remains accessible below."); }
    }
    void highlight(); return () => { cancelled = true; };
  }, [model, ready, selectedElementId]);
  return <div><div className="ifc-viewer" ref={host} data-testid="ifc-viewer" /><p role="status" data-testid="ifc-viewer-ready">{ready ? "Viewer ready" : "Viewer not ready"}</p>{state && <p role="status" className="error">{state}</p>}<p role="status" data-testid="ifc-picked-element">{picked ? `Viewer selected ${model.snapshot.elements.find(e => e.id === picked)?.name} · Element ${picked}` : "Click viewer geometry to select an imported element."}</p><div className="viewer-tools"><small>Drag to orbit · scroll to zoom · click an element to inspect</small><button className="secondary" type="button" onClick={() => host.current?.dispatchEvent(new Event("reset-view"))}>Reset IFC view</button></div></div>;
}
