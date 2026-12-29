import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { TOOL_DESCRIPTIONS } from "../config/descriptions";
import { env } from "../config/env";
import {
  baseSourceSchema,
  clampLimit,
  compactExcerpts,
  createSearchOutputSchema,
  dedupeByUrl,
  hashCacheKey,
  runSearchToolSafely,
  withCache,
} from "../lib/utils";
import { withLogging } from "../logger";
import { formatParallelError, getParallelClient } from "../providers/parallel";

export const WEB_SEARCH_MODES = ["turbo", "fast", "basic", "advanced"] as const;
export type WebSearchMode = (typeof WEB_SEARCH_MODES)[number];

export const WEB_SEARCH_MODE_KEY = "webSearchMode";

const MAX_RESULTS = 15;
const CACHE_TTL_SECONDS = 600;

const sourceSchema = baseSourceSchema.extend({
  publishedAt: z.string().optional(),
});

export type WebSearchSource = z.infer<typeof sourceSchema>;

const outputSchema = createSearchOutputSchema(sourceSchema);
export type WebSearchOutput = z.infer<typeof outputSchema>;

export const runWebSearch = withLogging(
  "tool.webSearch",
  async (
    input: { queries: string[]; objective?: string },
    mode: WebSearchMode = "fast",
    signal?: AbortSignal,
  ): Promise<WebSearchSource[]> => {
    const cacheKey = hashCacheKey(`ws:${mode}`, {
      queries: input.queries.map((q) => q.toLowerCase().trim()),
      objective: input.objective?.toLowerCase().trim() ?? "",
    });

    return withCache(
      cacheKey,
      CACHE_TTL_SECONDS,
      async () => {
        const maxChars = env.WEB_SEARCH_MAX_CHARS_PER_RESULT;
        const response = await getParallelClient().search(
          {
            search_queries: input.queries,
            objective: input.objective,
            mode,
            max_chars_total: env.WEB_SEARCH_MAX_CHARS_TOTAL,
            advanced_settings: {
              max_results: clampLimit(env.WEB_SEARCH_MAX_RESULTS, 8, MAX_RESULTS),
              excerpt_settings: { max_chars_per_result: maxChars },
            },
          },
          { signal },
        );

        const mapped: WebSearchSource[] = [];
        for (const item of response.results ?? []) {
          const url = item.url?.trim();
          if (!url) continue;
          mapped.push({
            title: item.title?.trim() || url,
            url,
            snippet: compactExcerpts(item.excerpts, maxChars),
            ...(item.publish_date ? { publishedAt: item.publish_date } : {}),
          });
        }

        return dedupeByUrl(mapped);
      },
      (items) => items.length > 0,
    );
  },
  (input, mode = "fast") => ({ queries: input.queries, mode }),
);

export const webSearchTool = createTool({
  id: "web-search",
  description: TOOL_DESCRIPTIONS.webSearch.description,
  inputSchema: z.object({
    queries: z
      .array(z.string().trim().min(1))
      .min(1)
      .max(3)
      .describe(TOOL_DESCRIPTIONS.webSearch.queriesParam),
    objective: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe(TOOL_DESCRIPTIONS.webSearch.objectiveParam),
  }),
  outputSchema,
  execute: (input, context) => {
    const mode = context?.requestContext?.get(WEB_SEARCH_MODE_KEY) as WebSearchMode | undefined;
    return runSearchToolSafely(
      () => runWebSearch(input, mode ?? "fast", context?.abortSignal),
      (err) => formatParallelError(err, "Web search failed"),
      context?.abortSignal,
    );
  },
});
