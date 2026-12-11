"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import {
  ArrowUp,
  ChevronDown,
  Frame,
  Globe,
  Mic,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { ImageAspectRatio } from "@satyaki/types";
import {
  IMAGE_ASPECT_RATIOS,
  shouldBypassNextImageOptimization,
} from "@/components/images/imageUtils";
import { useAutoResizeTextarea } from "@/hooks/useAutoResizeTextarea";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { useTransientMessage } from "@/hooks/useTransientState";
import { APP_ROUTES } from "@/lib/routes";
import {
  getArenaModelLabel,
  getWebSearchModeLabel,
} from "@/lib/arena/constants";
import { CONNECTOR_MENTIONS, GEMINI_TOOLS } from "@/lib/gemini/constants";
import {
  setActiveTool,
  setDraft,
  setImageAspectRatio,
  setImageSteps,
  setUnlinkedEditConversationId,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import {
  selectActiveEditTargetImage,
  selectActiveGem,
  selectComposerCanSend,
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
import { ModelPickerMenu } from "./composer/modelPickerMenu";
import {
  renderGeminiToolIcon,
  UploadToolsMenu,
} from "./composer/uploadToolsMenu";
import { TooltipIconButton } from "./shared/tooltipIconButton";

const MentionsPopover = dynamic(
  () =>
    import("./composer/mentionsPopover").then((mod) => mod.MentionsPopover),
  { ssr: false, loading: () => null },
);

const IMAGE_QUALITY_PRESETS: ReadonlyArray<{
  steps: number;
  label: string;
}> = [
  { steps: 4, label: "4 steps · Fast" },
  { steps: 6, label: "6 steps · Balanced" },
  { steps: 8, label: "8 steps · Detailed" },
];

const ComposerTextInput = memo(function ComposerTextInput({
  textareaRef,
  menuPlacement,
  autoFocus,
  focusTrigger,
  placeholderText,
  isImageMode,
  hasAttachments,
  isStreaming,
  onSend,
  onPaste,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  menuPlacement: "up" | "down";
  autoFocus: boolean;
  focusTrigger: number;
  placeholderText: string;
  isImageMode: boolean;
  hasAttachments: boolean;
  isStreaming: boolean;
  onSend: () => void;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
}) {
  const dispatch = useAppDispatch();
  const value = useAppSelector((state) => state.composer.draft);
  const [mentionsDismissed, setMentionsDismissed] = useState(false);

  const { textareaRef: boundRef } = useAutoResizeTextarea(value, textareaRef);

  useEffect(() => {
    if (autoFocus || focusTrigger > 0) {
      boundRef.current?.focus();
    }
  }, [autoFocus, focusTrigger, boundRef]);

  const filteredMentions = useMemo(() => {
    const match = /(?:^|\s)@([a-zA-Z0-9 _-]{0,24})$/.exec(value);
    const mentionQuery = match?.[1]?.toLowerCase() ?? null;
    if (mentionQuery === null || mentionsDismissed) return [];
    return CONNECTOR_MENTIONS.filter(
      (item) =>
        item.label.toLowerCase().includes(mentionQuery) ||
        item.category.toLowerCase().includes(mentionQuery),
    );
  }, [mentionsDismissed, value]);

  const canSend =
    (isImageMode
      ? value.trim().length > 0
      : value.trim().length > 0 || hasAttachments) && !isStreaming;

  const handleTextChange = (nextValue: string) => {
    setMentionsDismissed(false);
    dispatch(setDraft(nextValue));
  };

  const insertMention = useCallback(
    (mention: GeminiMentionOption) => {
      const replaced = value.replace(
        /(?:^|\s)@[a-zA-Z0-9 _-]{0,24}$/,
        (full) => `${full.startsWith(" ") ? " " : ""}${mention.token} `,
      );
      setMentionsDismissed(false);
      dispatch(setDraft(replaced));
      if (mention.toolId) {
        dispatch(setActiveTool(mention.toolId));
      }
      boundRef.current?.focus();
    },
    [boundRef, dispatch, value],
  );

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
        onSend();
      }
    }
  };

  return (
    <>
      {filteredMentions.length > 0 ? (
        <MentionsPopover
          items={filteredMentions}
          placement={menuPlacement}
          onSelect={insertMention}
          onDismiss={() => setMentionsDismissed(true)}
        />
      ) : null}

      <div className="w-full px-1.5">
        <textarea
          ref={boundRef}
          rows={1}
          value={value}
          onChange={(event) => handleTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={onPaste}
          placeholder={placeholderText}
          aria-label="Enter a prompt for Satyaki"
          className="gemini-scrollbar block max-h-48 min-h-7 w-full resize-none border-0 bg-transparent py-0.5 text-[15.5px] leading-6 text-gemini-text placeholder:truncate placeholder:text-gemini-text-subtle focus:outline-none sm:text-[16px]"
        />
      </div>
    </>
  );
});

