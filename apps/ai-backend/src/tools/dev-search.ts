import { createTool } from "@mastra/core/tools";
import type { DeveloperSearchType } from "firecrawl";
import { z } from "zod";
import { TOOL_DESCRIPTIONS } from "../config/descriptions";
import {
  baseSourceSchema,
  clampLimit,
  compactExcerpts,
  createSearchOutputSchema,
  dedupeByUrl,
  hashCacheKey,
  resolvePrefixedTag,
  runSearchToolSafely,
  withCache,
} from "../lib/utils";
import { withLogging } from "../logger";
import {
  extractPassageTexts,
  extractSpdxLicense,
  formatFirecrawlError,
  getFirecrawlClient,
} from "../providers/firecrawl";

export const DEV_RESULT_TYPES = ["doc", "readme", "issue", "pull_request"] as const;
export type DevResultKind = DeveloperSearchType | "web";

const DEFAULT_K = 8;
const MAX_K = 15;
const PASSAGES_PER_RESULT = 2;
const MAX_CHARS_PER_ITEM = 1_600;
const CACHE_TTL_SECONDS = 600;

const DEV_KIND_PREFIXES: Readonly<Record<string, DevResultKind>> = {
  doc: "doc",
  readme: "readme",
  issue: "issue",
  pull_request: "pull_request",
  pr: "pull_request",
};

const devSourceSchema = baseSourceSchema.extend({
  kind: z.enum(["doc", "readme", "issue", "pull_request", "web"]),
  license: z.string().optional(),
});

export type DevSearchSource = z.infer<typeof devSourceSchema>;

const REPO_SLUG_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const inputSchema = z.object({
  query: z.string().trim().min(1).max(400).describe(TOOL_DESCRIPTIONS.devSearch.queryParam),
  types: z
    .array(z.enum(DEV_RESULT_TYPES))
    .min(1)
    .max(4)
    .optional()
    .describe(TOOL_DESCRIPTIONS.devSearch.typesParam),
  repos: z
    .array(z.string().trim().regex(REPO_SLUG_RE, "Must be a GitHub owner/repo slug"))
    .max(10)
    .optional()
    .describe(TOOL_DESCRIPTIONS.devSearch.reposParam),
  language: z.string().trim().min(1).optional().describe(TOOL_DESCRIPTIONS.devSearch.languageParam),
  limit: z.number().int().min(1).max(MAX_K).optional().describe(TOOL_DESCRIPTIONS.devSearch.limitParam),
});

export type DevSearchInput = z.infer<typeof inputSchema>;

const outputSchema = createSearchOutputSchema(devSourceSchema);
export type DevSearchOutput = z.infer<typeof outputSchema>;

export const runDevSearch = withLogging(
  "tool.devSearch",
  async (input: DevSearchInput): Promise<DevSearchSource[]> => {
    const k = clampLimit(input.limit, DEFAULT_K, MAX_K);
    const cacheKey = hashCacheKey("dev", {
      q: input.query.toLowerCase(),
      k,
      types: input.types ?? [],
      repos: input.repos?.map((r) => r.toLowerCase()) ?? [],
      lang: input.language?.toLowerCase() ?? "",
    });

    return withCache(
      cacheKey,
      CACHE_TTL_SECONDS,
      async () => {
        const response = await getFirecrawlClient().developerSearch(input.query, {
          k,
          passages: PASSAGES_PER_RESULT,
          ...(input.types?.length ? { types: input.types } : {}),
          ...(input.repos?.length ? { repos: input.repos } : {}),
          ...(input.language ? { language: input.language } : {}),
        });

        const mapped: DevSearchSource[] = [];
        for (const item of response.results ?? []) {
          const url = item.url?.trim();
          if (!url) continue;

          const license = extractSpdxLicense(item.license);
          mapped.push({
            title: item.title?.trim() || url,
            url,
            snippet: compactExcerpts(extractPassageTexts(item.passages), MAX_CHARS_PER_ITEM),
            kind: resolvePrefixedTag(item.id, DEV_KIND_PREFIXES, "web"),
            ...(license ? { license } : {}),
          });
        }

        return dedupeByUrl(mapped).slice(0, k);
      },
      (items) => items.length > 0,
    );
  },
  (input) => ({
    query: input.query,
    ...(input.repos?.length ? { repos: input.repos } : {}),
    ...(input.types?.length ? { types: input.types } : {}),
  }),
);

export const devSearchTool = createTool({
  id: "dev-search",
  description: TOOL_DESCRIPTIONS.devSearch.description,
  inputSchema,
  outputSchema,
  execute: (input, context) =>
    runSearchToolSafely(
      () => runDevSearch(input),
      (err) => formatFirecrawlError(err, "Developer search failed"),
      context?.abortSignal,
    ),
});
