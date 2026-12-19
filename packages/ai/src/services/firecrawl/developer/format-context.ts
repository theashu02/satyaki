import { EXTERNAL_WEB_CONTENT_NOTICE } from "../../web-search/config.js";
import { truncatePreservingMarkdown } from "../shared.js";
import type { FirecrawlDeveloperSearchResult } from "./types.js";

const MAX_PROMPT_CONTEXT_CHARS = 24_000;
const ANSWER_INSTRUCTIONS =
  "Answer the user's engineering request using the developer docs, code snippets, and repository passages above. Provide accurate code/CLI examples and parameter configurations when relevant, cite sources inline with markdown links [Title](url), and never invent APIs, flags, or URLs not supported by the context.";

export function formatFirecrawlDeveloperPromptContext(
  result: FirecrawlDeveloperSearchResult,
): string {
  const parts: string[] = [
    EXTERNAL_WEB_CONTENT_NOTICE,
    `Retrieved developer documentation, repositories, and technical guides for query: "${result.query}"`,
  ];

  if (result.items.length === 0) {
    parts.push(
      "No matching developer documentation or repository passages were returned for this query.",
    );
  } else {
    for (let i = 0; i < result.items.length; i += 1) {
      const item = result.items[i]!;
      const headerLines: string[] = [
        `### [${i + 1}] ${item.title}`,
        `- Type: ${item.kind}`,
        `- URL: ${item.url}`,
      ];
      if (item.license) {
        headerLines.push(`- License: ${item.license}`);
      }
      for (let p = 0; p < item.passages.length; p += 1) {
        const passage = item.passages[p]!;
        headerLines.push(
          passage.citationUrl && passage.citationUrl !== item.url
            ? `${passage.text}\nPassage source: [${item.title}](${passage.citationUrl})`
            : passage.text,
        );
      }
      parts.push(headerLines.join("\n"));
    }
  }

  const contextBudget =
    MAX_PROMPT_CONTEXT_CHARS - ANSWER_INSTRUCTIONS.length - 2;
  const context = truncatePreservingMarkdown(
    parts.join("\n\n"),
    contextBudget,
  ).text;
  return `${context}\n\n${ANSWER_INSTRUCTIONS}`;
}
