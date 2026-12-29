import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { TOOL_DESCRIPTIONS } from "../config/descriptions";
import {
  baseSourceSchema,
  clampLimit,
  compactText,
  createSearchOutputSchema,
  hashCacheKey,
  runSearchToolSafely,
  takeTrimmedStrings,
  withCache,
} from "../lib/utils";
import { withLogging } from "../logger";
import {
  formatFirecrawlError,
  getFirecrawlClient,
  resolvePaperUrl,
} from "../providers/firecrawl";

const DEFAULT_K = 8;
const MAX_K = 15;
const MAX_ABSTRACT_CHARS = 1_400;
const MAX_AUTHORS = 8;
const CACHE_TTL_SECONDS = 600;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const paperSourceSchema = baseSourceSchema.extend({
  primaryId: z.string(),
  authors: z.array(z.string()),
  publishedAt: z.string().optional(),
});

export type ResearchPaperSource = z.infer<typeof paperSourceSchema>;

const inputSchema = z.object({
  query: z.string().trim().min(1).max(400).describe(TOOL_DESCRIPTIONS.researchPaper.queryParam),
  authors: z
    .array(z.string().trim().min(1))
    .max(5)
    .optional()
    .describe(TOOL_DESCRIPTIONS.researchPaper.authorsParam),
  categories: z
    .array(z.string().trim().min(1))
    .max(5)
    .optional()
    .describe(TOOL_DESCRIPTIONS.researchPaper.categoriesParam),
  from: z
    .string()
    .trim()
    .regex(ISO_DATE_RE, "Must be YYYY-MM-DD")
    .optional()
    .describe(TOOL_DESCRIPTIONS.researchPaper.fromParam),
  to: z
    .string()
    .trim()
    .regex(ISO_DATE_RE, "Must be YYYY-MM-DD")
    .optional()
    .describe(TOOL_DESCRIPTIONS.researchPaper.toParam),
  sort: z
    .enum(["relevance", "date_desc"])
    .optional()
    .describe(TOOL_DESCRIPTIONS.researchPaper.sortParam),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_K)
    .optional()
    .describe(TOOL_DESCRIPTIONS.researchPaper.limitParam),
});

export type ResearchPaperInput = z.infer<typeof inputSchema>;

const outputSchema = createSearchOutputSchema(paperSourceSchema);
export type ResearchPaperOutput = z.infer<typeof outputSchema>;

export const runResearchPaperSearch = withLogging(
  "tool.researchPaper",
  async (input: ResearchPaperInput): Promise<ResearchPaperSource[]> => {
    const k = clampLimit(input.limit, DEFAULT_K, MAX_K);
    const cacheKey = hashCacheKey("paper", {
      q: input.query.toLowerCase(),
      k,
      ...(input.authors?.length
        ? { authors: input.authors.map((a) => a.toLowerCase()).sort() }
        : {}),
      ...(input.categories?.length ? { categories: [...input.categories].sort() } : {}),
      ...(input.from ? { from: input.from } : {}),
      ...(input.to ? { to: input.to } : {}),
      sort: input.sort ?? "relevance",
    });

    return withCache(
      cacheKey,
      CACHE_TTL_SECONDS,
      async () => {
        const response = await getFirecrawlClient().research.searchPapers(input.query, {
          k,
          ...(input.authors?.length ? { authors: input.authors } : {}),
          ...(input.categories?.length ? { categories: input.categories } : {}),
          ...(input.from ? { from: input.from } : {}),
          ...(input.to ? { to: input.to } : {}),
          ...(input.sort ? { sort: input.sort } : {}),
        });

        const seenUrls = new Set<string>();
        const results: ResearchPaperSource[] = [];

        for (const item of response.results ?? []) {
          const title = item.title?.trim() || item.primaryId?.trim();
          if (!title) continue;

          const url = resolvePaperUrl(item);
          if (!url || seenUrls.has(url)) continue;
          seenUrls.add(url);

          const publishedAt = item.createdDate?.trim() || item.updateDate?.trim();
          results.push({
            title,
            url,
            snippet: compactText(item.abstract, MAX_ABSTRACT_CHARS),
            primaryId: item.primaryId || item.paperId,
            authors: takeTrimmedStrings(item.authors, MAX_AUTHORS),
            ...(publishedAt ? { publishedAt } : {}),
          });

          if (results.length >= k) break;
        }

        return results;
      },
      (items) => items.length > 0,
    );
  },
  (input) => ({
    query: input.query,
    ...(input.categories?.length ? { categories: input.categories } : {}),
    ...(input.sort ? { sort: input.sort } : {}),
  }),
);

export const researchPaperTool = createTool({
  id: "research-paper",
  description: TOOL_DESCRIPTIONS.researchPaper.description,
  inputSchema,
  outputSchema,
  execute: (input, context) =>
    runSearchToolSafely(
      () => runResearchPaperSearch(input),
      (err) => formatFirecrawlError(err, "Research paper search failed"),
      context?.abortSignal,
    ),
});
