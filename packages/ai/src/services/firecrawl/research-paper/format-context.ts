import { EXTERNAL_WEB_CONTENT_NOTICE } from "../../web-search/config.js";
import type { FirecrawlResearchPaperSearchResult } from "./types.js";

export function formatFirecrawlResearchPromptContext(
  result: FirecrawlResearchPaperSearchResult,
): string {
  const parts: string[] = [
    EXTERNAL_WEB_CONTENT_NOTICE,
    `Retrieved research papers for query: "${result.query}"`,
  ];

  if (result.resultData.partial) {
    parts.push(
      "The provider returned a partial result set; do not imply that these are all matching papers.",
    );
  }

  if (result.papers.length === 0) {
    parts.push("No matching academic papers were returned for this query.");
  } else {
    result.papers.forEach((paper, idx) => {
      const metaLines: string[] = [
        `### [${idx + 1}] ${paper.title}`,
        `- Primary ID: ${paper.primaryId}`,
        `- URL: ${paper.url}`,
      ];
      if (paper.authors.length > 0) {
        const listed =
          paper.authors.length > 8
            ? `${paper.authors.slice(0, 8).join(", ")} et al.`
            : paper.authors.join(", ");
        metaLines.push(`- Authors: ${listed}`);
      }
      if (paper.createdDate || paper.updateDate) {
        const dateParts = [
          paper.createdDate ? `Published ${paper.createdDate}` : "",
          paper.updateDate && paper.updateDate !== paper.createdDate
            ? `Updated ${paper.updateDate}`
            : "",
        ].filter(Boolean);
        metaLines.push(`- Date: ${dateParts.join(" · ")}`);
      }
      if (typeof paper.score === "number") {
        metaLines.push(`- Relevance Score: ${paper.score.toFixed(3)}`);
      }
      if (paper.abstract) {
        metaLines.push(`- Abstract: ${paper.abstract}`);
      }
      parts.push(metaLines.join("\n"));
    });
  }

  parts.push(
    "Synthesize the research papers above to answer the user's request clearly. Cite specific papers inline using markdown links [Paper Title](url), highlight key methods/findings, and never invent papers, authors, metrics, or URLs not present above.",
  );

  return parts.join("\n\n");
}
