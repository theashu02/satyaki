import { webSearchTool } from "./web-search";

export const tools = {
  "web-search": webSearchTool,
} as const;

export type ToolName = keyof typeof tools;

export const TOOL_NAMES = Object.keys(tools) as ToolName[];
