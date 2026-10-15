"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { SiteObservation } from "@/lib/site-observation-types";
import type { IfcModel, IfcModelSummary } from "@/lib/ifc-types";

export function RegistrationSourcePicker({ projectId, observations, models, observationId = "", modelId = "" }: { projectId: string; observations: SiteObservation[]; models: IfcModelSummary[]; observationId?: string; modelId?: string }) {
  const router = useRouter(); const [photo, setPhoto] = useState(observationId); const [model, setModel] = useState(modelId);
  function submit(event: FormEvent) { event.preventDefault(); if (photo && model) router.push(`/projects/${projectId}/site-registrations?${new URLSearchParams({ observation: photo, model })}`); }
  return <form className="panel" aria-label="Select registration sources" onSubmit={submit}><h2>Select saved source evidence</h2><p>Choose an immutable photo observation and imported IFC version. Source selection does not calculate or save a registration.</p>
    <label>Registration photo observation<select required value={photo} onChange={event => setPhoto(event.target.value)}><option value="">Choose a saved photo observation</option>{observations.map(item => <option key={item.id} value={item.id}>Observation {item.ordinal} · {item.location}{item.is_demo_data ? " · Demo" : ""}</option>)}</select></label>
    <label>Registration IFC version<select required value={model} onChange={event => setModel(event.target.value)}><option value="">Choose a saved IFC version</option>{models.map(item => <option key={item.id} value={item.id}>IFC {item.ordinal} · {item.name}{item.is_demo_data ? " · Demo" : ""}</option>)}</select></label><button disabled={!photo || !model}>Select registration sources</button>
  </form>;
}

export function RegistrationElementPicker({ projectId, observationId, model, elementId = "" }: { projectId: string; observationId: string; model: IfcModel; elementId?: string }) {
  const router = useRouter(); const [element, setElement] = useState(elementId);
  return <form aria-label="Choose reference vertex element" onSubmit={event => { event.preventDefault(); if (element) router.push(`/projects/${projectId}/site-registrations?${new URLSearchParams({ observation: observationId, model: model.id, element })}`); }}>
    <label>Reference vertex element<select value={element} required onChange={event => setElement(event.target.value)}><option value="">Choose an imported element</option>{model.snapshot.elements.map(item => <option key={item.id} value={item.id}>{item.name} · {item.element_type} · {item.id}</option>)}</select></label><button disabled={!element} className="secondary">Load reference vertices</button>
  </form>;
}
