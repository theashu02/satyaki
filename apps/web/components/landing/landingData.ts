export interface LandingFeatureItem {
  id: string;
  badge: string;
  title: string;
  description: string;
  icon: "arena" | "search" | "canvas" | "image" | "gems" | "speed";
}

export const LANDING_HIGHLIGHTS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: "Concurrent models", value: "3-way Arena + Blind Judge" },
  { label: "Live retrieval", value: "Parallel Web Search SSE" },
  { label: "Visual studio", value: "FLUX.1 schnell + Canvas" },
];

export const LANDING_FEATURES: readonly LandingFeatureItem[] = [
  {
    id: "arena",
    badge: "Compare",
    title: "3-Model Arena & Blind Judge",
    description:
      "Stream three models side by side in real time, toggle blind identities, and inspect automated accuracy and clarity scorecards.",
    icon: "arena",
  },
  {
    id: "web-search",
    badge: "Research",
    title: "Live Parallel Web Search",
    description:
      "Run turbo, fast, basic, or advanced retrieval with verifiable source cards and synthesized answers grounded in current links.",
    icon: "search",
  },
  {
    id: "canvas",
    badge: "Build",
    title: "Interactive Canvas Workspace",
    description:
      "Open generated HTML widgets, markdown specs, or code snippets directly in a split-pane editor with instant preview and export.",
    icon: "canvas",
  },
  {
    id: "images",
    badge: "Create",
    title: "Dedicated Image Studio",
    description:
      "Refine prompts, select aspect ratios and step presets, and iterate on generated visuals with conversational follow-up edits.",
    icon: "image",
  },
  {
    id: "gems",
    badge: "Customize",
    title: "Reusable Gems & Tasks",
    description:
      "Save custom system personas, pin key threads, or switch to temporary mode when you want zero-history sessions.",
    icon: "gems",
  },
  {
    id: "architecture",
    badge: "Responsive",
    title: "Non-Blocking Stream Engine",
    description:
      "Batched SSE delta flushing, idle-scheduled persistence, and deterministic resource cleanup keep every session snappy.",
    icon: "speed",
  },
];
