"use client";

import {
  Children,
  isValidElement,
  memo,
  useMemo,
  type ReactElement,
  type ReactNode,
} from "react";
import { Check, Code2, Copy, ExternalLink, Image as ImageIcon } from "lucide-react";
import ReactMarkdown, {
  defaultUrlTransform,
  type Components,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { useClipboardCopy } from "@/hooks/useClipboardCopy";

const REMARK_PLUGINS = [remarkGfm];

export interface MarkdownContentProps {
  content: string;
  className?: string;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

interface CodeBlockCardProps {
  language: string;
  code: string;
  onOpenInCanvas?: (code: string, language: string) => void;
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

function parseCodeBlockChild(children: ReactNode): {
  code: string;
  language: string;
} | null {
  const childArray = Children.toArray(children);
  if (childArray.length !== 1) return null;

  const first = childArray[0];
  if (!isValidElement<{ className?: string; children?: ReactNode }>(first)) {
    return null;
  }

  const className = first.props.className ?? "";
  const match = /language-([^\s]+)/.exec(className);
  const language = match?.[1] ?? "text";
  const rawCode = extractNodeText(first.props.children).replace(/\n$/, "");

  return { code: rawCode, language };
}

function CodeBlockCard({
  language,
  code,
  onOpenInCanvas,
}: CodeBlockCardProps) {
  const { copied, copyText } = useClipboardCopy(1800);

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-gemini-border bg-gemini-surface shadow-xs dark:bg-gemini-surface">
      <div className="flex items-center justify-between border-b border-gemini-border/70 bg-gemini-surface/90 px-4 py-2 text-xs text-gemini-text-muted dark:bg-gemini-surface-elevated/80">
        <span className="font-mono font-medium lowercase tracking-wide">
          {language}
        </span>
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

      <pre className="gemini-scrollbar overflow-x-auto bg-gemini-surface-elevated p-4 font-mono text-xs leading-6 text-gemini-text dark:bg-gemini-bg">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const STATIC_MARKDOWN_COMPONENTS: Components = {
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
  h3: ({ children }) => (
    <h3 className="mt-4 mb-1.5 text-base font-semibold tracking-tight text-gemini-text first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-3 mb-1 text-sm font-semibold text-gemini-text first:mt-0">
      {children}
    </h4>
  ),
  h5: ({ children }) => (
    <h5 className="mt-3 mb-1 text-sm font-medium text-gemini-text first:mt-0">
      {children}
    </h5>
  ),
  h6: ({ children }) => (
    <h6 className="mt-2.5 mb-1 text-xs font-semibold uppercase tracking-wide text-gemini-text-muted first:mt-0">
      {children}
    </h6>
  ),
  p: ({ children }) => (
    <p className="leading-relaxed wrap-break-word text-gemini-text not-first:mt-3">
      {children}
    </p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-gemini-text">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => (
    <del className="line-through text-gemini-text-subtle">{children}</del>
  ),
  a: ({ children, href }) => {
    const safeHref = href ? defaultUrlTransform(href) : "#";
    const isExternal = /^https?:\/\//i.test(safeHref);
    return (
      <a
        href={safeHref || "#"}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
        className="text-gemini-accent underline decoration-gemini-accent/40 underline-offset-2 transition-colors hover:decoration-gemini-accent"
      >
        {children}
      </a>
    );
  },
  img: ({ alt, src }) => {
    const safeSrc = typeof src === "string" ? defaultUrlTransform(src) : "";
    const label = alt?.trim() || "Image attachment";
    if (!safeSrc) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gemini-border bg-gemini-surface px-2.5 py-0.5 text-xs text-gemini-text-muted">
          <ImageIcon className="size-3" />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <a
        href={safeSrc}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-gemini-border bg-gemini-surface px-2.5 py-0.5 text-xs text-gemini-accent transition-colors hover:bg-gemini-surface-hover"
      >
        <ImageIcon className="size-3" />
        <span>{label}</span>
        <ExternalLink className="size-3" />
      </a>
    );
  },
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-r-xl border-l-3 border-gemini-accent bg-gemini-surface/75 px-4 py-2.5 text-sm leading-relaxed text-gemini-text-muted dark:bg-gemini-surface/60">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4 border-gemini-border" />,
  ul: ({ children, className }) => {
    const isTaskList = className?.includes("contains-task-list") ?? false;
    return (
      <ul
        className={cn(
          "my-3 space-y-1.5 text-gemini-text [&_ol]:my-1.5 [&_ul]:my-1.5",
          isTaskList ? "list-none pl-1" : "list-disc pl-6",
        )}
      >
        {children}
      </ul>
    );
  },
  ol: ({ children }) => (
    <ol className="my-3 list-decimal space-y-1.5 pl-6 text-gemini-text [&_ol]:my-1.5 [&_ul]:my-1.5">
      {children}
    </ol>
  ),
  li: ({ children, className }) => {
    const isTaskItem = className?.includes("task-list-item") ?? false;
    return (
      <li
        className={cn(
          "leading-relaxed text-gemini-text marker:text-gemini-text-subtle",
          isTaskItem ? "list-none" : "pl-1",
        )}
      >
        {children}
      </li>
    );
  },
  input: ({ type, checked }) => {
    if (type !== "checkbox") return null;
    return (
      <input
        type="checkbox"
        checked={Boolean(checked)}
        readOnly
        aria-label="Task list item"
        className="mr-2 inline-block size-3.5 rounded border-gemini-border align-middle accent-gemini-accent"
      />
    );
  },
  code: ({ children, className }) => {
    const isBlock = Boolean(className?.includes("language-"));
    if (isBlock) {
      return (
        <code className={cn("font-mono text-xs leading-6", className)}>
          {children}
        </code>
      );
    }
    return (
      <code className="rounded-md border border-gemini-border/70 bg-gemini-surface px-1.5 py-0.5 font-mono text-xs text-gemini-text dark:bg-gemini-surface-elevated">
        {children}
      </code>
    );
  },
  table: ({ children }) => (
    <div className="gemini-scrollbar my-3 max-w-full overflow-x-auto rounded-2xl border border-gemini-border bg-gemini-surface/40 dark:bg-gemini-surface/25">
      <table className="w-full min-w-110 border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-gemini-border bg-gemini-surface dark:bg-gemini-surface-elevated">
      {children}
    </thead>
  ),
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => (
    <tr className="border-b border-gemini-border/70 transition-colors last:border-b-0 hover:bg-gemini-surface-hover/50">
      {children}
    </tr>
  ),
  th: ({ children, style }) => (
    <th
      style={style}
      className="px-4 py-2.5 font-medium text-gemini-text"
    >
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td
      style={style}
      className="px-4 py-2.5 text-gemini-text-muted"
    >
      {children}
    </td>
  ),
};

export const MarkdownContent = memo(function MarkdownContent({
  content,
  className,
  onOpenCodeInCanvas,
}: MarkdownContentProps): ReactElement {
  const components = useMemo<Components>(
    () => ({
      ...STATIC_MARKDOWN_COMPONENTS,
      pre: ({ children }) => {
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
      },
    }),
    [onOpenCodeInCanvas],
  );

  return (
    <div className={cn("min-w-0 max-w-full text-sm leading-relaxed text-gemini-text", className)}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
});

export default MarkdownContent;
