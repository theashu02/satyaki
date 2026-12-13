export const MAX_OUTPUT_TOKENS = 1024;
export const MAX_SUMMARY_OUTPUT_TOKENS = 1536;
export const MAX_MCP_TOOL_STEPS = 10;

export const WEB_SUMMARY_SYSTEM_PROMPT =
  "You are a fast real-time web and news summarizer. Synthesize the provided search excerpts into a clear, concise answer with bullet takeaways, publication dates when present, and inline clickable markdown links [Source Title](url). Only state facts supported by the excerpts; never invent URLs.";
