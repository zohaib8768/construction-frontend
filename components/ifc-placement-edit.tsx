"use client";
import {useEffect, useRef, useState, type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {api} from "@/lib/api";
import {FormError} from "@/components/form-error";
import type {IfcModel, IfcJob} from "@/lib/ifc-types";
import type {IfcEditPreview} from "@/lib/ifc-edit-types";

export function IfcPlacementEdit({model}: {model: IfcModel}) {
  const router = useRouter(); const [result,setResult] = useState<IfcEditPreview | null>(null);
  const [error,setError] = useState(""); const [busy,setBusy] = useState(false);
  const pending = useRef({generation:0, controller:null as AbortController | null});
  const receipt = useRef<{context:string; key:string} | null>(null);
  useEffect(() => { const current = pending.current; setResult(null); setError(""); setBusy(false); receipt.current=null; return () => { current.generation++; current.controller?.abort(); }; },[model.id,model.source_hash,model.snapshot.content_hash]);
  function invalidate() { pending.current.generation++; pending.current.controller?.abort(); setResult(null); setError(""); setBusy(false); receipt.current=null; }
  async function preview(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); invalidate(); const generation=pending.current.generation;
    const controller=new AbortController(); pending.current.controller=controller; setBusy(true);
    try {
      const fields=new FormData(event.currentTarget); const translation=["x","y","z"].map(axis => { const raw=String(fields.get(`move-${axis}`)??"").trim(); if (!raw || !Number.isFinite(Number(raw)) || Math.abs(Number(raw))>10) throw new Error("Enter three finite metre values within ten metres per axis."); return Number(raw); });
      const report=await api<IfcEditPreview>(`/projects/${model.project_id}/ifc-models/${model.id}/edit-preview/`,{method:"POST",body:JSON.stringify({element_id:fields.get("move-element"),source_hash:model.source_hash,translation_m:translation}),signal:controller.signal});
      if (pending.current.generation===generation) setResult(report);
    } catch(err) { if(pending.current.generation===generation) setError((err as Error).message); }
    finally { if(pending.current.generation===generation) setBusy(false); }
  }
  async function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!result || result.status!=="validated") return;
    const fields=new FormData(event.currentTarget); if(fields.get("review-move")!=="on") {setError("Confirm review of this exact native preview.");return;}
    const generation=pending.current.generation; const controller=new AbortController(); pending.current.controller=controller; setBusy(true);setError("");
    const payload={element_id:result.element_id,source_hash:result.source_hash,translation_m:result.translation_m,expected_output_hash:result.output_hash,expected_proof_hash:result.proof_hash,confirm_human_review:true,reason:String(fields.get("move-reason")??"").trim()};
    try {
      const context=JSON.stringify(payload); if(receipt.current?.context!==context) receipt.current={context,key:crypto.randomUUID()};
      const job=await api<IfcJob>(`/projects/${model.project_id}/ifc-models/${model.id}/edits/`,{method:"POST",body:JSON.stringify({...payload,idempotency_key:receipt.current.key}),signal:controller.signal});
      if(pending.current.generation===generation) {router.push(`/projects/${model.project_id}/ifc?job=${job.id}`);router.refresh();}
    } catch(err) {if(pending.current.generation===generation) setError((err as Error).message);}
    finally {if(pending.current.generation===generation) setBusy(false);}
  }
  function download() { if(!result)return; const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)+"\n"],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=`ifc-edit-preview-${result.proof_hash?.slice(0,12)??"unsupported"}.json`;a.click();URL.revokeObjectURL(url); }
  const columns=model.snapshot.elements.filter(element=>element.element_type==="IfcColumn");
  return <section className="panel ifc-placement-edit" aria-label="Bounded IFC placement edit"><h2>Preview a column translation</h2>
    <p>Move one isolated IFC4 column in the model engineering frame (X/Y/Z, metres). The native sandbox checks the translated vertices, unchanged other geometry, authored quantities and closed volume. Connections, assemblies, openings, child placements, georeferencing, rotation and resizing are unsupported.</p>
    <p>Preview saves nothing. Creating a revision keeps the original, queues a separate import and requires professional comparison/review. Estimates, schedules and approvals do not change automatically. No structural analysis or engineering certification is provided.</p>
    {columns.length ? <form aria-label="Preview IFC translation" onSubmit={preview} onChange={invalidate}><fieldset disabled={busy}><label>Column to translate<select name="move-element" required defaultValue=""><option value="">Choose source column</option>{columns.map(element=><option key={element.id} value={element.id}>{element.name} · {element.key}</option>)}</select></label><div className="field-grid">{["x","y","z"].map(axis=><label key={axis}>World {axis.toUpperCase()} translation (m)<input name={`move-${axis}`} required type="number" min="-10" max="10" step="any" defaultValue="0" /></label>)}</div><button disabled={busy}>{busy?"Checking native edit…":"Preview native translation"}</button></fieldset></form> : <p className="notice">This source contains no IfcColumn occurrences. Other classes are unsupported.</p>}
    <FormError id="ifc-edit-error" message={error} />
    {result && <section aria-label="Native IFC edit preview"><h3>{result.status==="validated"?"Native translation validated · Needs professional review":"Unsupported IFC edit"}</h3><p>{result.reason}</p>{result.status==="validated"&&<p>Requested world translation: {result.translation_m.join(", ")} m. Closed volume: {String(result.validation.selected_volume_before_m3)} → {String(result.validation.selected_volume_after_m3)} m³. Other elements checked unchanged: {String(result.validation.other_elements_unchanged)}.</p>}
      <button type="button" className="secondary" onClick={download}>Download native edit preview</button><details><summary>Native edit proof and source hashes</summary><pre>{JSON.stringify(result,null,2)}</pre></details>
      {result.status==="validated"&&<form aria-label="Create reviewed IFC revision" onSubmit={create}><fieldset disabled={busy}><label>Revision review reason<input name="move-reason" required maxLength={1000} /></label><label className="scope-confirm"><input name="review-move" type="checkbox" required />I reviewed this exact translation and native checks. Professional signoff is still required.</label><button disabled={busy}>{busy?"Creating IFC revision…":"Create separate IFC revision"}</button></fieldset></form>}
    </section>}
  </section>;
}

export function IfcEditHandoff({model}: {model:IfcModel}) {
  function download() {
    const handoff={schema:"ifc-professional-handoff/1.0.0", model_version_id:model.id, parent_version_id:model.parent_version_id, source_hash:model.source_hash, snapshot_hash:model.snapshot.content_hash, review_status:"needs_review", structural_analysis:"unsupported", edit_provenance:model.snapshot.original_input.edit_provenance};
    const url=URL.createObjectURL(new Blob([JSON.stringify(handoff,null,2)+"\n"],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=`ifc-handoff-${model.id}.json`;a.click();URL.revokeObjectURL(url);
  }
  return <button type="button" className="secondary" onClick={download}>Download professional handoff JSON</button>;
}
