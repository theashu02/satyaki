import { createTool } from "@mastra/core/tools";
import Parallel, { APIError } from "parallel-web";
import { z } from "zod";
import { env, requireEnvKey } from "../config/env";
import { withLogging } from "../logger";

export const WEB_SEARCH_MODES = ["turbo", "fast", "basic", "advanced"] as const;
export type WebSearchMode = (typeof WEB_SEARCH_MODES)[number];

export const WEB_SEARCH_MODE_KEY = "webSearchMode";

const MAX_RESULTS = 15;

let client: Parallel | null = null;

function getClient(): Parallel {
  client ??= new Parallel({
    apiKey: requireEnvKey("PARALLEL_API_KEY"),
    timeout: 30_000,
    maxRetries: 1,
  });
  return client;
}

const sourceSchema = z.object({
  title: z.string(),
  url: z.string(),
  snippet: z.string(),
  publishedAt: z.string().optional(),
});

export type WebSearchSource = z.infer<typeof sourceSchema>;

const outputSchema = z.object({
  results: z.array(sourceSchema),
  error: z.string().optional(),
});

export type WebSearchOutput = z.infer<typeof outputSchema>;

function safeError(error: unknown): string {
  if (error instanceof APIError) return `Parallel search failed (HTTP ${error.status ?? "unknown"})`;
  return "Web search request failed";
}

const search = withLogging(
  "tool.webSearch",
  async (
    input: { queries: string[]; objective?: string },
    mode: WebSearchMode,
    signal?: AbortSignal,
  ): Promise<WebSearchSource[]> => {
    const maxChars = env.WEB_SEARCH_MAX_CHARS_PER_RESULT;

    const response = await getClient().search(
      {
        search_queries: input.queries,
        objective: input.objective,
        mode,
        max_chars_total: env.WEB_SEARCH_MAX_CHARS_TOTAL,
        advanced_settings: {
          max_results: Math.min(env.WEB_SEARCH_MAX_RESULTS, MAX_RESULTS),
          excerpt_settings: { max_chars_per_result: maxChars },
        },
      },
      { signal },
    );

    const seen = new Set<string>();
    const sources: WebSearchSource[] = [];

    for (const item of response.results ?? []) {
      const url = item.url?.trim();
      if (!url || seen.has(url)) continue;
      seen.add(url);

      sources.push({
        title: item.title?.trim() || url,
        url,
        snippet: item.excerpts.join(" ... ").replace(/\s+/g, " ").trim().slice(0, maxChars),
        ...(item.publish_date ? { publishedAt: item.publish_date } : {}),
      });
    }

    return sources;
  },
  (input, mode) => ({ queries: input.queries, mode }),
);

export const webSearchTool = createTool({
  id: "web-search",
  description:
    "Search the live web for current events, latest releases, prices, or any fact that needs up-to-date verification. Returns excerpts with source URLs.",
  inputSchema: z.object({
    queries: z.array(z.string().trim().min(1)).min(1).max(3).describe("1-3 concise keyword queries."),
    objective: z.string().trim().min(1).optional().describe("What the user is trying to find out."),
  }),
  outputSchema,
  execute: async (input, context) => {
    const mode = context?.requestContext?.get(WEB_SEARCH_MODE_KEY) as WebSearchMode | undefined;
    try {
      return { results: await search(input, mode ?? "fast", context?.abortSignal) };
    } catch (error) {
      if (context?.abortSignal?.aborted) throw error;
      return { results: [], error: safeError(error) };
    }
  },
});
