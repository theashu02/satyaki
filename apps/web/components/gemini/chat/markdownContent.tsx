"use client";

import {
  createContext,
  memo,
  use,
  useMemo,
  type ReactElement,
  type ReactNode,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { Image as ImageIcon } from "lucide-react";
import ReactMarkdown, {
  defaultUrlTransform,
  type Components,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import { CodeBlockCard, parseCodeBlockChild } from "./markdownCodeBlock";

const REMARK_PLUGINS = [remarkGfm];
const STREAM_SPLIT_MIN_CHARS = 256;

const REF_DEF_RE = /^[ \t]*(?:>[ \t]*)*\[[^\]]+\]:/m;
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const LIST_OR_QUOTE_RE = /^ {0,3}(?:[-*+](?:\s|$)|\d+[.)](?:\s|$)|>|\|)/;

const PARTIAL_ORDERED_MARKER_RE = /^ ?\d+[.)]?$/;
const INDENTED_RE = /^(?: {2,}|\t)/;
const HEADING_RE = /^ {0,3}#{1,6}(?:\s|$)/;
const HTTP_URL_RE = /^https?:\/\//i;

const MARKDOWN_PROSE_CLASS = [
  "min-w-0 max-w-full text-[15px] leading-[1.68] text-gemini-text sm:text-[15.5px]",
  "[&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-gemini-text [&_h3]:first:mt-0",
  "[&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:text-gemini-text [&_h4]:first:mt-0",
  "[&_h5]:mt-3 [&_h5]:mb-1 [&_h5]:text-sm [&_h5]:font-medium [&_h5]:text-gemini-text [&_h5]:first:mt-0",
  "[&_h6]:mt-2.5 [&_h6]:mb-1 [&_h6]:text-xs [&_h6]:font-semibold [&_h6]:uppercase [&_h6]:tracking-wide [&_h6]:text-gemini-text-muted [&_h6]:first:mt-0",
  "[&_p]:leading-relaxed [&_p]:wrap-break-word [&_p]:text-gemini-text [&_p]:not-first:mt-3",
  "[&_strong]:font-semibold [&_strong]:text-gemini-text [&_em]:italic [&_del]:line-through [&_del]:text-gemini-text-subtle",
  "[&_blockquote]:my-3 [&_blockquote]:rounded-r-xl [&_blockquote]:border-l-3 [&_blockquote]:border-gemini-accent [&_blockquote]:bg-gemini-surface/75 [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:text-sm [&_blockquote]:leading-relaxed [&_blockquote]:text-gemini-text-muted dark:[&_blockquote]:bg-gemini-surface/60",
  "[&_hr]:my-4 [&_hr]:border-gemini-border",
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6 [&_ul]:text-gemini-text [&_ul_ul]:my-1.5 [&_ul_ol]:my-1.5 [&_ul.contains-task-list]:list-none [&_ul.contains-task-list]:pl-1",
  "[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6 [&_ol]:text-gemini-text [&_ol_ol]:my-1.5 [&_ol_ul]:my-1.5",
  "[&_li]:pl-1 [&_li]:leading-relaxed [&_li]:text-gemini-text [&_li]:marker:text-gemini-text-subtle [&_li.task-list-item]:list-none",
].join(" ");

const TABLE_CLASS = [
  "w-full min-w-110 border-collapse text-left text-sm",
  "[&_thead]:border-b [&_thead]:border-gemini-border [&_thead]:bg-gemini-surface dark:[&_thead]:bg-gemini-surface-elevated",
  "[&_tr]:border-b [&_tr]:border-gemini-border/70 [&_tr]:transition-colors [&_tr]:last:border-b-0 [&_tr]:hover:bg-gemini-surface-hover/50",
  "[&_th]:px-4 [&_th]:py-2.5 [&_th]:font-medium [&_th]:text-gemini-text",
  "[&_td]:px-4 [&_td]:py-2.5 [&_td]:text-gemini-text-muted",
].join(" ");

export function splitStreamingMarkdownBlocks(content: string): {
  stable: string[];
  tail: string;
} {
  if (content.length < STREAM_SPLIT_MIN_CHARS || REF_DEF_RE.test(content)) {
    return { stable: [], tail: content };
  }

  const stable: string[] = [];
  let blockStart = 0;
  let pos = 0;
  let fenceChar = "";
  let fenceLen = 0;
  let sawBlankLine = false;
  let prevNonBlankIsListOrQuote = false;

  while (pos < content.length) {
    const nl = content.indexOf("\n", pos);
    const lineEnd = nl === -1 ? content.length : nl;
    const nextPos = nl === -1 ? content.length : nl + 1;
    const line = content.slice(pos, lineEnd).replace(/\r$/, "");

    if (fenceChar) {
      const trimmed = line.replace(/^ {0,3}/, "");
      let count = 0;
      while (count < trimmed.length && trimmed[count] === fenceChar) count += 1;
      if (count >= fenceLen && trimmed.slice(count).trim() === "") {
        fenceChar = "";
        fenceLen = 0;
      }
    } else if (line.trim() === "") {
      sawBlankLine = true;
    } else {
      if (sawBlankLine && pos > blockStart) {
        const isHeading =
          HEADING_RE.test(line) && (nl !== -1 || /\s/.test(line.trimStart()));
        const canSplit =
          isHeading ||
          (!prevNonBlankIsListOrQuote &&
            !LIST_OR_QUOTE_RE.test(line) &&
            !(nl === -1 && PARTIAL_ORDERED_MARKER_RE.test(line)) &&
            !INDENTED_RE.test(line));
        if (canSplit) {
          stable.push(content.slice(blockStart, pos));
          blockStart = pos;
        }
      }
      sawBlankLine = false;

      const fenceMatch = FENCE_OPEN_RE.exec(line);
      if (fenceMatch) {
        const marker = fenceMatch[1] ?? "";
        const info = fenceMatch[2] ?? "";
        const ch = marker[0] ?? "";
        if (ch === "~" || !info.includes("`")) {
          fenceChar = ch;
          fenceLen = marker.length;
        }
      }
      prevNonBlankIsListOrQuote = LIST_OR_QUOTE_RE.test(line.trimStart());
    }

    pos = nextPos;
  }

  return { stable, tail: content.slice(blockStart) };
}

