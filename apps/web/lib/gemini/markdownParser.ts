/**
 * Lightweight, pure markdown block parser separated from UI rendering.
 */

export type MarkdownBlock =
  | { type: "code"; language: string; code: string }
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "blockquote"; lines: string[] }
  | { type: "hr" }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "paragraph"; text: string };

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return (
    cells.length > 0 &&
    cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s+/g, "")))
  );
}

function collectWhile(
  lines: string[],
  startIndex: number,
  predicate: (line: string) => boolean,
  transform: (line: string) => string,
): { collected: string[]; nextIndex: number } {
  const collected: string[] = [];
  let index = startIndex;
  while (index < lines.length && predicate(lines[index] ?? "")) {
    collected.push(transform(lines[index] ?? ""));
    index += 1;
  }
  return { collected, nextIndex: index };
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const trimmed = (lines[index] ?? "").trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const { collected, nextIndex } = collectWhile(
        lines,
        index + 1,
        (line) => !line.trim().startsWith("```"),
        (line) => line,
      );
      index = nextIndex < lines.length ? nextIndex + 1 : nextIndex;
      blocks.push({ type: "code", language, code: collected.join("\n") });
      continue;
    }

    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(headingMatch[1]?.length ?? 1, 3) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, text: headingMatch[2] ?? "" });
      index += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const { collected, nextIndex } = collectWhile(
        lines,
        index,
        (line) => line.trim().startsWith(">"),
        (line) => line.trim().replace(/^>\s?/, ""),
      );
      blocks.push({ type: "blockquote", lines: collected });
      index = nextIndex;
      continue;
    }

    if (
      trimmed.includes("|") &&
      index + 1 < lines.length &&
      isTableSeparator(lines[index + 1] ?? "")
    ) {
      const headers = splitTableRow(trimmed);
      const { collected: rowLines, nextIndex } = collectWhile(
        lines,
        index + 2,
        (line) => {
          const t = line.trim();
          return Boolean(t) && t.includes("|");
        },
        (line) => line,
      );
      blocks.push({
        type: "table",
        headers,
        rows: rowLines.map(splitTableRow),
      });
      index = nextIndex;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const { collected, nextIndex } = collectWhile(
        lines,
        index,
        (line) => /^[-*]\s+/.test(line.trim()),
        (line) => line.trim().replace(/^[-*]\s+/, ""),
      );
      blocks.push({ type: "ul", items: collected });
      index = nextIndex;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const { collected, nextIndex } = collectWhile(
        lines,
        index,
        (line) => /^\d+\.\s+/.test(line.trim()),
        (line) => line.trim().replace(/^\d+\.\s+/, ""),
      );
      blocks.push({ type: "ol", items: collected });
      index = nextIndex;
      continue;
    }

    const { collected, nextIndex } = collectWhile(
      lines,
      index,
      (line) => {
        const cTrim = line.trim();
        return Boolean(
          cTrim &&
            !cTrim.startsWith("```") &&
            !/^#{1,3}\s+/.test(cTrim) &&
            !cTrim.startsWith(">") &&
            !/^[-*]\s+/.test(cTrim) &&
            !/^\d+\.\s+/.test(cTrim) &&
            !/^---+$/.test(cTrim),
        );
      },
      (line) => line.trim(),
    );
    blocks.push({ type: "paragraph", text: collected.join(" ") });
    index = nextIndex;
  }

  return blocks;
}
