import type { WebSearchResultData } from "@satyaki/types";
import { EXTERNAL_WEB_CONTENT_NOTICE } from "./config.js";

function sourceLabel(url: string, title?: string): string {
  if (title && title.trim()) return title.trim();
  try {
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
}

/* Formats retrieved sources into a concise token-efficient grounding block for answer models. */
export function formatWebSearchPromptContext(
  data: WebSearchResultData,
): string {
  const parts: string[] = [EXTERNAL_WEB_CONTENT_NOTICE];
  if (data.answer && data.answer.trim()) {
    parts.push(data.answer.trim());
  }

  if (data.sources.length > 0) {
    const lines = data.sources.map((source, idx) => {
      const label = sourceLabel(source.url, source.title);
      const dateTag = source.publishedAt?.trim()
        ? " [" + source.publishedAt.trim() + "]"
        : "";
      const snippet = source.snippet?.trim() ? ": " + source.snippet.trim() : "";
      return (
        "[" +
        (idx + 1) +
        "] [" +
        label +
        "](" +
        source.url +
        ")" +
        dateTag +
        snippet
      );
    });
    parts.push(lines.join("\n"));
    parts.push(
      "Summarize the retrieved news and web findings clearly for the user (key takeaways, facts, and dates), citing relevant sources with markdown links [Title](url). Never invent unprovided URLs.",
    );
  } else if (!data.answer?.trim()) {
    parts.push(
      "No web results found. State clearly that no web results were found and do not invent citations or URLs.",
    );
  }

  return parts.join("\n\n");
}
