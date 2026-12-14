import type { McpProviderId } from "@satyaki/types";
import type { GeminiToolId } from "./chat";

export interface GeminiConnectedApp {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface GeminiMentionOption {
  id: string;
  label: string;
  token: string;
  category: "Connector" | "Skill";
  description: string;
  toolId?: GeminiToolId;
  connectorId?: string;
  providerId?: McpProviderId;
}