const ComposerSendAction = memo(function ComposerSendAction({
  isImageMode,
  hasAttachments,
  isStreaming,
  onSend,
  onStop,
}: {
  isImageMode: boolean;
  hasAttachments: boolean;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
}) {
  const hasDraft = useAppSelector(selectComposerCanSend);
  const canSend = (isImageMode ? hasDraft : hasDraft || hasAttachments) && !isStreaming;

  if (isStreaming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onStop}
        aria-label="Stop generating"
        className="size-9 shrink-0 rounded-full bg-gemini-surface-hover text-gemini-text hover:opacity-90"
      >
        <Square className="size-3.5 fill-current" />
      </Button>
    );
  }

  if (!canSend) return null;

  return (
    <Button
      type="button"
      size="icon"
      onClick={onSend}
      aria-label="Send message"
      className="size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg hover:bg-gemini-accent/90"
    >
      <ArrowUp className="size-4.5" />
    </Button>
  );
});

interface PromptComposerProps {
  menuPlacement?: "up" | "down";
  autoFocus?: boolean;
  focusTrigger?: number;
  imageMode?: boolean;
}

export function PromptComposer({
  menuPlacement = "up",
  autoFocus = false,
  focusTrigger = 0,
  imageMode,
}: PromptComposerProps) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const { sendPrompt, stop } = useCompareStreamActions();
  const composerMode = useAppSelector((state) => state.composer.composerMode);
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const singleModelId = useAppSelector(
    (state) => state.arenaConfig.singleModelId,
  );
  const activeTool = useAppSelector((state) => state.composer.activeTool);
  const webSearchMode = useAppSelector((state) => state.composer.webSearchMode);
  const attachments = useAppSelector((state) => state.composer.attachments);
  const imageAspectRatio = useAppSelector(
    (state) => state.composer.imageAspectRatio,
  );
  const imageSteps = useAppSelector((state) => state.composer.imageSteps);
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const isImageMode = imageMode ?? storeIsImageMode;
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const activeGem = useAppSelector(selectActiveGem);
  const activeEditTargetImage = useAppSelector(selectActiveEditTargetImage);

  const [isDragging, setIsDragging] = useState(false);
  const { message: notice, show: showNotice } = useTransientMessage(2600);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { isListening, toggleDictation } = useSpeechDictation({
    getCurrentValue: useCallback(
      () => store.getState().composer.draft,
      [store],
    ),
    onTranscript: useCallback(
      (nextValue: string) => {
        dispatch(setDraft(nextValue));
      },
      [dispatch],
    ),
    onUnsupported: showNotice,
  });

  const activeToolMeta = activeTool
    ? GEMINI_TOOLS.find((tool) => tool.id === activeTool)
    : isImageMode
      ? GEMINI_TOOLS.find((tool) => tool.id === "create-images")
      : null;

  const showEditTargetChip = isImageMode && Boolean(activeEditTargetImage);
  const isWebSearchEnabled = !isImageMode && activeTool === "web-search";
  const showTopToolChip =
    Boolean(activeToolMeta) && !isImageMode && activeTool !== "web-search";
  const hasAttachments = attachments.length > 0;
  const hasChips =
    hasAttachments ||
    showTopToolChip ||
    Boolean(activeGem) ||
    showEditTargetChip;

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleAfterSelectTool = useCallback(() => {
    textareaRef.current?.focus();
  }, []);

  const handleToggleWebSearch = useCallback(() => {
    if (isStreaming || isImageMode) return;
    dispatch(setActiveTool(isWebSearchEnabled ? null : "web-search"));
    textareaRef.current?.focus();
  }, [dispatch, isImageMode, isStreaming, isWebSearchEnabled]);

  const handleSend = useCallback(() => {
    void sendPrompt();
  }, [sendPrompt]);

  const handleStop = useCallback(() => {
    stop();
    dispatch(stopStreamingThunk());
  }, [dispatch, stop]);

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      const files = event.clipboardData?.files;
      if (files && files.length > 0) {
        dispatch(addAttachmentsThunk(files));
      }
    },
    [dispatch],
  );

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      dispatch(addAttachmentsThunk(event.dataTransfer.files));
    }
  };

  const isEditingImageContext =
    isImageMode && (hasAttachments || Boolean(activeEditTargetImage));

  const placeholderText = isEditingImageContext
    ? "Describe how to edit or refine this image..."
    : isImageMode
      ? "Describe your image"
      : isWebSearchEnabled
        ? `Search news & web via Parallel (${getWebSearchModeLabel(webSearchMode)}) · Free LLM summary`
        : activeToolMeta?.placeholder ??
          (activeGem
            ? `Ask ${activeGem.name}...`
            : composerMode === "task"
              ? "Describe a task or scheduled workflow..."
              : responseMode === "single"
                ? `Ask ${getArenaModelLabel(singleModelId)} · Type @ for tools`
                : "Compare 3 models · Type @ for tools");

  const activeQualityLabel =
    IMAGE_QUALITY_PRESETS.find((preset) => preset.steps === imageSteps)?.label ??
    `${imageSteps} steps`;
  const activeAspectLabel =
    IMAGE_ASPECT_RATIOS.find((ratio) => ratio.id === imageAspectRatio)?.id ??
    imageAspectRatio;

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full rounded-[28px] border bg-gemini-composer px-3.5 pb-2.5 pt-3 transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none sm:rounded-[32px] sm:px-4 sm:pb-3 sm:pt-3.5",
        isImageMode
          ? "border-gemini-border/35 bg-gemini-composer/85 shadow-[0_6px_24px_rgba(0,0,0,0.28)] backdrop-blur-xl focus-within:border-gemini-border/65"
          : "border-gemini-composer-border shadow-gemini-composer backdrop-blur-md focus-within:border-gemini-outline/70",
        isDragging && "border-gemini-accent ring-2 ring-gemini-accent/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={isImageMode ? "image/*" : undefined}
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            dispatch(addAttachmentsThunk(event.target.files));
          }
          event.target.value = "";
        }}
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

            {showTopToolChip && activeToolMeta ? (
              <Badge className="h-7 gap-1.5 bg-gemini-surface-active px-3 text-xs font-medium text-gemini-surface-active-fg">
                {renderGeminiToolIcon(activeToolMeta.id)}
                <span>{activeToolMeta.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    dispatch(setActiveTool(null));
                  }}
                  aria-label={`Remove ${activeToolMeta.label}`}
                  className="rounded-full p-0.5 hover:bg-foreground/10"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}

            {showEditTargetChip && activeEditTargetImage?.imageUrl ? (
              <Badge
                variant="outline"
                className="h-7 max-w-60 gap-2 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
              >
                <Image
                  src={activeEditTargetImage.imageUrl}
                  alt={activeEditTargetImage.originalPrompt}
                  width={16}
                  height={16}
                  unoptimized={shouldBypassNextImageOptimization(
                    activeEditTargetImage.imageUrl,
                  )}
                  className="size-4 rounded object-cover"
                />
                <span className="truncate">Editing latest result</span>
                <button
                  type="button"
                  onClick={() =>
                    dispatch(
                      setUnlinkedEditConversationId(activeConversationId),
                    )
                  }
                  aria-label="Unlink latest image edit context"
                  className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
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

        <ComposerTextInput
          textareaRef={textareaRef}
          menuPlacement={menuPlacement}
          autoFocus={autoFocus}
          focusTrigger={focusTrigger}
          placeholderText={placeholderText}
          isImageMode={isImageMode}
          hasAttachments={hasAttachments}
          isStreaming={isStreaming}
          onSend={handleSend}
          onPaste={handlePaste}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-1.5">
            <UploadToolsMenu
              menuPlacement={menuPlacement}
              imageMode={isImageMode}
              onTriggerUpload={handleTriggerUpload}
              onAfterSelectTool={handleAfterSelectTool}
            />
            {isImageMode && activeToolMeta ? (
              <div className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gemini-surface-active/80 px-3 text-[13px] font-medium text-gemini-surface-active-fg">
                {renderGeminiToolIcon(activeToolMeta.id)}
                <span>Images</span>
                <button
                  type="button"
                  onClick={() => {
                    dispatch(setActiveTool(null));
                    if (segment === "image") {
                      router.push(APP_ROUTES.chat);
                    }
                  }}
                  aria-label="Exit Create images mode"
                  className="-mr-1 rounded-full p-0.5 opacity-80 transition-opacity hover:bg-foreground/10 hover:opacity-100 motion-reduce:transition-none"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <>
                <ResponseModeToggle variant="compact" imageMode={isImageMode} />
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={isStreaming}
                        aria-pressed={isWebSearchEnabled}
                        aria-label="Toggle web search"
                        onClick={handleToggleWebSearch}
                        className={cn(
                          "h-8 gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors disabled:opacity-50",
                          isWebSearchEnabled
                            ? "border-gemini-accent/40 bg-gemini-surface-active text-gemini-surface-active-fg shadow-xs hover:bg-gemini-surface-active"
                            : "border-gemini-border/80 bg-gemini-surface text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                        )}
                      >
                        <Globe className="size-3.5 shrink-0" />
                        <span className="hidden sm:inline">Search</span>
                      </Button>
                    }
                  />
                  <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
                    {isWebSearchEnabled
                      ? "Web search enabled (click to disable)"
                      : "Search the web for live sources"}
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </div>

          <div className="flex min-w-0 items-center gap-1">
            <ModelPickerMenu
              menuPlacement={menuPlacement}
              imageMode={isImageMode}
              webSearchMode={isWebSearchEnabled}
            />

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

            <ComposerSendAction
              isImageMode={isImageMode}
              hasAttachments={hasAttachments}
              isStreaming={isStreaming}
              onSend={handleSend}
              onStop={handleStop}
            />
          </div>
        </div>

        {/* Aspect ratio & Steps controls bar matching Gemini /image bottom pill row */}
        {isImageMode ? (
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isStreaming}
                    aria-label={`Aspect ratio ${activeAspectLabel}`}
                    className="h-9 justify-center gap-2 rounded-full border-gemini-border/45 bg-transparent px-3 text-[13px] font-medium text-gemini-text hover:bg-gemini-surface-hover"
                  >
                    <Frame className="size-3.5 shrink-0 text-gemini-text-muted" />
                    <span className="truncate sm:hidden">
                      Ratio · {activeAspectLabel}
                    </span>
                    <span className="hidden truncate sm:inline">
                      Aspect ratio · {activeAspectLabel}
                    </span>
                    <ChevronDown className="size-3.5 shrink-0 opacity-70" />
                  </Button>
                }
              />
              <DropdownMenuContent
                side={menuPlacement === "up" ? "top" : "bottom"}
                align="start"
                className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
              >
                <DropdownMenuRadioGroup
                  value={imageAspectRatio}
                  onValueChange={(val) =>
                    dispatch(setImageAspectRatio(val as ImageAspectRatio))
                  }
                >
                  {IMAGE_ASPECT_RATIOS.map((ratio) => (
                    <DropdownMenuRadioItem
                      key={ratio.id}
                      value={ratio.id}
                      className="rounded-xl py-2 pl-3 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                    >
                      {ratio.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isStreaming}
                    aria-label={`Image quality ${activeQualityLabel}`}
                    className="h-9 justify-center gap-2 rounded-full border-gemini-border/45 bg-transparent px-3 text-[13px] font-medium text-gemini-text hover:bg-gemini-surface-hover"
                  >
                    <SlidersHorizontal className="size-3.5 shrink-0 text-gemini-text-muted" />
                    <span className="truncate">{activeQualityLabel}</span>
                    <ChevronDown className="size-3.5 shrink-0 opacity-70" />
                  </Button>
                }
              />
              <DropdownMenuContent
                side={menuPlacement === "up" ? "top" : "bottom"}
                align="end"
                className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
              >
                <DropdownMenuRadioGroup
                  value={String(imageSteps)}
                  onValueChange={(val) => dispatch(setImageSteps(Number(val)))}
                >
                  {IMAGE_QUALITY_PRESETS.map((preset) => (
                    <DropdownMenuRadioItem
                      key={preset.steps}
                      value={String(preset.steps)}
                      className="rounded-xl py-2 pl-3 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                    >
                      {preset.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>

      {notice ? (
        <div className="mx-2 mt-1.5 rounded-xl bg-gemini-surface px-3 py-1.5 text-xs text-gemini-text-muted">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