export interface MarkdownContentProps {
  content: string;
  className?: string;
  isStreaming?: boolean;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

const CanvasContext =
  createContext<MarkdownContentProps["onOpenCodeInCanvas"]>(undefined);

function MarkdownPre({ children }: { children?: ReactNode }) {
  const onOpenCodeInCanvas = use(CanvasContext);
  const parsed = parseCodeBlockChild(children);
  if (parsed) {
    return (
      <CodeBlockCard
        language={parsed.language}
        code={parsed.code}
        onOpenInCanvas={onOpenCodeInCanvas}
      />
    );
  }

  return (
    <pre className="gemini-scrollbar my-3 overflow-x-auto rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-4 font-mono text-xs leading-6 text-gemini-text dark:bg-gemini-bg">
      {children}
    </pre>
  );
}

const MARKDOWN_COMPONENTS: Components = {
  pre: MarkdownPre,
  h1: ({ children }) => (
    <h2 className="mt-5 mb-2 text-xl font-medium tracking-tight text-gemini-text first:mt-0 sm:text-2xl">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 className="mt-5 mb-2 text-lg font-medium tracking-tight text-gemini-text first:mt-0 sm:text-xl">
      {children}
    </h2>
  ),
  a: ({ children, href }) => {
    const resolvedHref = (href ? defaultUrlTransform(href) : "#") || "#";
    const isExternal = HTTP_URL_RE.test(resolvedHref);
    const isInternal =
      resolvedHref.startsWith("/") && !resolvedHref.startsWith("//");
    return (
      <Link
        href={resolvedHref}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
        prefetch={isInternal ? undefined : false}
        className="text-gemini-accent underline decoration-gemini-accent/40 underline-offset-2 transition-colors hover:decoration-gemini-accent"
      >
        {children}
      </Link>
    );
  },
  img: ({ alt, src }) => {
    const safeSrc = typeof src === "string" ? defaultUrlTransform(src) : "";
    const label = alt?.trim() || "Image attachment";
    if (!safeSrc) {
      return (
        <Badge
          variant="outline"
          className="h-5 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text-muted"
        >
          <ImageIcon className="size-3" />
          <span>{label}</span>
        </Badge>
      );
    }
    const isExternal = HTTP_URL_RE.test(safeSrc);
    return (
      <Link
        href={safeSrc}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
        prefetch={false}
        className="my-2 inline-block max-w-full overflow-hidden rounded-xl border border-gemini-border bg-gemini-surface transition-opacity hover:opacity-95"
      >
        <Image
          src={safeSrc}
          alt={label}
          width={800}
          height={600}
          unoptimized
          className="h-auto max-h-96 w-auto max-w-full object-contain"
        />
      </Link>
    );
  },
  input: ({ type, checked }) =>
    type === "checkbox" ? (
      <input
        type="checkbox"
        checked={Boolean(checked)}
        readOnly
        aria-label="Task list item"
        className="mr-2 inline-block size-3.5 rounded border-gemini-border align-middle accent-gemini-accent"
      />
    ) : null,
  code: ({ children, className }) =>
    className?.includes("language-") ? (
      <code className={cn("font-mono text-xs leading-6", className)}>
        {children}
      </code>
    ) : (
      <code className="rounded-md border border-gemini-border/70 bg-gemini-surface px-1.5 py-0.5 font-mono text-xs text-gemini-text dark:bg-gemini-surface-elevated">
        {children}
      </code>
    ),
  table: ({ children }) => (
    <div className="gemini-scrollbar my-3 max-w-full overflow-x-auto rounded-2xl border border-gemini-border bg-gemini-surface/40 dark:bg-gemini-surface/25">
      <table className={TABLE_CLASS}>{children}</table>
    </div>
  ),
};

const MarkdownBlock = memo(function MarkdownBlock({
  content,
}: {
  content: string;
}) {
  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      components={MARKDOWN_COMPONENTS}
    >
      {content}
    </ReactMarkdown>
  );
});

export const MarkdownContent = memo(function MarkdownContent({
  content,
  className,
  isStreaming = false,
  onOpenCodeInCanvas,
}: MarkdownContentProps): ReactElement {
  const blocks = useMemo(
    () => (isStreaming ? splitStreamingMarkdownBlocks(content) : null),
    [content, isStreaming],
  );

  return (
    <div className={cn(MARKDOWN_PROSE_CLASS, className)}>
      <CanvasContext value={onOpenCodeInCanvas}>
        {blocks && blocks.stable.length > 0 ? (
          <>
            {blocks.stable.map((block, index) => (
              <MarkdownBlock key={index} content={block} />
            ))}
            <MarkdownBlock content={blocks.tail} />
          </>
        ) : (
          <MarkdownBlock content={content} />
        )}
      </CanvasContext>
    </div>
  );
});
