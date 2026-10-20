"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { AgentConsole } from "@/components/agent-console";
import { AgentIcon } from "@/components/agent-icons";
import { api } from "@/lib/api";
import type { Project, ProjectList } from "@/lib/types";
import type { AgentCatalog, ConversationChange, ConversationSummary } from "@/lib/agent-types";
import { AgentWorkspaceContext, useAgentWorkspace, type AgentLaunch } from "@/lib/agent-workspace";

type Launch = AgentLaunch;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function AgentWidgetProvider({children, maxUploadBytes = 10485760}: {children: React.ReactNode; maxUploadBytes?: number}) {
  const pathname = usePathname();
  const pathProject = pathname.match(/^\/projects\/([^/]+)(?:\/|$)/)?.[1];
  const pageProject = pathProject && uuid.test(pathProject) ? pathProject : "";
  const [opened, setOpened] = useState(false);
  const [panelWidth, setPanelWidth] = useState(420);
  const [resizing, setResizing] = useState(false);
  const resizeStart = useRef<{x: number; width: number} | null>(null);
  function resize(width: number) {setPanelWidth(Math.max(340, Math.min(680, window.innerWidth - 620, width)));}
  useEffect(() => {if (opened) window.dispatchEvent(new Event("resize"));}, [opened, panelWidth]);
  const [data, setData] = useState<Launch | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [historyChange, setHistoryChange] = useState<ConversationChange | null>(null);
  const notifyHistoryChange = useCallback((change: ConversationChange) => setHistoryChange(change), []);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const dataRef = useRef<Launch | null>(null);
  const loadingRef = useRef(false);
  const pageProjectRef = useRef(pageProject);
  const launchKey = useRef("");
  const wasOpened = useRef(false);
  useEffect(() => {pageProjectRef.current = pageProject;}, [pageProject]);

  const openAgent = useCallback((launch?: Launch, reset = false) => {
    setOpened(true); setError("");
    if (launch) {
      const key = `${launch.initialProject || ""}:${launch.initialInteraction?.id || ""}:${launch.initialEvidence?.evidence_hash || ""}:${launch.historyOffset || 0}`;
      if (reset || !dataRef.current || (key !== launchKey.current && (launch.initialProject || launch.initialInteraction || launch.initialEvidence))) {
        dataRef.current = launch; launchKey.current = key; setData(launch); setEpoch(value => value + 1);
      }
      return;
    }
    if (dataRef.current || loadingRef.current) return;
    loadingRef.current = true; setLoading(true);
    const projectId = pageProjectRef.current;
    void (async () => {
      try {
        const [projects, conversations, catalog] = await Promise.all([
          api<ProjectList>("/projects/?limit=100"),
          api<{items: ConversationSummary[]}>("/agent/conversations/"),
          api<AgentCatalog>("/agent/tools/"),
        ]);
        if (projectId && !projects.items.some(item => item.id === projectId)) projects.items.push(await api<Project>(`/projects/${projectId}/`));
        // A deep-link launch may have arrived while the background reads ran.
        if (!dataRef.current) {
          const value = {projects: projects.items, conversations: conversations.items, catalog, initialProject: projectId, maxUploadBytes};
          dataRef.current = value; setData(value);
        }
      } catch (cause) {setError(cause instanceof Error ? cause.message : "Chat could not be opened. Try again.");}
      finally {loadingRef.current = false; setLoading(false);}
    })();
  }, [maxUploadBytes]);

  function close() {resizeStart.current = null; setResizing(false); setOpened(false);}
  useEffect(() => {
    if (opened && data) panel.current?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')?.focus();
    else if (!opened && wasOpened.current) launcher.current?.focus();
    wasOpened.current = opened;
  }, [opened, data]);
  return <AgentWorkspaceContext.Provider value={{openAgent, historyChange, notifyHistoryChange}}><div className={"agent-workspace" + (opened ? " agent-workspace-open" : "")} style={{"--agent-panel-width": panelWidth + "px"} as CSSProperties}>{children}
    <div className={"agent-widget-panel" + (resizing ? " agent-resizing" : "")} id="project-agent-panel" hidden={!opened} role="dialog" aria-label="Project agent chat" aria-modal="false" ref={panel} onKeyDown={event => {if (event.key === "Escape") {event.stopPropagation(); close();}}}>
      <button type="button" className="agent-resize-handle" aria-label="Resize agent panel" title="Drag to resize, or use arrow keys" onPointerDown={event => {event.preventDefault(); resizeStart.current = {x: event.clientX, width: panel.current?.getBoundingClientRect().width || panelWidth}; event.currentTarget.setPointerCapture?.(event.pointerId); setResizing(true);}} onPointerMove={event => {if (resizeStart.current) resize(resizeStart.current.width + resizeStart.current.x - event.clientX);}} onPointerUp={event => {resizeStart.current = null; setResizing(false); event.currentTarget.releasePointerCapture?.(event.pointerId);}} onPointerCancel={() => {resizeStart.current = null; setResizing(false);}} onKeyDown={event => {if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {event.preventDefault(); resize(event.key === "Home" ? 340 : event.key === "End" ? 680 : panelWidth + (event.key === "ArrowLeft" ? 32 : -32));}}}><span /></button>
      {error && <div className="agent-widget-error" role="alert"><p>{error}</p><button type="button" onClick={() => openAgent()}>Retry opening chat</button></div>}
      {loading && !data && <p className="agent-widget-loading" role="status">Opening your conversations…</p>}
      {!data && <button type="button" className="agent-loading-close agent-icon-button" aria-label="Minimize agent chat" onClick={close}><AgentIcon name="close" /></button>}
      {data && <AgentConsole key={epoch} {...data} onClose={close} embedded pageProject={pageProject || (pathname === "/agent" ? data.initialProject : "")} />}
    </div>
    <button ref={launcher} type="button" className="agent-widget-launcher" aria-label={opened ? "Minimize agent chat" : "Open project agent"} aria-controls="project-agent-panel" aria-expanded={opened} onClick={() => opened ? close() : openAgent()}><AgentIcon name={opened ? "close" : "spark"} /><span>{opened ? "Close agent" : "Ask agent"}</span></button>
  </div></AgentWorkspaceContext.Provider>;
}

export function AgentEntry({launch}: {launch: Launch}) {
  const openAgent = useAgentWorkspace()?.openAgent;
  useEffect(() => {openAgent?.(launch);}, [openAgent, launch]);
  return <section className="panel"><h2>Your assistant, alongside your work</h2><p>Open the agent to continue a conversation, explore your project or get help with the next step.</p><button type="button" onClick={() => openAgent?.(launch)}>Open project agent</button></section>;
}
