import { RESEARCH_PAPER_TOKEN } from "@satyaki/types/research-paper";
import { DEVELOPER_SEARCH_TOKEN } from "@satyaki/types/developer-search";
import type {
  GeminiMentionOption,
  GeminiToolId,
  ZeroStateSuggestion,
} from "@/common/types";

export interface GeminiToolOption {
  id: GeminiToolId;
  label: string;
  description: string;
  placeholder: string;
}

export const GEMINI_TOOLS: readonly GeminiToolOption[] = [
  {
    id: "web-search",
    label: "Web Search",
    description: "Find real time news and info",
    placeholder: "What would you like to research?",
  },
  {
    id: "research-paper",
    label: "Research Paper",
    description: "Search Research papers",
    placeholder: "Search academic papers, topics, or authors...",
  },
  {
    id: "developer-search",
    label: "Developer Search",
    description: "Search developer documentation and code",
    placeholder: "Search documentation, libraries, or developer topics...",
  },
  {
    id: "create-images",
    label: "Create images",
    description: "Powered by FLUX.1 schnell",
    placeholder: "Describe your image",
  },
  {
    id: "canvas",
    label: "Canvas",
    description: "Create docs and code",
    placeholder: "What should we build or edit in Canvas?",
  },
  {
    id: "guided-learning",
    label: "Guided Learning",
    description: "Learn step by step",
    placeholder: "What topic would you like to learn?",
  },
  {
    id: "create-videos",
    label: "Create videos",
    description: "Powered by Veo",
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

export const CONNECTOR_MENTIONS: readonly GeminiMentionOption[] = [
  {
    id: "research-paper",
    label: "Research Paper",
    token: RESEARCH_PAPER_TOKEN,
    category: "Connector",
    description: "Research papers across arXiv, DOI and PubMed",
    toolId: "research-paper",
  },
  {
    id: "developer-search",
    label: "Developer Search",
    token: DEVELOPER_SEARCH_TOKEN,
    category: "Connector",
    description: "Search developer docs, READMEs, issues, and code passages",
    toolId: "developer-search",
  },
  {
    id: "google-drive",
    label: "Google Drive",
    token: "@Google Drive",
    category: "Connector",
    description: "Search docs, slides, and sheets in Drive",
  },
  {
    id: "gmail",
    label: "Gmail",
    token: "@Gmail",
    category: "Connector",
    description: "Find and summarize email threads",
  },
  {
    id: "youtube",
    label: "YouTube",
    token: "@YouTube",
    category: "Connector",
    description: "Find videos and extract key moments",
  },
  {
    id: "google-maps",
    label: "Google Maps",
    token: "@Google Maps",
    category: "Connector",
    description: "Places, routes, and neighborhood details",
  },
  {
    id: "canvas-skill",
    label: "Canvas",
    token: "@Canvas",
    category: "Skill",
    description: "Draft interactive code and documents side-by-side",
    toolId: "canvas",
  },
  {
    id: "web-search-skill",
    label: "Web Search",
    token: "@Web Search",
    category: "Skill",
    description: "Find real time news and info",
    toolId: "web-search",
  },
];
