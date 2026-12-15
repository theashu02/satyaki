export interface TexPatchOperation {
  find: string;
  replace: string;
}

export type TexPatchErrorCode =
  | "EMPTY_FIND"
  | "NOT_FOUND"
  | "AMBIGUOUS_MATCH";

export class TexPatchError extends Error {
  readonly code: TexPatchErrorCode;
  readonly matchCount: number;
  readonly patchIndex?: number;

  constructor(
    code: TexPatchErrorCode,
    message: string,
    matchCount: number,
    patchIndex?: number,
  ) {
    super(message);
    this.name = "TexPatchError";
    this.code = code;
    this.matchCount = matchCount;
    this.patchIndex = patchIndex;
  }
}

function formatPreview(snippet: string): string {
  const singleLine = snippet.replace(/\s+/g, " ").trim();
  return singleLine.length > 90
    ? `${singleLine.slice(0, 87)}...`
    : singleLine;
}

function countLiteralOccurrences(haystack: string, needle: string): {
  count: number;
  firstIndex: number;
} {
  let count = 0;
  let firstIndex = -1;
  let fromIndex = 0;

  while (fromIndex <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, fromIndex);
    if (idx === -1) break;
    if (firstIndex === -1) {
      firstIndex = idx;
    }
    count += 1;
    fromIndex = idx + needle.length;
  }

  return { count, firstIndex };
}

/**
 * Applies an exact search-and-replace patch to LaTeX source.
 * Fails if `find` matches 0 times or more than once so patches remain unambiguous.
 */
export function patchTex(source: string, patch: TexPatchOperation): string {
  if (patch.find.length === 0) {
    throw new TexPatchError(
      "EMPTY_FIND",
      "Patch failed: 'find' snippet must be a non-empty string.",
      0,
    );
  }

  const { count, firstIndex } = countLiteralOccurrences(source, patch.find);

  if (count === 0) {
    const crlfNormalizedSource = source.replace(/\r\n/g, "\n");
    const crlfNormalizedFind = patch.find.replace(/\r\n/g, "\n");
    const eolHint =
      crlfNormalizedSource.includes(crlfNormalizedFind)
        ? " (line endings differ between CRLF and LF)"
        : "";
    throw new TexPatchError(
      "NOT_FOUND",
      `Patch failed: target snippet matched 0 times (expected exactly 1)${eolHint}. Snippet: "${formatPreview(patch.find)}"`,
      0,
    );
  }

  if (count > 1) {
    throw new TexPatchError(
      "AMBIGUOUS_MATCH",
      `Patch failed: target snippet matched ${count} times (expected exactly 1 unique match). Include more surrounding LaTeX lines in 'find'. Snippet: "${formatPreview(patch.find)}"`,
      count,
    );
  }

  // Slice concatenation avoids String.prototype.replace interpreting `$$` or `$&` in LaTeX math.
  return (
    source.slice(0, firstIndex) +
    patch.replace +
    source.slice(firstIndex + patch.find.length)
  );
}

/**
 * Applies a sequence of exact search-and-replace patches in order.
 */
export function applyTexPatches(
  source: string,
  patches: readonly TexPatchOperation[],
): string {
  let working = source;
  for (let i = 0; i < patches.length; i++) {
    const op = patches[i];
    if (!op) continue;
    try {
      working = patchTex(working, op);
    } catch (error) {
      if (error instanceof TexPatchError) {
        throw new TexPatchError(
          error.code,
          `Patch #${i + 1}: ${error.message}`,
          error.matchCount,
          i,
        );
      }
      throw error;
    }
  }
  return working;
}
