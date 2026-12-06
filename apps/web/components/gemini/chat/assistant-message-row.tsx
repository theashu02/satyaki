"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  MoreVertical,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { useTransientFlag } from "@/hooks/useTransientState";
import type { ResponseRewriteStyle } from "@/lib/gemini/response-engine";
import type { GeminiCanvasArtifact, GeminiMessage } from "@/types/gemini";
import { GeminiSparkleIcon } from "../gemini-icons";
import { MarkdownRenderer } from "../markdown-renderer";
import { GeneratedVisualCard } from "./generated-visual-card";

interface AssistantMessageRowProps {
  message: GeminiMessage;
  activeCanvasId: string | null;
  onRegenerate: (id: string) => void;
  onRewriteResponse: (id: string, style: ResponseRewriteStyle) => void;
  onFeedback: (id: string, feedback: "up" | "down") => void;
  onOpenCanvas: (artifact: GeminiCanvasArtifact) => void;
  onOpenCodeInCanvas: (code: string, language: string) => void;
}

const REWRITE_OPTIONS: Array<{ style: ResponseRewriteStyle; label: string }> = [
  { style: "shorter", label: "Shorter" },
  { style: "longer", label: "Longer" },
  { style: "simpler", label: "Simpler" },
  { style: "professional", label: "More professional" },
];

export function AssistantMessageRow({
  message,
  activeCanvasId,
  onRegenerate,
  onRewriteResponse,
  onFeedback,
  onOpenCanvas,
  onOpenCodeInCanvas,
}: AssistantMessageRowProps) {
  const [thinkingExpanded, setThinkingExpanded] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const { active: copied, trigger: triggerCopied } = useTransientFlag(1800);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stopSpeech = useCallback(() => {
    const utterance = utteranceRef.current;
    if (utterance) {
      utterance.onend = null;
      utterance.onerror = null;
      utteranceRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => stopSpeech, [stopSpeech]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      triggerCopied();
    } catch {
      // Clipboard unavailable
    }
  };

  const handleToggleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(
      message.content.replace(/[#`*]/g, ""),
    );
    utterance.onend = () => {
      utteranceRef.current = null;
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      utteranceRef.current = null;
      setIsSpeaking(false);
    };
    utteranceRef.current = utterance;
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <article className="animate-gemini-enter flex items-start gap-3.5 sm:gap-4">
      <div className="mt-1 shrink-0">
        <GeminiSparkleIcon
          className="size-6 sm:size-[26px]"
          isStreaming={Boolean(message.isStreaming)}
        />
      </div>

      <div className="min-w-0 flex-1">
        {message.thinkingSummary ? (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setThinkingExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full py-1 text-xs font-medium text-[var(--gemini-text-muted)] transition-colors hover:text-[var(--gemini-text)]"
            >
              <span>
                {thinkingExpanded ? "Hide thinking" : "Show thinking"}
                {message.thinkingDurationSec
                  ? ` · ${message.thinkingDurationSec}s`
                  : ""}
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  thinkingExpanded && "rotate-180",
                )}
              />
            </button>

            {thinkingExpanded ? (
              <div className="mt-1.5 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/70 px-4 py-3 text-[13px] leading-relaxed text-[var(--gemini-text-muted)]">
                {message.thinkingSummary}
              </div>
            ) : null}
          </div>
        ) : null}

        {message.generatedVisual ? (
          <GeneratedVisualCard visual={message.generatedVisual} />
        ) : null}

        {message.content ? (
          <MarkdownRenderer
            content={message.content}
            onOpenCodeInCanvas={onOpenCodeInCanvas}
          />
        ) : message.isStreaming ? (
          <div className="flex items-center gap-2 py-1.5 text-sm text-[var(--gemini-text-muted)]">
            <span>Thinking...</span>
          </div>
        ) : null}

        {message.canvasArtifact ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onOpenCanvas(message.canvasArtifact!)}
              className={cn(
                "flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                activeCanvasId === message.canvasArtifact.id
                  ? "border-[var(--gemini-accent)] bg-[var(--gemini-surface-active)]/40"
                  : "border-[var(--gemini-border)] bg-[var(--gemini-surface)] hover:bg-[var(--gemini-surface-hover)]",
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gemini-surface-elevated)] text-[var(--gemini-accent)]">
                  <Code2 className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--gemini-text)]">
                    {message.canvasArtifact.title}
                  </p>
                  <p className="text-xs text-[var(--gemini-text-subtle)]">
                    Click to open in Canvas · {message.canvasArtifact.language}
                  </p>
                </div>
              </div>
              <Badge
                variant="secondary"
                className="shrink-0 bg-[var(--gemini-surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--gemini-text)]"
              >
                Open
              </Badge>
            </button>
          </div>
        ) : null}

        {!message.isStreaming && message.content ? (
          <div className="mt-2.5 flex items-center gap-0.5 text-[var(--gemini-text-muted)]">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onFeedback(message.id, "up")}
                    aria-label="Good response"
                    className={cn(
                      "rounded-full hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                      message.feedback === "up" && "text-[var(--gemini-accent)]",
                    )}
                  >
                    <ThumbsUp className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Good response</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onFeedback(message.id, "down")}
                    aria-label="Bad response"
                    className={cn(
                      "rounded-full hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                      message.feedback === "down" && "text-[var(--destructive)]",
                    )}
                  >
                    <ThumbsDown className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Bad response</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onRegenerate(message.id)}
                    aria-label="Redo response"
                    className="rounded-full hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                  >
                    <RotateCw className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Redo</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void handleCopy()}
                    aria-label="Copy response"
                    className="rounded-full hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                  >
                    {copied ? (
                      <Check className="size-4 text-emerald-500" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                  </Button>
                }
              />
              <TooltipContent>{copied ? "Copied" : "Copy"}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={handleToggleSpeak}
                    aria-label={isSpeaking ? "Stop listening" : "Listen"}
                    className={cn(
                      "rounded-full hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                      isSpeaking && "text-[var(--gemini-accent)]",
                    )}
                  >
                    {isSpeaking ? (
                      <VolumeX className="size-4" />
                    ) : (
                      <Volume2 className="size-4" />
                    )}
                  </Button>
                }
              />
              <TooltipContent>{isSpeaking ? "Stop" : "Listen"}</TooltipContent>
            </Tooltip>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="More response actions"
                    className="rounded-full hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                  >
                    <MoreVertical className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent
                side="top"
                align="start"
                className="w-48 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl ring-0"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-[var(--gemini-text-subtle)]">
                    Modify response
                  </DropdownMenuLabel>
                  {REWRITE_OPTIONS.map(({ style, label }) => (
                    <DropdownMenuItem
                      key={style}
                      onClick={() => onRewriteResponse(message.id, style)}
                      className="rounded-xl px-3 py-2 text-[13px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
                    >
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>
    </article>
  );
}
