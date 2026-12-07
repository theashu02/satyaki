const MARKDOWN_LANGUAGES = new Set([
  "markdown",
  "md",
  "mdx",
  "document",
]);

export function isMarkdownLanguage(language?: string): boolean {
  if (!language) return false;
  return MARKDOWN_LANGUAGES.has(language.trim().toLowerCase());
}

/**
 * Normalizes raw LLM output into readable text for Canvas preview and Textarea editing.
 * - Unwraps JSON-encoded string literals when passed as serialized strings.
 * - Converts single-line literal `\n` / `\t` escape sequences into real whitespace.
 * - Strips a single outer Markdown triple-backtick fence for non-Markdown code/HTML snippets.
 */
export function parseCanvasInput(raw: string, language?: string): string {
  if (!raw) return "";

  let parsed = raw.replace(/\r\n/g, "\n");
  const trimmed = parsed.trim();

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      const decoded: unknown = JSON.parse(trimmed);
      if (typeof decoded === "string") {
        parsed = decoded.replace(/\r\n/g, "\n");
      }
    } catch {
      // Keep original text when quotes are literal prose rather than JSON string encoding
    }
  } else if (!parsed.includes("\n") && parsed.includes("\\n")) {
    parsed = parsed
      .replace(/\\r\\n/g, "\n")
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "\t");
  }

  if (!isMarkdownLanguage(language)) {
    const fenceMatch = /^```[a-zA-Z0-9_-]*[ \t]*\n([\s\S]*?)\n```[ \t]*$/.exec(
      parsed.trim(),
    );
    if (fenceMatch?.[1] !== undefined) {
      return fenceMatch[1];
    }
  }

  return parsed;
}

export function formatCodeAsMarkdownFence(
  code: string,
  language?: string,
): string {
  const safeLang = language?.trim().toLowerCase() || "text";
  const backtickRuns = code.match(/`+/g) ?? [];
  const maxRun = backtickRuns.reduce(
    (max, run) => Math.max(max, run.length),
    2,
  );
  const fence = "`".repeat(maxRun + 1);
  return `${fence}${safeLang}\n${code}\n${fence}`;
}
