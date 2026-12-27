"use client";

import { Children, isValidElement, memo, type ReactNode } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { Button } from "@repo/ui/button";
import { useClipboardCopy } from "@/hooks";
import { MARKDOWN_CODE_BLOCK_STYLES as s } from "@/css/chat.styles";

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

export function parseCodeBlockChild(children: ReactNode): {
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

export const CodeBlockCard = memo(function CodeBlockCard({
  language,
  code,
  onOpenInCanvas,
}: CodeBlockCardProps) {
  const { copied, copyText } = useClipboardCopy(1800);

  return (
    <div className={s.root}>
      <div className={s.header}>
        <span className={s.lang}>{language}</span>
        <div className={s.actions}>
          {onOpenInCanvas ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onOpenInCanvas(code, language)}
              className={s.actionBtn}
            >
              <Code2 className={s.actionIcon} />
              <span>Canvas</span>
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => void copyText(code)}
            aria-label="Copy code"
            className={s.actionBtn}
          >
            {copied ? (
              <>
                <Check className={s.copiedIcon} />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className={s.actionIcon} />
                <span>Copy code</span>
              </>
            )}
          </Button>
        </div>
      </div>

      <pre className={s.pre}>
        <code>{code}</code>
      </pre>
    </div>
  );
});
