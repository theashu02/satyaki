"use client";

import { Children, isValidElement, type ReactNode } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { Button } from "@repo/ui/button";
import { useClipboardCopy } from "@/common/hooks/useClipboardCopy";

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

export function CodeBlockCard({
  language,
  code,
  onOpenInCanvas,
}: CodeBlockCardProps) {
  const { copied, copyText } = useClipboardCopy(1800);

  return (
    <div className="my-3.5 overflow-hidden rounded-2xl border border-gemini-border/80 bg-[#1e1f20] text-[#e3e3e3] shadow-xs">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#282a2c]/70 px-4 py-2 text-xs text-[#c4c7c5]">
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
              className="rounded-full text-[#c4c7c5] hover:bg-white/10 hover:text-white"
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
            className="rounded-full text-[#c4c7c5] hover:bg-white/10 hover:text-white"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-400" />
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

      <pre className="gemini-scrollbar overflow-x-auto bg-[#131314] p-4 font-mono text-[13px] leading-6 text-[#e3e3e3]">
        <code>{code}</code>
      </pre>
    </div>
  );
}
