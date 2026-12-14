import type { GeminiGem } from "@/common/types";

export const DEFAULT_GEMS: readonly GeminiGem[] = [
  {
    id: "coding-partner",
    name: "Coding partner",
    description:
      "Helps level up your coding skills with clean patterns, debugging, and architecture.",
    instruction:
      "Focus on modular architecture, edge cases, type safety, and practical code examples.",
    accentColor: "var(--gemini-brand-blue)",
    icon: "code",
  },
  {
    id: "writing-editor",
    name: "Writing editor",
    description:
      "Refines clarity, tone, structure, and flow for essays, emails, and docs.",
    instruction:
      "Provide crisp editorial feedback, tighter phrasing, and clear structural suggestions.",
    accentColor: "var(--gemini-brand-green)",
    icon: "pen",
  },
  {
    id: "learning-coach",
    name: "Learning coach",
    description:
      "Breaks down complex topics into intuitive steps and checks understanding.",
    instruction:
      "Teach progressively with concrete analogies and thoughtful follow-up questions.",
    accentColor: "var(--gemini-brand-purple)",
    icon: "graduation",
  },
  {
    id: "brainstormer",
    name: "Brainstormer",
    description:
      "Explores creative angles, product concepts, naming, and rapid ideation.",
    instruction:
      "Offer diverse, structured options spanning practical and ambitious directions.",
    accentColor: "var(--gemini-brand-yellow)",
    icon: "sparkles",
  },
  {
    id: "career-guide",
    name: "Career guide",
    description:
      "Assists with interview prep, resume framing, and technical leadership growth.",
    instruction:
      "Give actionable, honest advice grounded in concrete examples and impact framing.",
    accentColor: "var(--gemini-brand-red)",
    icon: "compass",
  },
];
