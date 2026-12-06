export type GeminiModelId = "fast" | "thinking" | "pro";

export type GeminiToolId =
  | "create-images"
  | "deep-research"
  | "canvas"
  | "guided-learning"
  | "create-videos";

export type GeminiViewMode = "chat" | "my-stuff" | "gems";

export interface GeminiAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
}

export interface GeminiCanvasArtifact {
  id: string;
  title: string;
  language: string;
  kind: "code" | "document" | "html";
  content: string;
  updatedAt: number;
}

export interface GeminiGeneratedVisual {
  title: string;
  prompt: string;
  palette: [string, string, string];
  aspectRatio: "16:9" | "1:1" | "4:3";
}

export interface GeminiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  modelId?: GeminiModelId;
  toolId?: GeminiToolId | null;
  attachments?: GeminiAttachment[];
  thinkingSummary?: string;
  thinkingDurationSec?: number;
  canvasArtifact?: GeminiCanvasArtifact;
  generatedVisual?: GeminiGeneratedVisual;
  feedback?: "up" | "down" | null;
  isStreaming?: boolean;
}

export interface GeminiConversation {
  id: string;
  title: string;
  updatedAt: number;
  pinned: boolean;
  isTemporary: boolean;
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

export interface GeminiSuggestionChip {
  id: string;
  label: string;
  toolId?: GeminiToolId;
  icon: "image" | "pen" | "code" | "research" | "learn" | "video";
  accentClass: string;
  starters: string[];
}
