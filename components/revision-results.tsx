"use client";
import { useState } from "react";
import { IfcEditHandoff } from "@/components/ifc-placement-edit";
import { revisionCategories, type RevisionCategory, type RevisionComparison, type RevisionEntry } from "@/lib/revision-types";
import type { IfcModel } from "@/lib/ifc-types";

function SourceElements({ projectId, source, ids, label }: { projectId: string; source: IfcModel; ids: string[]; label: string }) {
  return <div><strong>{label}</strong>{ids.length ? <ul>{ids.map(id => {
    const element = source.snapshot.elements.find(item => item.id === id);
    return <li key={id}><a href={`/projects/${projectId}/ifc?model=${source.id}&element=${id}`}>{element ? `${element.element_type} · ${element.name} · #${element.express_id}` : "Stored source element"}</a><small>Element: {id}</small></li>;
  })}</ul> : <p>No element on this side</p>}</div>;
}

function SourceWarnings({ source, label }: { source: IfcModel; label: string }) {
  return <details className="concept-provenance"><summary>{label} import warnings and limitations</summary>
    {source.warnings.length > 0 ? source.warnings.map((warning, index) => <p key={`warning-${index}`}>{warning}</p>) : <p>No retained import warnings.</p>}
    {[...source.snapshot.assumptions, ...source.snapshot.exclusions].map((text, index) => <p key={`limit-${index}`}>{text}</p>)}
  </details>;
}

function SourceEditEvidence({source,label}: {source:IfcModel;label:string}) {
  const proof=source.snapshot.original_input?.edit_provenance;
  return proof == null ? null : <aside className="ifc-placement-edit" aria-label={`${label} retained native edit evidence`}><p className="notice">This source contains a native placement edit relative to its own parent. Attribute/quantity entry counts exclude placement; inspect the retained proof and original IFC sources before review. No structural analysis is provided.</p><IfcEditHandoff model={source}/><details><summary>{label} retained native edit proof</summary><pre>{JSON.stringify(proof,null,2)}</pre></details></aside>;
}

function QuantityContext({ source, pointer, side }: { source: IfcModel; pointer: string | null; side: "before" | "after" }) {
  const index = pointer?.match(new RegExp(`^/${side}/snapshot/quantities/(0|[1-9][0-9]*)(?:/|$)`))?.[1];
  const quantity = index === undefined ? undefined : source.snapshot.quantities[Number(index)];
  return quantity ? <small className="revision-quantity-context">{quantity.unit} · {quantity.kind}<br />Status: {quantity.status} · Method: {quantity.method}<br />Quantity: {quantity.id}</small> : null;
}

function Entry({ comparison, entry }: { comparison: RevisionComparison; entry: RevisionEntry }) {
  return <article className="revision-entry" data-testid={`revision-entry-${entry.key}`} data-category={entry.category} data-guid={entry.guid ?? ""}>
    <div className="section-title"><h3>{entry.guid ?? "Missing or invalid GUID"}</h3><span className="badge">{entry.category}</span></div><p>{entry.reason}</p>
    <div className="revision-sources"><SourceElements projectId={comparison.project_id} source={comparison.result.before} ids={entry.before_element_ids} label="Before elements" /><SourceElements projectId={comparison.project_id} source={comparison.result.after} ids={entry.after_element_ids} label="After elements" /></div>
    {entry.changes.length > 0 ? <details className="revision-field-changes"><summary>{entry.changes.length} exact saved field changes</summary><p>Property values retain their original typed literals. Property units are unsupported and are not assumed to be SI.</p><div className="boq-table"><table><caption>Saved record changes · absent and null are distinct</caption><thead><tr><th>Field / source pointers</th><th>Before</th><th>After</th></tr></thead><tbody>{entry.changes.map((change, index) => <tr key={`${change.path}-${index}`} data-testid={`revision-change-${entry.key}-${index}`}>
      <td><code>{change.path}</code><small>Before pointer: {change.before_pointer ?? "Not present"}<br />After pointer: {change.after_pointer ?? "Not present"}</small></td>
      <td>{change.before_present ? <pre>{JSON.stringify(change.before, null, 2)}</pre> : <strong>Not present</strong>}<QuantityContext source={comparison.result.before} pointer={change.before_pointer} side="before" /></td>
      <td>{change.after_present ? <pre>{JSON.stringify(change.after, null, 2)}</pre> : <strong>Not present</strong>}<QuantityContext source={comparison.result.after} pointer={change.after_pointer} side="after" /></td>
    </tr>)}</tbody></table></div></details> : <p>{entry.category === "unchanged" ? "No supported saved fields changed." : "No one-to-one field comparison is claimed for this entry."}</p>}
  </article>;
}

