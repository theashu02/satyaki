import { WEB_SEARCH_MAX_QUERIES } from "./config.js";
import { WebSearchError } from "./errors.js";

const CONVERSATIONAL_PREFIX_RE =
  /^(?:can you|could you|please|tell me|what is|what are|who is|where is|when did|how does|how do|explain|find|search for|look up)\s+/i;

const FILLER_WORDS = new Set([
  "the",
  "a",
  "an",
  "for",
  "of",
  "in",
  "on",
  "to",
  "about",
  "regarding",
  "me",
  "please",
]);

export function cleanSearchPromptText(rawPrompt: string): string {
  return rawPrompt
    .replace(/^\s*@Web Search\b\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function deriveKeywordQuery(rawClause: string): string {
  const trimmed = rawClause.replace(/[?!.,;:]+$/g, "").trim();
  if (!trimmed) return "";

  const strippedLead = trimmed.replace(CONVERSATIONAL_PREFIX_RE, "").trim();
  const tokens = strippedLead.split(/\s+/).filter(Boolean);
  if (tokens.length <= 6) {
    return strippedLead.slice(0, 180);
  }

  const contentTokens = tokens.filter(
    (token) => !FILLER_WORDS.has(token.toLowerCase()),
  );
  const chosen = (contentTokens.length >= 3 ? contentTokens : tokens).slice(
    0,
    6,
  );
  return chosen.join(" ").slice(0, 180);
}

/*
 * Deterministically converts a user prompt into concise Parallel search_queries
 * and an optional distinct objective without spending LLM tokens.
 */
export function prepareSearchQueries(
  rawPrompt: string,
  maxQueries: number = WEB_SEARCH_MAX_QUERIES,
): { queries: string[]; objective?: string } {
  const cleaned = cleanSearchPromptText(rawPrompt);
  if (!cleaned) {
    throw new WebSearchError(
      "Search prompt must not be empty.",
      "WEB_INVALID_ARGS",
    );
  }

  const boundedMax = Math.max(1, maxQueries);
  const clauses = cleaned
    .split(/[;\n]+/)
    .map((part) => deriveKeywordQuery(part))
    .filter(Boolean);

  const queries = [
    ...new Set(clauses.length > 0 ? clauses : [cleaned.slice(0, 180)]),
  ].slice(0, boundedMax);

  // Avoid duplicating a single identical query string as objective.
  const isDuplicateSingle =
    queries.length === 1 &&
    queries[0]!.toLowerCase() === cleaned.toLowerCase();
  const objective = isDuplicateSingle ? undefined : cleaned.slice(0, 500);

  return objective ? { queries, objective } : { queries };
}

export function parseSearchQueries(
  queries: readonly string[],
  maxQueries: number = WEB_SEARCH_MAX_QUERIES,
): string[] {
  const normalized = queries.map((q) => q.trim());
  if (normalized.length === 0 || normalized.some((q) => q.length === 0)) {
    throw new WebSearchError(
      "Search queries must contain at least one non-empty string.",
      "WEB_INVALID_ARGS",
    );
  }
  if (normalized.length > maxQueries) {
    throw new WebSearchError(
      "Search accepts at most " +
        maxQueries +
        " " +
        (maxQueries === 1 ? "query" : "queries") +
        ".",
      "WEB_INVALID_ARGS",
    );
  }
  return [...new Set(normalized)];
}
