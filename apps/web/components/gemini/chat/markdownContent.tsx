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
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import { MARKDOWN_CONTENT_STYLES as s } from "@/css/chat.styles";
import { CodeBlockCard, parseCodeBlockChild } from "./markdownCodeBlock";

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [rehypeRaw, rehypeSanitize];
const STREAM_SPLIT_MIN_CHARS = 256;

const REF_DEF_RE = /^[ \t]*(?:>[ \t]*)*\[[^\]]+\]:/m;
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const LIST_OR_QUOTE_RE = /^ {0,3}(?:[-*+](?:\s|$)|\d+[.)](?:\s|$)|>|\|)/;

const PARTIAL_ORDERED_MARKER_RE = /^ ?\d+[.)]?$/;
const INDENTED_RE = /^(?: {2,}|\t)/;
const HEADING_RE = /^ {0,3}#{1,6}(?:\s|$)/;
const HTTP_URL_RE = /^https?:\/\//i;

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

  return <pre className={s.pre}>{children}</pre>;
}

const MARKDOWN_COMPONENTS: Components = {
  pre: MarkdownPre,
  h1: ({ children }) => <h2 className={s.h1}>{children}</h2>,
  h2: ({ children }) => <h2 className={s.h2}>{children}</h2>,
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
        className={s.link}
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
        <Badge variant="outline" className={s.imgBadge}>
          <ImageIcon className={s.imgIcon} />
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
        className={s.imgLink}
      >
        <Image
          src={safeSrc}
          alt={label}
          width={800}
          height={600}
          unoptimized
          className={s.img}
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
        className={s.checkbox}
      />
    ) : null,
  code: ({ children, className }) =>
    className?.includes("language-") ? (
      <code className={cn(s.codeBlock, className)}>{children}</code>
    ) : (
      <code className={s.codeInline}>{children}</code>
    ),
  table: ({ children }) => (
    <div className={s.tableWrap}>
      <table className={s.table}>{children}</table>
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
      rehypePlugins={REHYPE_PLUGINS}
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
    <div className={cn(s.prose, className)}>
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
