import type {
  ImageAspectRatio,
  ImageGenerationStage,
  JudgeVerdict,
  McpProviderId,
  McpToolCallEvent,
  PdfJobState,
  PdfStageEventData,
  WebSearchMode,
  WebSearchSource,
  WebSearchStatus,
} from "@satyaki/types";

export type GeminiModelId = "neon" | "fast" | "thinking" | "pro";

export type GeminiComposerMode = "chat" | "task";

export type GeminiToolId =
  | "create-images"
  | "web-search"
  | "pdf"
  | "canvas"
  | "guided-learning"
  | "create-videos";

export type LibrarySectionMode =
  | "library"
  | "scheduled"
  | "students"
  | "notebooks";

export interface GeminiAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
  pdfJobId?: string;
  pdfArtifactId?: string;
  pdfStage?: PdfJobState;
  pdfError?: string;
}

export interface GeminiCanvasArtifact {
  id: string;
  title: string;
  language: string;
  kind: "code" | "document" | "html";
  content: string;
  updatedAt: number;
}

export interface GeminiGeneratedImage {
  id: string;
  originalPrompt: string;
  refinedPrompt: string | null;
  stage: ImageGenerationStage;
  imageUrl: string | null;
  key: string | null;
  error: string | null;
  aspectRatio?: ImageAspectRatio;
  parentImageId?: string;
  sourceAttachmentName?: string;
}

export interface ArenaModelSnapshot {
  text: string;
  status: "idle" | "streaming" | "done" | "error";
  ttftMs: number | null;
  totalMs: number | null;
  usage?: {
    inputTokens: number | null;
    outputTokens: number | null;
  };
  error?: string;
}

export interface ArenaTurnSnapshot {
  models: [string, string, string];
  judgeModel: string;
  blindMode: boolean;
  byModel: Record<string, ArenaModelSnapshot>;
  judge: {
    status: "idle" | "evaluating" | "done" | "error";
    verdict: JudgeVerdict | null;
    error?: string;
  };
}

export interface GeminiWebSearchState {
  status: WebSearchStatus;
  queries: string[];
  sources: WebSearchSource[];
  truncated: boolean;
  answer?: string;
  provider?: string;
  mode?: WebSearchMode;
  error?: string;
}

export interface GeminiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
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
  pdfJobs?: PdfStageEventData[];
  feedback?: "up" | "down" | null;
  isStreaming?: boolean;
  isArena?: boolean;
  singleModelId?: string;
  arenaSnapshot?: ArenaTurnSnapshot;
}

export interface GeminiConversation {
  id: string;
  title: string;
  updatedAt: number;
  pinned: boolean;
  isTemporary: boolean;
  isTask?: boolean;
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

export interface GeminiConnectedApp {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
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
