"use client";

import {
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
import { cn } from "@repo/ui/utils";
import { useAutoResizeTextarea } from "@/hooks/useAutoResizeTextarea";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { useTransientMessage } from "@/hooks/useTransientState";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { CONNECTOR_MENTIONS, GEMINI_TOOLS } from "@/lib/gemini/constants";
import { setActiveTool, setDraft } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectActiveGem,
  selectIsAnyStreaming,
  selectIsImageMode,
} from "@/store/selectors";
import {
  addAttachmentsThunk,
  removeAttachmentThunk,
  startNewChatThunk,
  stopStreamingThunk,
} from "@/store/workspaceThunks";
import type { GeminiMentionOption } from "@/types/gemini";
import { useCompareStreamActions } from "./arena/compareStreamContext";
import { ResponseModeToggle } from "./arena/responseModeToggle";
import { MentionsPopover } from "./composer/mentionsPopover";
import { ModelPickerMenu } from "./composer/modelPickerMenu";
import {
  renderGeminiToolIcon,
  UploadToolsMenu,
} from "./composer/uploadToolsMenu";
import { TooltipIconButton } from "./shared/tooltipIconButton";

interface PromptComposerProps {
  menuPlacement?: "up" | "down";
  autoFocus?: boolean;
}

export function PromptComposer({
  menuPlacement = "up",
  autoFocus = false,
}: PromptComposerProps) {
  const dispatch = useAppDispatch();
  const { sendPrompt, stop } = useCompareStreamActions();
  const value = useAppSelector((state) => state.composer.draft);
  const composerMode = useAppSelector((state) => state.composer.composerMode);
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const singleModelId = useAppSelector(
    (state) => state.arenaConfig.singleModelId,
  );
  const activeTool = useAppSelector((state) => state.composer.activeTool);
  const attachments = useAppSelector((state) => state.composer.attachments);
  const isImageMode = useAppSelector(selectIsImageMode);
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const activeGem = useAppSelector(selectActiveGem);

  const [isDragging, setIsDragging] = useState(false);
  const [mentionsDismissed, setMentionsDismissed] = useState(false);
  const { message: notice, show: showNotice } = useTransientMessage(2600);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { textareaRef } = useAutoResizeTextarea(value);

  const handleTextChange = (nextValue: string) => {
    setMentionsDismissed(false);
    dispatch(setDraft(nextValue));
  };

  const { isListening, toggleDictation } = useSpeechDictation({
    currentValue: value,
    onTranscript: (nextValue) => {
      dispatch(setDraft(nextValue));
    },
    onUnsupported: showNotice,
  });

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, textareaRef]);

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

  const activeToolMeta = activeTool
    ? GEMINI_TOOLS.find((tool) => tool.id === activeTool)
    : null;

  const hasChips =
    attachments.length > 0 || Boolean(activeToolMeta) || Boolean(activeGem);
  const canSend =
    (isImageMode
      ? value.trim().length > 0
      : value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const insertMention = (mention: GeminiMentionOption) => {
    const replaced = value.replace(
      /(?:^|\s)@[a-zA-Z0-9 _-]{0,24}$/,
      (full) => `${full.startsWith(" ") ? " " : ""}${mention.token} `,
    );
    handleTextChange(replaced);
    if (mention.toolId) {
      dispatch(setActiveTool(mention.toolId));
    }
    textareaRef.current?.focus();
  };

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
        void sendPrompt();
      }
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = event.clipboardData?.files;
    if (files && files.length > 0) {
      dispatch(addAttachmentsThunk(files));
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      dispatch(addAttachmentsThunk(event.dataTransfer.files));
    }
  };

  const placeholderText =
    activeToolMeta?.placeholder ??
    (activeGem
      ? `Ask ${activeGem.name}...`
      : composerMode === "task"
        ? "Describe a task, trigger, or scheduled workflow..."
        : isImageMode
          ? "Describe the image to create with FLUX.1..."
          : responseMode === "single"
            ? `Ask ${getArenaModelLabel(singleModelId)} · Type @ for tools`
            : "Compare 3 models · Type @ for connectors and tools");

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full rounded-[28px] border bg-gemini-composer px-3 pb-2.5 pt-3 transition-[border-color,box-shadow] duration-150",
        "border-gemini-composer-border/80 shadow-gemini-composer focus-within:border-gemini-text-subtle/70",
        isDragging && "border-gemini-accent ring-2 ring-gemini-accent/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            dispatch(addAttachmentsThunk(event.target.files));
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

      {/* Stable full-width editor prevents width-oscillation on line 1 while typing */}
      <div className="flex flex-col gap-1.5">
        {hasChips ? (
          <div className="flex w-full flex-wrap items-center gap-2 px-2 pb-1">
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
                  onClick={() => dispatch(startNewChatThunk())}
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
                {isImageMode ? (
                  <span className="text-[11px] opacity-80">· Single mode</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => dispatch(setActiveTool(null))}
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
                  onClick={() => dispatch(removeAttachmentThunk(file.id))}
                  aria-label={`Remove ${file.name}`}
                  className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        ) : null}

        <div className="w-full px-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(event) => handleTextChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholderText}
            aria-label="Enter a prompt for Gemini"
            className="gemini-scrollbar block max-h-46 min-h-8 w-full resize-none border-0 bg-transparent py-1 text-[15px] leading-6 text-gemini-text placeholder:text-gemini-text-subtle focus:outline-none sm:text-[15.5px]"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-1.5">
            <UploadToolsMenu
              menuPlacement={menuPlacement}
              onTriggerUpload={() => fileInputRef.current?.click()}
              onDriveHint={() =>
                showNotice(
                  "Tip: Type @ to reference Drive, Gmail, YouTube, or Canvas.",
                )
              }
              onAfterSelectTool={() => textareaRef.current?.focus()}
            />
            <ResponseModeToggle variant="compact" />
          </div>

          <div className="flex min-w-0 items-center gap-1">
            <ModelPickerMenu menuPlacement={menuPlacement} />

            <TooltipIconButton
              tooltip={isListening ? "Listening..." : "Dictate (^⇧D)"}
              tooltipSide={menuPlacement === "up" ? "top" : "bottom"}
              size="icon"
              onClick={toggleDictation}
              aria-label="Dictate (^⇧D)"
              aria-pressed={isListening}
              className={cn(
                "size-9 shrink-0 rounded-full",
                isListening
                  ? "animate-pulse bg-gemini-surface-active text-gemini-accent"
                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
              )}
            >
              <Mic className="size-4.75" />
            </TooltipIconButton>

            {isStreaming ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  stop();
                  dispatch(stopStreamingThunk());
                }}
                aria-label="Stop generating"
                className="size-9 shrink-0 rounded-full bg-gemini-surface-hover text-gemini-text hover:opacity-90"
              >
                <Square className="size-3.5 fill-current" />
              </Button>
            ) : canSend ? (
              <Button
                type="button"
                size="icon"
                onClick={() => void sendPrompt()}
                aria-label="Send message"
                className="size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg hover:bg-gemini-accent/90"
              >
                <ArrowUp className="size-4.5" />
              </Button>
            ) : null}
          </div>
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
