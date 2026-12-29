import { devSearchTool } from "./dev-search";
import { webSearchTool } from "./web-search";

export const tools = {
  "web-search": webSearchTool,
  "dev-search": devSearchTool,
} as const;

export type ToolName = keyof typeof tools;

export const TOOL_NAMES = Object.keys(tools) as ToolName[];
