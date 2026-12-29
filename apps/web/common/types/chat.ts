import type {
  DocumentArtifactRefEvent,
  DeveloperSearchItem,
  McpToolCallEvent,
  ResearchPaperItem,
  WebSearchMode,
  WebSearchSource,
  WebSearchStatus,
} from "@satyaki/types";
import type { GeminiConnectedApp } from "./connectors";
import type { GeminiAttachment, GeminiCanvasArtifact } from "./documents";
import type { GeminiGeneratedImage } from "./images";

export type GeminiModelId = "neon" | "fast" | "thinking" | "pro";

export type GeminiComposerMode = "chat" | "task";

export type KnowledgeBaseRetrievalMode = "hybrid" | "outline";

export type GeminiToolId =
  | "create-images"
  | "web-search"
  | "research-paper"
  | "developer-search"
  | "canvas"
  | "guided-learning"
  | "create-videos";

export type LibrarySectionMode =
  "library" | "scheduled" | "students" | "notebooks";

export interface GeminiWebSearchState {
  status: WebSearchStatus;
  queries: string[];
  sources: WebSearchSource[];
  papers?: ResearchPaperItem[];
  developerResults?: DeveloperSearchItem[];
  truncated: boolean;
  partial?: boolean;
  answer?: string;
  provider?: string;
  mode?: WebSearchMode;
  error?: string;
}

export type GeminiMessagePart =
  | { type: "text"; text: string }
  | {
      type: `tool-${string}`;
      toolCallId: string;
      state: string;
      input?: Record<string, unknown>;
      output?: unknown;
      errorText?: string;
    }
  | {
      type: `data-${string}`;
      id?: string;
      data: unknown;
    }
  | {
      type: string;
      [key: string]: unknown;
    };

export interface GeminiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  parts?: GeminiMessagePart[];
  createdAt: number;
  modelId?: GeminiModelId;
  composerMode?: GeminiComposerMode;
  toolId?: GeminiToolId | null;
  attachments?: GeminiAttachment[];
  thinkingSummary?: string;
  thinkingDurationSec?: number;
  canvasArtifact?: GeminiCanvasArtifact;
  generatedImage?: GeminiGeneratedImage;
  webSearch?: GeminiWebSearchState;
  mcpToolCalls?: McpToolCallEvent[];
  documentArtifacts?: DocumentArtifactRefEvent[];
  feedback?: "up" | "down" | null;
  isStreaming?: boolean;
  singleModelId?: string;
}

export interface GeminiConversation {
  id: string;
  title: string;
  updatedAt: number;
  pinned: boolean;
  isTemporary: boolean;
  isTask?: boolean;
  isKnowledgeBase?: boolean;
  gemId: string | null;
  messages: GeminiMessage[];
}

export interface GeminiGem {
  id: string;
  name: string;
  description: string;
  instruction: string;
  accentColor: string;
  icon: "code" | "pen" | "graduation" | "sparkles" | "compass";
  isCustom?: boolean;
}

export interface GeminiSettings {
  customInstructions: string;
  connectedApps: GeminiConnectedApp[];
}

export interface ZeroStateSuggestion {
  id: string;
  text: string;
  icon: "dynamic" | "person" | "journal";
  toolId?: GeminiToolId;
}

export type GeminiSettingsTab = "instructions" | "apps" | "shortcuts";
