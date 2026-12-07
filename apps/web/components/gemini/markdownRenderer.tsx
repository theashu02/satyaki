"use client";

import { Fragment, memo, useMemo, type ReactNode } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { useClipboardCopy } from "@/hooks/useClipboardCopy";
import { parseMarkdownBlocks } from "@/lib/gemini/markdownParser";

interface MarkdownRendererProps {
  content: string;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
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
          className="rounded-md border border-gemini-border/70 bg-gemini-surface px-1.5 py-0.5 font-mono text-[0.875em] text-gemini-text"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${key++}`} className="font-semibold text-gemini-text">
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
            className="text-gemini-accent underline decoration-gemini-accent/40 underline-offset-2 hover:decoration-gemini-accent"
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
  const { copied, copyText } = useClipboardCopy(1800);

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-gemini-border bg-gemini-surface">
      <div className="flex items-center justify-between border-b border-gemini-border/70 px-4 py-2 text-xs text-gemini-text-muted">
        <span className="font-medium lowercase tracking-wide">{language}</span>
        <div className="flex items-center gap-1">
          {onOpenInCanvas ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onOpenInCanvas(code, language)}
              className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <Code2 className="size-3.5" />
              <span>Canvas</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => void copyText(code)}
            aria-label="Copy code"
            className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-gemini-success" />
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
      <pre className="gemini-scrollbar overflow-x-auto p-4 font-mono text-[13px] leading-6 text-gemini-text">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  onOpenCodeInCanvas,
}: MarkdownRendererProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div className="space-y-3 text-[15.5px] leading-[1.68] text-gemini-text">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
            return (
              <Tag
                key={idx}
                className={cn(
                  "font-medium tracking-tight text-gemini-text",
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
              <p key={idx} className="whitespace-pre-wrap wrap-break-word">
                {renderInline(block.text)}
              </p>
            );
          case "blockquote":
            return (
              <blockquote
                key={idx}
                className="rounded-r-xl border-l-3 border-gemini-accent bg-gemini-surface/70 px-4 py-2.5 text-[14.5px] text-gemini-text-muted"
              >
                {block.lines.map((line, lineIdx) => (
                  <p key={lineIdx}>{renderInline(line)}</p>
                ))}
              </blockquote>
            );
          case "hr":
            return <hr key={idx} className="my-4 border-gemini-border" />;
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
                className="gemini-scrollbar my-3 overflow-x-auto rounded-2xl border border-gemini-border"
              >
                <table className="w-full min-w-110 border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-gemini-border bg-gemini-surface">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          className="px-4 py-2.5 font-medium text-gemini-text"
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
                        className="border-b border-gemini-border/70 last:border-b-0"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-4 py-2.5 text-gemini-text-muted"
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
});
