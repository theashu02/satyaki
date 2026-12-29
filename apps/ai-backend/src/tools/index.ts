import { devSearchTool } from "./dev-search";
import { researchPaperTool } from "./research-paper";
import { webSearchTool } from "./web-search";

export const tools = {
  "web-search": webSearchTool,
  "dev-search": devSearchTool,
  "research-paper": researchPaperTool,
} as const;

export type ToolName = keyof typeof tools;

export const TOOL_NAMES = Object.keys(tools) as ToolName[];
