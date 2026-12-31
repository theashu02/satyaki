export type SatyakiComposerMode = "chat" | "task";

export type SatyakiToolId =
  | "web-search"
  | "research-paper"
  | "developer-search"
  | "create-images"
  | "canvas"
  | "guided-learning"
  | "create-videos";

export interface SatyakiToolOption {
  id: SatyakiToolId;
  label: string;
  chipLabel?: string;
  placeholder: string;
}

export interface ZeroStateSuggestion {
  id: string;
  text: string;
  icon: "dynamic" | "person" | "journal";
  toolId?: SatyakiToolId;
}

export const COMPOSER_FILE_ACCEPT = {
  image: "image/*",
  chat: "application/pdf,image/*,.pdf,.csv,.json,text/csv,application/json",
} as const;

export const MAX_COMPOSER_FILES = 6;
export const MAX_COMPOSER_FILE_BYTES = 5 * 1024 * 1024;

const ALLOWED_CHAT_EXTENSIONS = /\.(pdf|csv|json)$/i;
const ALLOWED_CHAT_MIME_TYPES = new Set(["application/pdf", "text/csv", "application/json"]);

export function isAllowedComposerFile(file: File, isImageMode: boolean): boolean {
  if (file.type.startsWith("image/")) return true;
  if (isImageMode) return false;
  return ALLOWED_CHAT_MIME_TYPES.has(file.type) || ALLOWED_CHAT_EXTENSIONS.test(file.name);
}

export const SATYAKI_TOOLS: readonly SatyakiToolOption[] = [
  {
    id: "web-search",
    label: "Web Search",
    chipLabel: "Search",
    placeholder: "What would you like to research?",
  },
  {
    id: "research-paper",
    label: "Research Paper",
    placeholder: "Search academic papers, topics, or authors...",
  },
  {
    id: "developer-search",
    label: "Developer Search",
    placeholder: "Search documentation, libraries, or developer topics...",
  },
  {
    id: "create-images",
    label: "Create images",
    chipLabel: "Images",
    placeholder: "Describe your image",
  },
  {
    id: "canvas",
    label: "Canvas",
    placeholder: "What should we build or edit in Canvas?",
  },
  {
    id: "guided-learning",
    label: "Guided Learning",
    placeholder: "What topic would you like to learn?",
  },
  {
    id: "create-videos",
    label: "Create videos",
    placeholder: "Describe the scene or video concept...",
  },
];

export const ZERO_STATE_SUGGESTIONS: readonly ZeroStateSuggestion[] = [
  {
    id: "sug-mfe",
    text: "Testing my hybrid MFE monorepo",
    icon: "dynamic",
    toolId: "canvas",
  },
  {
    id: "sug-poster",
    text: "Design a poster based on my taste",
    icon: "person",
    toolId: "create-images",
  },
  {
    id: "sug-prep",
    text: "System design & interview prep plan",
    icon: "journal",
    toolId: "guided-learning",
  },
];

export function getSatyakiToolMeta(toolId: SatyakiToolId | null): SatyakiToolOption | null {
  if (!toolId) return null;
  return SATYAKI_TOOLS.find((tool) => tool.id === toolId) ?? null;
}

export function resolveComposerPlaceholder(params: {
  activeToolPlaceholder?: string;
  composerMode: SatyakiComposerMode;
  chatModelLabel: string;
}): string {
  if (params.activeToolPlaceholder) return params.activeToolPlaceholder;
  if (params.composerMode === "task") return "Describe a task or workflow...";
  return `Ask ${params.chatModelLabel}`;
}
