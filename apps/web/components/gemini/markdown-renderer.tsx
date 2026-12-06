"use client";

import { Fragment, type ReactNode } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { useTransientFlag } from "@/hooks/useTransientState";

interface MarkdownRendererProps {
  content: string;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

type Block =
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

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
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
      const quoteLines: string[] = [];
      while (index < lines.length && (lines[index] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[index] ?? "").trim().replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    if (
      trimmed.includes("|") &&
      index + 1 < lines.length &&
      isTableSeparator(lines[index + 1] ?? "")
    ) {
      const headers = splitTableRow(trimmed);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length) {
        const rowLine = (lines[index] ?? "").trim();
        if (!rowLine || !rowLine.includes("|")) break;
        rows.push(splitTableRow(rowLine));
        index += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*]\s+/.test((lines[index] ?? "").trim())) {
        items.push((lines[index] ?? "").trim().replace(/^[-*]\s+/, ""));
        index += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\.\s+/.test((lines[index] ?? "").trim())) {
        items.push((lines[index] ?? "").trim().replace(/^\d+\.\s+/, ""));
        index += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paraLines: string[] = [];
    while (index < lines.length) {
      const candidate = lines[index] ?? "";
      const cTrim = candidate.trim();
      if (
        !cTrim ||
        cTrim.startsWith("```") ||
        /^#{1,3}\s+/.test(cTrim) ||
        cTrim.startsWith(">") ||
        /^[-*]\s+/.test(cTrim) ||
        /^\d+\.\s+/.test(cTrim) ||
        /^---+$/.test(cTrim)
      ) {
        break;
      }
      paraLines.push(cTrim);
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

function renderInline(text: string): ReactNode[] {
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of text.matchAll(tokenRegex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      parts.push(
        <Fragment key={`t-${key++}`}>{text.slice(lastIndex, start)}</Fragment>,
      );
    }

    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${key++}`}
          className="rounded-md bg-[var(--gemini-surface)] px-1.5 py-0.5 font-mono text-[0.875em] text-[var(--gemini-text)] border border-[var(--gemini-border)]/70"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${key++}`} className="font-semibold text-[var(--gemini-text)]">
          {renderInline(token.slice(2, -2))}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`i-${key++}`} className="italic">
          {renderInline(token.slice(1, -1))}
        </em>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const href = linkMatch[2] ?? "#";
        const safeHref = /^https?:\/\//i.test(href) ? href : "#";
        parts.push(
          <a
            key={`a-${key++}`}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--gemini-accent)] underline decoration-[var(--gemini-accent)]/40 underline-offset-2 hover:decoration-[var(--gemini-accent)]"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        parts.push(<Fragment key={`f-${key++}`}>{token}</Fragment>);
      }
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(<Fragment key={`e-${key++}`}>{text.slice(lastIndex)}</Fragment>);
  }

  return parts;
}

function CodeBlockCard({
  language,
  code,
  onOpenInCanvas,
}: {
  language: string;
  code: string;
  onOpenInCanvas?: (code: string, language: string) => void;
}) {
  const { active: copied, trigger: triggerCopied } = useTransientFlag(1800);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      triggerCopied();
    } catch {
      // Clipboard write unavailable
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--gemini-border)]/70 px-4 py-2 text-xs text-[var(--gemini-text-muted)]">
        <span className="font-medium lowercase tracking-wide">{language}</span>
        <div className="flex items-center gap-1">
          {onOpenInCanvas ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onOpenInCanvas(code, language)}
              className="rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              <Code2 className="size-3.5" />
              <span>Canvas</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => void handleCopy()}
            aria-label="Copy code"
            className="rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                <span>Copy code</span>
              </>
            )}
          </Button>
        </div>
      </div>
      <pre className="gemini-scrollbar overflow-x-auto p-4 font-mono text-[13px] leading-6 text-[var(--gemini-text)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({
  content,
  onOpenCodeInCanvas,
}: MarkdownRendererProps) {
  const blocks = parseBlocks(content);

  return (
    <div className="space-y-3 text-[15.5px] leading-[1.68] text-[var(--gemini-text)]">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
            return (
              <Tag
                key={idx}
                className={cn(
                  "font-medium tracking-tight text-[var(--gemini-text)]",
                  block.level === 1 && "mt-4 text-xl",
                  block.level === 2 && "mt-4 text-lg",
                  block.level === 3 && "mt-3 text-base font-semibold",
                )}
              >
                {renderInline(block.text)}
              </Tag>
            );
          }
          case "paragraph":
            return (
              <p key={idx} className="whitespace-pre-wrap break-words">
                {renderInline(block.text)}
              </p>
            );
          case "blockquote":
            return (
              <blockquote
                key={idx}
                className="rounded-r-xl border-l-3 border-[var(--gemini-accent)] bg-[var(--gemini-surface)]/70 px-4 py-2.5 text-[14.5px] text-[var(--gemini-text-muted)]"
              >
                {block.lines.map((line, lineIdx) => (
                  <p key={lineIdx}>{renderInline(line)}</p>
                ))}
              </blockquote>
            );
          case "hr":
            return <hr key={idx} className="my-4 border-[var(--gemini-border)]" />;
          case "ul":
            return (
              <ul key={idx} className="list-disc space-y-1.5 pl-6">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="pl-1">
                    {renderInline(item)}
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={idx} className="list-decimal space-y-1.5 pl-6">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="pl-1">
                    {renderInline(item)}
                  </li>
                ))}
              </ol>
            );
          case "table":
            return (
              <div
                key={idx}
                className="gemini-scrollbar my-3 overflow-x-auto rounded-2xl border border-[var(--gemini-border)]"
              >
                <table className="w-full min-w-[440px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--gemini-border)] bg-[var(--gemini-surface)]">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          className="px-4 py-2.5 font-medium text-[var(--gemini-text)]"
                        >
                          {renderInline(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="border-b border-[var(--gemini-border)]/70 last:border-b-0"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-4 py-2.5 text-[var(--gemini-text-muted)]"
                          >
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "code":
            return (
              <CodeBlockCard
                key={idx}
                language={block.language}
                code={block.code}
                onOpenInCanvas={onOpenCodeInCanvas}
              />
            );
        }
      })}
    </div>
  );
}
