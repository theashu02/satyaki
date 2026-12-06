"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import { ArrowUp, Mic, Paperclip, Sparkles, Square, X } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { useTransientMessage } from "@/hooks/useTransientState";
import { CONNECTOR_MENTIONS, GEMINI_TOOLS } from "@/lib/gemini/constants";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiGem,
  GeminiMentionOption,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";
import { MentionsPopover } from "./composer/mentions-popover";
import { ModelPickerMenu } from "./composer/model-picker-menu";
import {
  renderGeminiToolIcon,
  UploadToolsMenu,
} from "./composer/upload-tools-menu";

interface PromptComposerProps {
  value: string;
  onChange: (value: string) => void;
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
  composerMode?: GeminiComposerMode;
  activeTool: GeminiToolId | null;
  onSelectTool: (tool: GeminiToolId | null) => void;
  activeGem: GeminiGem | null;
  onClearGem: () => void;
  attachments: GeminiAttachment[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  isStreaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
  menuPlacement?: "up" | "down";
  autoFocus?: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export function PromptComposer({
  value,
  onChange,
  selectedModel,
  onSelectModel,
  composerMode = "chat",
  activeTool,
  onSelectTool,
  activeGem,
  onClearGem,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  isStreaming,
  onSubmit,
  onStop,
  menuPlacement = "up",
  autoFocus = false,
}: PromptComposerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMultiline, setIsMultiline] = useState(false);
  const [mentionsDismissed, setMentionsDismissed] = useState(false);
  const { message: notice, show: showNotice } = useTransientMessage(2600);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const rafMeasureRef = useRef<number | null>(null);

  const mentionMatch = /(?:^|\s)@([a-zA-Z0-9 _-]{0,24})$/.exec(value);
  const mentionQuery = mentionMatch?.[1]?.toLowerCase() ?? null;
  const filteredMentions =
    mentionQuery !== null && !mentionsDismissed
      ? CONNECTOR_MENTIONS.filter(
          (item) =>
            item.label.toLowerCase().includes(mentionQuery) ||
            item.category.toLowerCase().includes(mentionQuery),
        )
      : [];

  const scheduleTextareaMeasure = useCallback((nextValue: string) => {
    if (rafMeasureRef.current !== null) {
      window.cancelAnimationFrame(rafMeasureRef.current);
    }
    rafMeasureRef.current = window.requestAnimationFrame(() => {
      rafMeasureRef.current = null;
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = "0px";
      const scrollH = el.scrollHeight;
      el.style.height = `${Math.min(Math.max(scrollH, 28), 184)}px`;
      const threshold = window.innerWidth <= 768 ? 50 : 38;
      setIsMultiline(
        Boolean(nextValue) && (/\n/.test(nextValue) || scrollH > threshold),
      );
    });
  }, []);

  useEffect(() => {
    if (!value && textareaRef.current) {
      textareaRef.current.style.height = "";
    }
  }, [value]);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      if (rafMeasureRef.current !== null) {
        window.cancelAnimationFrame(rafMeasureRef.current);
        rafMeasureRef.current = null;
      }
    };
  }, []);

  const teardownRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      // Ignore already-stopped recognition instance
    }
    recognitionRef.current = null;
  }, []);

  useEffect(() => teardownRecognition, [teardownRecognition]);

  const activeToolMeta = activeTool
    ? GEMINI_TOOLS.find((tool) => tool.id === activeTool)
    : null;

  const hasChips =
    attachments.length > 0 || Boolean(activeToolMeta) || Boolean(activeGem);
  const useStackedLayout = (Boolean(value) && isMultiline) || hasChips;
  const canSend =
    (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleTextChange = (nextValue: string) => {
    setMentionsDismissed(false);
    onChange(nextValue);
    if (!nextValue) {
      setIsMultiline(false);
    }
    scheduleTextareaMeasure(nextValue);
  };

  const insertMention = (mention: GeminiMentionOption) => {
    const replaced = value.replace(
      /(?:^|\s)@[a-zA-Z0-9 _-]{0,24}$/,
      (full) => `${full.startsWith(" ") ? " " : ""}${mention.token} `,
    );
    handleTextChange(replaced);
    if (mention.toolId) {
      onSelectTool(mention.toolId);
    }
    textareaRef.current?.focus();
  };

  const handleToggleMic = useCallback(() => {
    if (isListening) {
      teardownRecognition();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRec =
      win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;

    if (!SpeechRec) {
      showNotice("Voice dictation is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    const baseText = value.trim() ? `${value.trim()} ` : "";

    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i]?.[0]?.transcript ?? "";
      }
      const next = `${baseText}${transcript}`;
      onChange(next);
      scheduleTextareaMeasure(next);
    };
    recognition.onerror = () => {
      teardownRecognition();
      setIsListening(false);
    };
    recognition.onend = () => {
      teardownRecognition();
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [
    isListening,
    onChange,
    scheduleTextareaMeasure,
    showNotice,
    teardownRecognition,
    value,
  ]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      if (filteredMentions.length > 0 && filteredMentions[0]) {
        event.preventDefault();
        insertMention(filteredMentions[0]);
        return;
      }
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = event.clipboardData?.files;
    if (files && files.length > 0) {
      onAddAttachments(files);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer?.files?.length) {
      onAddAttachments(event.dataTransfer.files);
    }
  };

  const placeholderText =
    activeToolMeta?.placeholder ??
    (activeGem
      ? `Ask ${activeGem.name}...`
      : composerMode === "task"
        ? "Describe a task, trigger, or scheduled workflow..."
        : "Type @ for connectors, skills and more");

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full border bg-gemini-composer transition-[border-color,border-radius,box-shadow] duration-150",
        "border-gemini-composer-border/80 shadow-gemini-composer focus-within:border-gemini-text-subtle/70",
        useStackedLayout
          ? "rounded-[28px] px-3 pb-2.5 pt-3"
          : "rounded-[32px] px-2.5 py-2",
        isDragging &&
          "border-gemini-accent ring-2 ring-gemini-accent/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            onAddAttachments(event.target.files);
          }
          event.target.value = "";
        }}
      />

      <MentionsPopover
        items={filteredMentions}
        placement={menuPlacement}
        onSelect={insertMention}
        onDismiss={() => setMentionsDismissed(true)}
      />

      {/* Stable single-tree flex layout prevents textarea unmount/focus loss on line wrap */}
      <div
        className={cn(
          "flex items-center gap-x-1.5",
          useStackedLayout ? "flex-wrap" : "flex-nowrap",
        )}
      >
        {hasChips ? (
          <div
            key="chips"
            className="order-1 mb-2 flex w-full flex-wrap items-center gap-2 px-2"
          >
            {activeGem ? (
              <Badge
                variant="secondary"
                className="h-7 gap-1.5 bg-gemini-surface px-3 text-xs font-medium text-gemini-text"
              >
                <Sparkles
                  className="size-3.5"
                  style={{ color: activeGem.accentColor }}
                />
                <span>Gem: {activeGem.name}</span>
                <button
                  type="button"
                  onClick={onClearGem}
                  aria-label="Clear active Gem"
                  className="rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}

            {activeToolMeta ? (
              <Badge className="h-7 gap-1.5 bg-gemini-surface-active px-3 text-xs font-medium text-gemini-surface-active-fg">
                {renderGeminiToolIcon(activeToolMeta.id)}
                <span>{activeToolMeta.label}</span>
                <button
                  type="button"
                  onClick={() => onSelectTool(null)}
                  aria-label={`Remove ${activeToolMeta.label}`}
                  className="rounded-full p-0.5 hover:bg-foreground/10"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}

            {attachments.map((file) => (
              <Badge
                key={file.id}
                variant="outline"
                className="h-7 max-w-50 gap-2 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
              >
                {file.previewUrl ? (
                  <Image
                    src={file.previewUrl}
                    alt={file.name}
                    width={16}
                    height={16}
                    unoptimized
                    className="size-4 rounded object-cover"
                  />
                ) : (
                  <Paperclip className="size-3.5 shrink-0 text-gemini-text-muted" />
                )}
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        ) : null}

        <div
          key="plus"
          className={cn(useStackedLayout ? "order-3" : "order-1")}
        >
          <UploadToolsMenu
            activeTool={activeTool}
            menuPlacement={menuPlacement}
            onTriggerUpload={() => fileInputRef.current?.click()}
            onDriveHint={() =>
              showNotice(
                "Tip: Type @ to reference Drive, Gmail, YouTube, or Canvas.",
              )
            }
            onSelectTool={(tool) => {
              onSelectTool(tool);
              textareaRef.current?.focus();
            }}
          />
        </div>

        <div
          key="editor"
          className={cn(
            "order-2",
            useStackedLayout
              ? "mb-1.5 w-full px-2.5"
              : "min-w-0 flex-1 px-1",
          )}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(event) => handleTextChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholderText}
            aria-label="Enter a prompt for Gemini"
            className="gemini-scrollbar block max-h-46 min-h-7 w-full resize-none border-0 bg-transparent py-1 text-[15px] leading-6 text-gemini-text placeholder:text-gemini-text-subtle focus:outline-none sm:text-[15.5px]"
          />
        </div>

        {useStackedLayout ? (
          <div key="spacer" className="order-4 flex-1" />
        ) : null}

        <div
          key="actions"
          className={cn(
            "flex shrink-0 items-center gap-1",
            useStackedLayout ? "order-5" : "order-3",
          )}
        >
          <ModelPickerMenu
            selectedModel={selectedModel}
            menuPlacement={menuPlacement}
            onSelectModel={onSelectModel}
          />

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleToggleMic}
                  aria-label="Dictate (^⇧D)"
                  aria-pressed={isListening}
                  className={cn(
                    "size-9 rounded-full",
                    isListening
                      ? "animate-pulse bg-gemini-surface-active text-gemini-accent"
                      : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                  )}
                >
                  <Mic className="size-4.75" />
                </Button>
              }
            />
            <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
              {isListening ? "Listening..." : "Dictate (^⇧D)"}
            </TooltipContent>
          </Tooltip>

          {isStreaming ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onStop}
              aria-label="Stop generating"
              className="size-9 rounded-full bg-gemini-surface-hover text-gemini-text hover:opacity-90"
            >
              <Square className="size-3.5 fill-current" />
            </Button>
          ) : canSend ? (
            <Button
              type="button"
              size="icon"
              onClick={onSubmit}
              aria-label="Send message"
              className="size-9 rounded-full bg-gemini-accent text-gemini-accent-fg hover:bg-gemini-accent/90"
            >
              <ArrowUp className="size-4.5" />
            </Button>
          ) : null}
        </div>
      </div>

      {notice ? (
        <div className="mx-2 mt-1.5 rounded-xl bg-gemini-surface px-3 py-1.5 text-xs text-gemini-text-muted">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
