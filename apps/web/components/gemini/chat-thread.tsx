"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  MoreVertical,
  Paperclip,
  Pencil,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import type { ResponseRewriteStyle } from "@/lib/gemini/response-engine";
import type {
  GeminiCanvasArtifact,
  GeminiGeneratedVisual,
  GeminiMessage,
} from "@/types/gemini";
import { GeminiSparkleIcon } from "./gemini-icons";
import { MarkdownRenderer } from "./markdown-renderer";

interface ChatThreadProps {
  messages: GeminiMessage[];
  activeCanvasId: string | null;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  onRegenerate: (assistantMessageId: string) => void;
  onRewriteResponse: (
    assistantMessageId: string,
    style: ResponseRewriteStyle,
  ) => void;
  onFeedback: (assistantMessageId: string, feedback: "up" | "down") => void;
  onOpenCanvas: (artifact: GeminiCanvasArtifact) => void;
  onOpenCodeInCanvas: (code: string, language: string) => void;
}

function GeneratedVisualCard({ visual }: { visual: GeminiGeneratedVisual }) {
  const [c1, c2, c3] = visual.palette;

  const handleDownloadSvg = () => {
    const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="55%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><circle cx="600" cy="120" r="90" fill="rgba(255,255,255,0.28)"/><path d="M0 320 Q220 220 440 310 T800 280 L800 450 L0 450 Z" fill="rgba(15,23,42,0.22)"/></svg>`;
    const blob = new Blob([svgMarkup], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "gemini-visual.svg";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mb-3 max-w-md overflow-hidden rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]">
      <div className="relative aspect-video w-full overflow-hidden">
        <svg
          viewBox="0 0 800 450"
          className="h-full w-full object-cover"
          aria-label={visual.title}
        >
          <defs>
            <linearGradient id="gemini-art-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c1} />
              <stop offset="55%" stopColor={c2} />
              <stop offset="100%" stopColor={c3} />
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#gemini-art-bg)" />
          <circle cx="590" cy="125" r="88" fill="rgba(255,255,255,0.32)" />
          <circle cx="210" cy="190" r="140" fill="rgba(255,255,255,0.12)" />
          <path
            d="M0 320 Q220 230 440 308 T800 275 L800 450 L0 450 Z"
            fill="rgba(15,23,42,0.22)"
          />
          <path
            d="M0 365 Q280 295 520 355 T800 340 L800 450 L0 450 Z"
            fill="rgba(15,23,42,0.26)"
          />
        </svg>
        <button
          type="button"
          onClick={handleDownloadSvg}
          title="Download artwork"
          className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65"
        >
          <Download className="size-4" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs text-[var(--gemini-text-muted)]">
        <span className="truncate font-medium text-[var(--gemini-text)]">
          {visual.title}
        </span>
        <span className="shrink-0 rounded-full bg-[var(--gemini-surface-hover)] px-2 py-0.5 text-[11px]">
          {visual.aspectRatio}
        </span>
      </div>
    </div>
  );
}