export function RevisionResults({ comparison }: { comparison: RevisionComparison }) {
  const [category, setCategory] = useState<RevisionCategory | "all">("all"); const result = comparison.result;
  return <section className="panel revision-results" id="ifc-comparison" aria-label="Saved IFC revision comparison">
    <div className="section-title"><h2>IFC comparison {comparison.ordinal} · {comparison.name}</h2><span className="badge">{comparison.review_status.replaceAll("_", " ")}</span></div>
    <p className="notice">Saved IFC record comparison · human review required. Unique GUID correspondence does not establish geometric equivalence, engineering correctness or complete model coverage. This comparison excludes placement/geometry differences and does not perform edits.</p>
    <div className="revision-sources"><div><h3>Before IFC version</h3><a href={`/projects/${comparison.project_id}/ifc?model=${result.before.id}`}>IFC {result.before.ordinal} · {result.before.name}</a><p>Source hash: {result.before.source_hash}<br />Snapshot hash: {result.before.snapshot.content_hash}</p><SourceWarnings source={result.before} label="Before" /><SourceEditEvidence source={result.before} label="Before" /></div><div><h3>After IFC version</h3><a href={`/projects/${comparison.project_id}/ifc?model=${result.after.id}`}>IFC {result.after.ordinal} · {result.after.name}</a><p>Source hash: {result.after.source_hash}<br />Snapshot hash: {result.after.snapshot.content_hash}</p><SourceWarnings source={result.after} label="After" /><SourceEditEvidence source={result.after} label="After" /></div></div>
    <dl className="details revision-counts">{revisionCategories.map(key => <div key={key}><dt>{key}</dt><dd data-testid={`revision-count-${key}`}>{result.counts[key]}</dd></div>)}<div><dt>Before / after elements</dt><dd>{result.counts.before_elements} / {result.counts.after_elements}</dd></div><div><dt>Matched pairs</dt><dd>{result.counts.matched_pairs}</dd></div></dl>
    {result.approval_blockers.length > 0 && <p className="error">Approval blocked: {result.approval_blockers.join(", ")}. Matching requires corrected source data and a new immutable comparison.</p>}
    <p data-testid="revision-recalculation">{result.recalculation_required ? "Explicit cost and schedule recalculation is required before claiming an impact." : "No automatic cost or schedule impact was calculated."} This comparison contains no revised estimate or schedule results.</p>
    {result.warnings.map((warning, index) => <p className="notice" key={index}>{warning}</p>)}
    <label>Revision entry category<select value={category} onChange={event => setCategory(event.target.value as RevisionCategory | "all")}><option value="all">All categories</option>{revisionCategories.map(key => <option key={key} value={key}>{key} ({result.counts[key]})</option>)}</select></label>
    <div className="revision-entries">{result.entries.filter(entry => category === "all" || entry.category === category).map(entry => <Entry key={entry.key} comparison={comparison} entry={entry} />)}</div>
    <details className="concept-provenance"><summary>Frozen comparison provenance and limitations</summary><p>Comparison: {comparison.id}<br />Hash: {comparison.content_hash}<br />Created: {comparison.created_at}<br />Created by: {comparison.actor_email} · {comparison.actor_role}<br />Engine: {result.engine_version}<br />Report version: {result.report_version}</p>{[...result.assumptions, ...result.exclusions].map((text, index) => <p key={index}>{text}</p>)}</details>
  </section>;
}
