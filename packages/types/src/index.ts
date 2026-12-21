export * from "./agents/document-agent.js";
export * from "./developer-search.js";
export * from "./image-templates.js";
export * from "./research-paper.js";

import type { AgentArtifactType } from "./agents/document-agent.js";
import { DeveloperSearchItem } from "./developer-search.js";

export interface SseEvent<TName extends string = string, TData = unknown> {
  event: TName;
  data: TData;
  id?: string;
}

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface WebSearchSource {
  url: string;
  title?: string;
  snippet?: string;
  publishedAt?: string;
}

export interface ResearchPaperIds {
  arxiv?: string[];
  doi?: string[];
  pmid?: string[];
  pmcid?: string[];
}

export interface ResearchPaperItem {
  paperId: string;
  primaryId: string;
  ids?: ResearchPaperIds;
  title: string;
  abstract?: string;
  fullTextLicensed?: boolean;
  authors: string[];
  createdDate?: string;
  updateDate?: string;
  score?: number;
  url: string;
}

export type WebSearchMode = "turbo" | "fast" | "basic" | "advanced";

export type WebSearchStatus =
  "idle" | "preparing" | "searching" | "done" | "empty" | "error" | "cancelled";

export interface WebSearchResultData {
  queries: string[];
  sources: WebSearchSource[];
  papers?: ResearchPaperItem[];
  developerResults?: DeveloperSearchItem[];
  truncated: boolean;
  partial?: boolean;
  answer?: string;
  provider?: string;
  mode?: WebSearchMode;
}

export type McpProviderId =
  | "database"
  | "notion"
  | "linear"
  | "slack"
  | "figma"
  | "github"
  | "firecrawl"
  | "himalayas"
  | "ashby"
  | "vercel"
  | "custom";

export type McpTransportKind = "http" | "stdio";

export type McpAuthMode = "oauth" | "token" | "headers" | "stdio";

export type McpConnectionStatus =
  "disconnected" | "connecting" | "requires_auth" | "connected" | "error";

export interface McpToolInfo {
  name: string;
  publicName: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpConnectorPresetOption {
  id: string;
  label: string;
  description: string;
  transport: McpTransportKind;
  authMode: McpAuthMode;
  url?: string;
  command?: string;
  args?: string[];
  envKeys?: Array<{
    key: string;
    label: string;
    placeholder: string;
    required?: boolean;
    secret?: boolean;
  }>;
  tokenPlaceholder?: string;
  tokenHelp?: string;
  requiresOAuthClientCredentials?: boolean;
  defaultOAuthScopes?: string[];
  oauthSetupHelp?: string;
}

export interface McpConnectorCatalogItem {
  providerId: McpProviderId;
  name: string;
  description: string;
  category:
    | "data"
    | "productivity"
    | "engineering"
    | "design"
    | "communication"
    | "custom";
  defaultTransport: McpTransportKind;
  defaultUrl?: string;
  supportedAuthModes: McpAuthMode[];
  presets: McpConnectorPresetOption[];
  docsUrl?: string;
}

export interface McpConnectionPublic {
  id: string;
  providerId: McpProviderId;
  presetId?: string;
  name: string;
  slug: string;
  transport: McpTransportKind;
  authMode: McpAuthMode;
  url?: string;
  command?: string;
  args?: string[];
  envKeys?: string[];
  headerKeys?: string[];
  oauthScopes?: string;
  hasCredentials: boolean;
  enabled: boolean;
  status: McpConnectionStatus;
  lastError?: string;
  tools: McpToolInfo[];
  toolCount: number;
  lastSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface McpToolCallEvent {
  callId: string;
  connectorId: string;
  connectorName: string;
  providerId: McpProviderId;
  toolName: string;
  publicToolName: string;
  status: "calling" | "done" | "error";
  args?: Record<string, unknown>;
  resultPreview?: string;
  error?: string;
  durationMs?: number;
}

export interface DocumentArtifactRefEvent {
  documentId: string;
  version: number;
  title: string;
  templateId?: string;
  type: AgentArtifactType;
  pdfStoragePath?: string | null;
  warnings?: string[];
}

export interface CompareRequest {
  prompt: string;
  userPrompt?: string;
  chatId?: string;
  requestId?: string;
  attachmentIds?: string[];
  model?: string;
  webSearch?: boolean;
  searchQuery?: string;
  searchMode?: WebSearchMode;
  researchPaper?: boolean;
  researchQuery?: string;
  developerSearch?: boolean;
  developerQuery?: string;
  enabledConnectors?: string[];
}

export type CompareEvent =
  | SseEvent<
      "search_status",
      {
        status: "preparing" | "searching" | "done" | "empty" | "error";
        queries: string[];
        provider?: string;
        mode?: WebSearchMode;
        error?: string;
      }
    >
  | SseEvent<"search_results", WebSearchResultData>
  | SseEvent<
      "mcp_tool_call",
      {
        modelId: string;
      } & McpToolCallEvent
    >
  | SseEvent<"model_delta", { modelId: string; delta: string }>
  | SseEvent<
      "model_done",
      {
        modelId: string;
        ttftMs: number;
        totalMs: number;
        usage: ModelUsage;
      }
    >
  | SseEvent<"model_error", { modelId: string; error: string }>
  | SseEvent<"done", Record<string, never>>;

export type ImageAspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

export interface GenerateImageRequest {
  prompt: string;
  steps?: number;
  aspectRatio?: ImageAspectRatio;
  seed?: number;
  sourceImageName?: string;
}

export interface GeneratedImageRecord {
  id: string;
  key: string;
  imageUrl: string;
  originalPrompt: string;
  refinedPrompt: string;
  aspectRatio: ImageAspectRatio;
  steps: number;
  seed?: number;
  contentType: string;
  createdAt: number;
}

export interface ImageListResponse {
  items: GeneratedImageRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ImageEditHistoryTurn {
  role: "user" | "model";
  prompt?: string;
  imageUrl?: string | null;
}

export interface ImageEditRequest {
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  sourceImage?: {
    base64: string;
    mimeType: string;
  };
  sourceImageUrl?: string;
  previousInteractionId?: string;
  history?: ImageEditHistoryTurn[];
}

export interface ImageEditResponse {
  id: string;
  imageUrl?: string;
  base64?: string;
  mimeType: string;
  interactionId?: string;
  model: string;
  refinedPrompt?: string;
}

export type ImageGenerationStage =
  "refining" | "generating" | "uploading" | "complete" | "error";

export type ImageStreamEvent =
  | { stage: "refining"; id: string }
  | { stage: "generating"; id: string; refinedPrompt: string }
  | { stage: "uploading"; id: string }
  | {
      stage: "complete";
      id: string;
      imageUrl: string;
      key: string;
      originalPrompt: string;
      refinedPrompt: string;
      aspectRatio?: ImageAspectRatio;
      steps?: number;
      seed?: number;
      contentType?: string;
      createdAt?: number;
    }
  | { stage: "error"; id: string; message: string };
