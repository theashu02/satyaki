const LATEX_ESCAPE_MAP: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  "%": "\\%",
  "$": "\\$",
  "&": "\\&",
  "#": "\\#",
  _: "\\_",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};

const LATEX_SPECIAL_CHAR_RE = /[\\{}%$&#_~^]/g;

/**
 * Deterministically escapes LaTeX special characters (`%`, `$`, `&`, `#`, `_`,
 * `{`, `}`, `~`, `^`, `\`) in a single pass so replacement braces are never
 * double-escaped.
 */
export function escapeLatex(value: string): string {
  return value
    .split("\0")
    .join("")
    .replace(LATEX_SPECIAL_CHAR_RE, (ch) => LATEX_ESCAPE_MAP[ch] ?? ch);
}

/**
 * Escapes single-line metadata strings (e.g. PDF title/author in `hypersetup`).
 */
export function escapeLatexMetadata(value: string): string {
  return escapeLatex(value.replace(/[\r\n]+/g, " ").trim());
}
