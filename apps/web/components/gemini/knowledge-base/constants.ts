export type KnowledgeBaseMode = "organize" | "study";

export interface KnowledgeBaseModeConfig {
  readonly id: KnowledgeBaseMode;
  readonly title: string;
  readonly description: string;
  readonly heading: string;
  readonly placeholders: readonly string[];
}

export interface MockKnowledgeBase {
  readonly id: string;
  readonly name: string;
  readonly mode: KnowledgeBaseMode;
  readonly createdAt: string;
}

export const KNOWLEDGE_BASE_MODES: readonly KnowledgeBaseModeConfig[] = [
  {
    id: "organize",
    title: "Organize your ideas",
    description: "Group chats by topic and ground on your sources.",
    heading: "What are you working on?",
    placeholders: [
      "Project or idea",
      "Creative brainstorm",
      "Weekly meal prep",
      "Product research",
      "Architecture notes",
    ],
  },
  {
    id: "study",
    title: "Study and learn",
    description: "Get custom lessons and track your progress.",
    heading: "What are you studying?",
    placeholders: [
      "Linear algebra",
      "System design prep",
      "Organic chemistry",
      "History exam notes",
      "Spanish vocabulary",
    ],
  },
];

export const PLACEHOLDER_ROTATE_INTERVAL_MS = 3200;
export const PLACEHOLDER_FADE_MS = 150;
