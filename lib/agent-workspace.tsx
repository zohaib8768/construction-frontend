"use client";

import { createContext, useContext } from "react";
import type { AgentConsoleProps } from "@/components/agent-console";
import type { ConversationChange } from "@/lib/agent-types";

export type AgentLaunch = Omit<AgentConsoleProps, "embedded" | "pageProject" | "onClose">;
export const AgentWorkspaceContext = createContext<{
  openAgent: (launch?: AgentLaunch, reset?: boolean) => void;
  historyChange: ConversationChange | null;
  notifyHistoryChange: (change: ConversationChange) => void;
} | null>(null);
export const useAgentWorkspace = () => useContext(AgentWorkspaceContext);
