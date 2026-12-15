import type { GeminiConnectedApp } from "@/common/types";

export const GOOGLE_APPS_SHORTCUTS = [
  { id: "search", label: "Search", color: "var(--gemini-brand-blue)" },
  { id: "gemini", label: "Gemini", color: "var(--gemini-brand-purple)" },
  { id: "drive", label: "Drive", color: "var(--gemini-brand-green)" },
  { id: "gmail", label: "Gmail", color: "var(--gemini-brand-red)" },
  { id: "docs", label: "Docs", color: "var(--gemini-brand-blue)" },
  { id: "calendar", label: "Calendar", color: "var(--gemini-brand-blue)" },
  { id: "maps", label: "Maps", color: "var(--gemini-brand-green)" },
  { id: "youtube", label: "YouTube", color: "var(--gemini-brand-red)" },
  { id: "photos", label: "Photos", color: "var(--gemini-brand-yellow)" },
] as const;

export const DEFAULT_CONNECTED_APPS: readonly GeminiConnectedApp[] = [
  {
    id: "workspace",
    name: "Google Workspace",
    description: "Summarize and draft across Docs, Gmail, and Drive.",
    enabled: true,
  },
  {
    id: "youtube",
    name: "YouTube",
    description: "Find videos, extract key moments, and answer questions.",
    enabled: true,
  },
  {
    id: "maps",
    name: "Google Maps",
    description: "Plan routes, discover places, and check travel times.",
    enabled: true,
  },
  {
    id: "flights",
    name: "Google Flights",
    description: "Explore routes, dates, and real-time flight options.",
    enabled: false,
  },
];
