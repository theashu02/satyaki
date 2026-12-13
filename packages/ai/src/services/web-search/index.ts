export {
  EXTERNAL_WEB_CONTENT_NOTICE,
  PARALLEL_API_MAX_RESULTS,
  PARALLEL_SEARCH_MODES,
  WEB_SEARCH_MAX_CHARS_PER_RESULT,
  WEB_SEARCH_MAX_CHARS_TOTAL,
  WEB_SEARCH_MAX_QUERIES,
  WEB_SEARCH_MAX_RESULTS,
  WEB_SEARCH_TIMEOUT_MS,
  resolveParallelSearchMode,
  resolveWebSearchMaxQueries,
  resolveWebSearchMaxResults,
} from "./config.js";
export { WebSearchError } from "./errors.js";
export type { WebSearchErrorCode } from "./errors.js";
export { executeWebSearch } from "./execute.js";
export { formatWebSearchPromptContext } from "./format-context.js";
export {
  ParallelWebSearchProvider,
  resolveConfiguredWebSearchProvider,
} from "./parallel-provider.js";
export {
  cleanSearchPromptText,
  parseSearchQueries,
  prepareSearchQueries,
} from "./query.js";
export type {
  ParallelSearchClient,
  ParallelSearchMode,
  WebSearchProvider,
  WebSearchProviderRequest,
  WebSearchProviderResult,
} from "./types.js";