function AssistantMessageRow({
  message,
  activeCanvasId,
  onRegenerate,
  onRewriteResponse,
  onFeedback,
  onOpenCanvas,
  onOpenCodeInCanvas,
}: {
  message: GeminiMessage;
  activeCanvasId: string | null;
  onRegenerate: (id: string) => void;
  onRewriteResponse: (id: string, style: ResponseRewriteStyle) => void;
  onFeedback: (id: string, feedback: "up" | "down") => void;
  onOpenCanvas: (artifact: GeminiCanvasArtifact) => void;
  onOpenCodeInCanvas: (code: string, language: string) => void;
}) {
  const [thinkingExpanded, setThinkingExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useDismissable(moreRef, moreOpen, () => setMoreOpen(false));

  useEffect(() => {
    return () => {
      if (isSpeaking && typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSpeaking]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      message.content.replace(/[#`*]/g, ""),
    );
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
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
        {/* Thinking drawer */}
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

        {/* Generated visual preview */}
        {message.generatedVisual ? (
          <GeneratedVisualCard visual={message.generatedVisual} />
        ) : null}

        {/* Main streaming/rendered response */}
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

        {/* Canvas Artifact Card */}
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
              <span className="shrink-0 rounded-full bg-[var(--gemini-surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--gemini-text)]">
                Open
              </span>
            </button>
          </div>
        ) : null}

        {/* Action Toolbar */}
        {!message.isStreaming && message.content ? (
          <div className="mt-2.5 flex items-center gap-0.5 text-[var(--gemini-text-muted)]">
            <button
              type="button"
              onClick={() => onFeedback(message.id, "up")}
              aria-label="Good response"
              title="Good response"
              className={cn(
                "flex size-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                message.feedback === "up" && "text-[var(--gemini-accent)]",
              )}
            >
              <ThumbsUp className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => onFeedback(message.id, "down")}
              aria-label="Bad response"
              title="Bad response"
              className={cn(
                "flex size-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                message.feedback === "down" && "text-[var(--destructive)]",
              )}
            >
              <ThumbsDown className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => onRegenerate(message.id)}
              aria-label="Redo response"
              title="Redo"
              className="flex size-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              <RotateCw className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Copy response"
              title="Copy"
              className="flex size-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              {copied ? (
                <Check className="size-4 text-emerald-500" />
              ) : (
                <Copy className="size-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleSpeak}
              aria-label={isSpeaking ? "Stop listening" : "Listen"}
              title={isSpeaking ? "Stop" : "Listen"}
              className={cn(
                "flex size-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                isSpeaking && "text-[var(--gemini-accent)]",
              )}
            >
              {isSpeaking ? (
                <VolumeX className="size-4" />
              ) : (
                <Volume2 className="size-4" />
              )}
            </button>

            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-label="More response actions"
                title="Modify response"
                className="flex size-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
              >
                <MoreVertical className="size-4" />
              </button>

              {moreOpen ? (
                <div
                  role="menu"
                  className="absolute bottom-9 left-0 z-30 w-48 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl"
                >
                  <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
                    Modify response
                  </div>
                  {(
                    [
                      { style: "shorter", label: "Shorter" },
                      { style: "longer", label: "Longer" },
                      { style: "simpler", label: "Simpler" },
                      { style: "professional", label: "More professional" },
                    ] as const
                  ).map(({ style, label }) => (
                    <button
                      key={style}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        onRewriteResponse(message.id, style);
                      }}
                      className="flex w-full items-center rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

function UserMessageRow({
  message,
  onEdit,
}: {
  message: GeminiMessage;
  onEdit: (id: string, content: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  if (editing) {
    return (
      <div className="flex justify-end">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) {
              onEdit(message.id, draft.trim());
            }
            setEditing(false);
          }}
          className="w-full max-w-[85%] space-y-2 rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)] p-3 sm:max-w-[75%]"
        >
          <textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="w-full resize-none bg-transparent text-[15px] leading-6 text-[var(--gemini-text)] outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(message.content);
                setEditing(false);
              }}
              className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[var(--gemini-accent)] px-4 py-1.5 text-xs font-medium text-[var(--gemini-accent-fg)]"
            >
              Update
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="group flex flex-col items-end gap-1.5">
      {message.attachments?.length ? (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-2 sm:max-w-[72%]">
          {message.attachments.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-2 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)] px-3 py-1.5 text-xs text-[var(--gemini-text)]"
            >
              {file.previewUrl ? (
                <img
                  src={file.previewUrl}
                  alt={file.name}
                  className="size-8 rounded-lg object-cover"
                />
              ) : (
                <Paperclip className="size-3.5 text-[var(--gemini-text-muted)]" />
              )}
              <span className="max-w-[160px] truncate">{file.name}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex items-start justify-end gap-1.5">
        <div className="mt-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={() => void handleCopy()}
            title="Copy prompt"
            aria-label="Copy prompt"
            className="flex size-7 items-center justify-center rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(message.content);
              setEditing(true);
            }}
            title="Edit prompt"
            aria-label="Edit prompt"
            className="flex size-7 items-center justify-center rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <Pencil className="size-3.5" />
          </button>
        </div>

        <div className="max-w-[85vw] rounded-[24px] rounded-tr-[6px] bg-[var(--gemini-user-bubble)] px-4.5 py-3 text-[15.5px] leading-[1.6] text-[var(--gemini-text)] sm:max-w-[540px]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    </div>
  );
}

export function ChatThread({
  messages,
  activeCanvasId,
  onEditUserMessage,
  onRegenerate,
  onRewriteResponse,
  onFeedback,
  onOpenCanvas,
  onOpenCodeInCanvas,
}: ChatThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const lastMessage = messages[messages.length - 1];
  const lastContentLength = lastMessage?.content.length ?? 0;

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, lastContentLength]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 140);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="gemini-scrollbar h-full overflow-y-auto px-4 pb-8 pt-4 sm:px-6"
      >
        <div className="mx-auto max-w-[760px] space-y-7">
          {messages.map((message) =>
            message.role === "user" ? (
              <UserMessageRow
                key={message.id}
                message={message}
                onEdit={onEditUserMessage}
              />
            ) : (
              <AssistantMessageRow
                key={message.id}
                message={message}
                activeCanvasId={activeCanvasId}
                onRegenerate={onRegenerate}
                onRewriteResponse={onRewriteResponse}
                onFeedback={onFeedback}
                onOpenCanvas={onOpenCanvas}
                onOpenCodeInCanvas={onOpenCodeInCanvas}
              />
            ),
          )}
          <div ref={bottomAnchorRef} className="h-2" />
        </div>
      </div>

      {showScrollDown ? (
        <button
          type="button"
          onClick={() =>
            bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" })
          }
          aria-label="Scroll to bottom"
          className="absolute bottom-4 left-1/2 flex size-9 -translate-x-1/2 items-center justify-center rounded-full border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] text-[var(--gemini-text)] shadow-md transition-transform hover:scale-105"
        >
          <ArrowDown className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
