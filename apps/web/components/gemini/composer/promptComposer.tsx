"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from "react";
import dynamic from "next/dynamic";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { Globe, Mic, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import {
  getChatModelLabel,
  getWebSearchModeLabel,
} from "@/common/config/models";
import { APP_ROUTES } from "@/common/config/routes";
import {
  GEMINI_TOOLS,
  hasSendablePromptText,
  stripDeveloperMentions,
  stripResearchPaperMentions,
} from "@/common";
import {
  useComposerStatus,
  useSpeechDictation,
  useTransientMessage,
} from "@/hooks";
import {
  disableConnectorId,
  removeAttachmentThunk,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectIsAnyStreaming,
  setActiveTool,
  setDraft,
  setUnlinkedEditConversationId,
  startNewChatThunk,
  stopStreamingThunk,
} from "@/store";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { useChatStreamActions } from "../chat/chatStreamContext";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { ComposerChipsBar } from "./composerChipsBar";
import { ComposerSendAction } from "./composerSendAction";
import {
  ComposerTextInput,
  type ComposerTextInputHandle,
} from "./composerTextInput";
import type { ImageInspirationCard } from "@/components/images/imageTemplates";
import { ImageTemplateChipPrompt } from "./imageTemplateChipPrompt";
import { ModelPickerMenu } from "./modelPickerMenu";
import { renderGeminiToolIcon, UploadToolsMenu } from "./uploadToolsMenu";
import { useComposerFileUpload } from "./useComposerFileUpload";

const ImageComposerControls = dynamic(
  () =>
    import("./imageComposerControls").then((mod) => mod.ImageComposerControls),
  { ssr: false, loading: () => null },
);

const EMPTY_TEMPLATE_OPTIONS: readonly ImageInspirationCard[] = [];

interface PromptComposerProps {
  menuPlacement?: "up" | "down";
  autoFocus?: boolean;
  focusTrigger?: number;
  imageMode?: boolean;
  selectedTemplate?: ImageInspirationCard | null;
  templateOptions?: readonly ImageInspirationCard[];
  onSelectTemplate?: (card: ImageInspirationCard) => void;
  onClearTemplate?: () => void;
}

export function PromptComposer({
  menuPlacement = "up",
  autoFocus = false,
  focusTrigger = 0,
  imageMode,
  selectedTemplate = null,
  templateOptions = EMPTY_TEMPLATE_OPTIONS,
  onSelectTemplate,
  onClearTemplate,
}: PromptComposerProps) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const { sendPrompt, stop } = useChatStreamActions();
  const composerMode = useAppSelector((state) => state.composer.composerMode);
  const chatModelId = useAppSelector((state) => state.composer.chatModelId);
  const activeTool = useAppSelector((state) => state.composer.activeTool);
  const webSearchMode = useAppSelector((state) => state.composer.webSearchMode);
  const attachments = useAppSelector((state) => state.composer.attachments);
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const {
    activeConnectors,
    hasActiveConnectors,
    isImageMode,
    isWebSearchMode: isWebSearchEnabled,
  } = useComposerStatus({ imageMode });
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const activeGem = useAppSelector(selectActiveGem);
  const activeEditTargetImage = useAppSelector((state) =>
    isImageMode ? selectActiveEditTargetImage(state) : null,
  );

  const [isDragging, setIsDragging] = useState(false);
  const [hasDraft, setHasDraft] = useState(() =>
    hasSendablePromptText(store.getState().composer.draft),
  );
  const [isTextMultiline, setIsTextMultiline] = useState(false);
  const [isTallExpanded, setIsTallExpanded] = useState(false);
  const [isTemplateChipMode, setIsTemplateChipMode] = useState(false);

  const selectedTemplateId = selectedTemplate?.id ?? null;
  useEffect(() => {
    setIsTemplateChipMode(Boolean(selectedTemplateId));
  }, [selectedTemplateId]);

  const { message: notice, show: showNotice } = useTransientMessage(2600);
  const composerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputHandleRef = useRef<ComposerTextInputHandle | null>(null);

  const handleFilesSelected = useComposerFileUpload({
    isImageMode,
    onNotice: showNotice,
  });

  const { isListening, toggleDictation } = useSpeechDictation({
    getCurrentValue: useCallback(
      () => inputHandleRef.current?.getValue() ?? "",
      [],
    ),
    onTranscript: useCallback((nextValue: string) => {
      inputHandleRef.current?.setValue(nextValue);
    }, []),
    onUnsupported: showNotice,
  });

  const activeToolMeta = useMemo(
    () =>
      activeTool
        ? (GEMINI_TOOLS.find((tool) => tool.id === activeTool) ?? null)
        : isImageMode
          ? (GEMINI_TOOLS.find((tool) => tool.id === "create-images") ?? null)
          : null,
    [activeTool, isImageMode],
  );

  const showTemplateChips =
    isImageMode &&
    isTemplateChipMode &&
    Boolean(selectedTemplate) &&
    Boolean(onSelectTemplate);
  const showEditTargetChip = isImageMode && Boolean(activeEditTargetImage);
  const showTopToolChip =
    Boolean(activeToolMeta) && !isImageMode && activeTool !== "web-search";
  const hasAttachments = attachments.length > 0;
  const hasUploadingAttachment = useMemo(
    () => attachments.some((att) => att.documentUploadStage === "uploading"),
    [attachments],
  );
  const visibleAttachments = useMemo(
    () =>
      showTemplateChips
        ? attachments.filter(
            (att) => !att.mimeType.startsWith("image/") || !att.previewUrl,
          )
        : attachments,
    [attachments, showTemplateChips],
  );
  const hasChips =
    visibleAttachments.length > 0 ||
    showTopToolChip ||
    Boolean(activeGem) ||
    showEditTargetChip ||
    hasActiveConnectors;

  // Stay in Gemini's crisp 64px single-line pill until multiline input, chips, or tool mode activates.
  const isMultilineLayout =
    isTextMultiline || hasChips || isImageMode || isWebSearchEnabled;

  const handleLineStateChange = useCallback(
    ({
      wantsMultiline,
      canCollapseToSingleLine,
      showExpandToggle,
    }: {
      wantsMultiline: boolean;
      canCollapseToSingleLine: boolean;
      showExpandToggle: boolean;
    }) => {
      setIsTextMultiline((prev) => {
        if (wantsMultiline) return true;
        if (prev && canCollapseToSingleLine) return false;
        return prev;
      });
      if (!showExpandToggle) {
        setIsTallExpanded(false);
      }
    },
    [],
  );

  const handleToggleTallExpanded = useCallback(() => {
    setIsTallExpanded((prev) => !prev);
  }, []);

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

  const submitDraft = useCallback(
    (rawDraft: string) => {
      if (isStreaming) return;
      if (hasUploadingAttachment) {
        showNotice("Waiting for file upload to finish...");
        return;
      }
      const sendable = hasSendablePromptText(rawDraft);
      if (isImageMode ? !sendable : !sendable && !hasAttachments) return;

      inputHandleRef.current?.clear();
      setIsTextMultiline(false);
      setIsTallExpanded(false);
      setIsTemplateChipMode(false);
      if (store.getState().composer.draft) {
        dispatch(setDraft(""));
      }
      onClearTemplate?.();
      void sendPrompt(rawDraft, isImageMode ? "create-images" : undefined);
    },
    [
      dispatch,
      hasAttachments,
      hasUploadingAttachment,
      isImageMode,
      isStreaming,
      onClearTemplate,
      sendPrompt,
      showNotice,
      store,
    ],
  );

  const handleSendButton = useCallback(() => {
    const activePrompt = showTemplateChips
      ? store.getState().composer.draft
      : (inputHandleRef.current?.getValue() ?? "");
    submitDraft(activePrompt);
  }, [showTemplateChips, store, submitDraft]);

  const handleSwitchToFreeform = useCallback(() => {
    setIsTemplateChipMode(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, []);

  const handleStop = useCallback(() => {
    stop();
    dispatch(stopStreamingThunk());
  }, [dispatch, stop]);

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      const files = event.clipboardData?.files;
      if (files && files.length > 0) {
        handleFilesSelected(files);
      }
    },
    [handleFilesSelected],
  );

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      handleFilesSelected(event.dataTransfer.files);
    }
  };

  const handleClearGem = useCallback(() => {
    dispatch(startNewChatThunk());
  }, [dispatch]);

  const handleClearTool = useCallback(() => {
    const active = store.getState().composer.activeTool;
    const stripMention =
      active === "research-paper"
        ? stripResearchPaperMentions
        : active === "developer-search"
          ? stripDeveloperMentions
          : null;
    if (stripMention) {
      const current = inputHandleRef.current?.getValue() ?? "";
      const stripped = stripMention(current);
      if (stripped !== current) {
        inputHandleRef.current?.setValue(stripped);
      }
    }
    dispatch(setActiveTool(null));
  }, [dispatch, store]);

  const handleDisableConnector = useCallback(
    (connectorId: string) => {
      dispatch(disableConnectorId(connectorId));
    },
    [dispatch],
  );

  const handleUnlinkEditImage = useCallback(
    (conversationId: string | null) => {
      dispatch(setUnlinkedEditConversationId(conversationId));
    },
    [dispatch],
  );

  const handleRemoveAttachment = useCallback(
    (attachmentId: string) => {
      dispatch(removeAttachmentThunk(attachmentId));
    },
    [dispatch],
  );

  const isEditingImageContext =
    isImageMode && (hasAttachments || Boolean(activeEditTargetImage));

  const placeholderText = isEditingImageContext
    ? "Describe how to edit or refine this image..."
    : isImageMode
      ? "Describe your image"
      : isWebSearchEnabled
        ? `Search live web (${getWebSearchModeLabel(webSearchMode)})`
        : (activeToolMeta?.placeholder ??
          (activeGem
            ? `Ask ${activeGem.name}...`
            : composerMode === "task"
              ? "Describe a task or workflow..."
              : `Ask ${getChatModelLabel(chatModelId)}`));

  return (
    <div
      ref={composerRef}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "relative w-full rounded-[32px] border transition-[border-color,box-shadow,padding] duration-150 motion-reduce:transition-none",
        isMultilineLayout
          ? "px-4 pb-2.5 pt-3.5 sm:px-4.5 sm:pb-3 sm:pt-3.5"
          : "px-3 py-2.5 sm:px-3 sm:py-3",
        isImageMode
          ? "border-black/8 bg-white/75 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.1)] backdrop-blur-[26px] dark:border-transparent dark:bg-white/10 dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.16)]"
          : "border-gemini-composer-border/75 bg-gemini-composer shadow-gemini-composer dark:border-transparent",
        isDragging && "border-gemini-accent ring-2 ring-gemini-accent/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={
          isImageMode
            ? "image/*"
            : "application/pdf,image/*,.pdf,.csv,.json,text/csv,application/json"
        }
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) {
            handleFilesSelected(event.target.files);
          }
          event.target.value = "";
        }}
      />

      <div
        className="satyaki-composer-grid"
        data-multiline={isMultilineLayout ? "true" : "false"}
      >
        {hasChips ? (
          <ComposerChipsBar
            activeGem={activeGem}
            showTopToolChip={showTopToolChip}
            activeToolMeta={activeToolMeta}
            isImageMode={isImageMode}
            activeConnectors={activeConnectors}
            showEditTargetChip={showEditTargetChip}
            activeEditTargetImage={activeEditTargetImage}
            activeConversationId={activeConversationId}
            attachments={visibleAttachments}
            onClearGem={handleClearGem}
            onClearTool={handleClearTool}
            onDisableConnector={handleDisableConnector}
            onUnlinkEditImage={handleUnlinkEditImage}
            onRemoveAttachment={handleRemoveAttachment}
          />
        ) : null}

        <div className="satyaki-composer-leading flex shrink-0 items-center gap-1.5">
          <UploadToolsMenu
            menuPlacement={menuPlacement}
            imageMode={isImageMode}
            connectorsActive={hasActiveConnectors}
            onTriggerUpload={handleTriggerUpload}
            onAfterSelectTool={handleAfterSelectTool}
          />

          {isImageMode && activeToolMeta ? (
            <>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      onClick={() => {
                        dispatch(setActiveTool(null));
                        if (segment === "image") {
                          router.push(APP_ROUTES.chat);
                        }
                      }}
                      className="group/chip inline-flex h-9 items-center gap-1.5 rounded-full bg-black/8 px-3 text-[14px] font-medium text-gemini-text transition-colors duration-150 hover:bg-black/14 dark:bg-white/12 dark:text-[#e6e6e6] dark:hover:bg-white/18"
                    >
                      {renderGeminiToolIcon(activeToolMeta.id)}
                      <span>Images</span>
                      <span className="inline-flex size-4 items-center justify-center rounded-full bg-gemini-text text-gemini-bg transition-all duration-150 sm:hidden sm:bg-transparent sm:text-current sm:group-hover/chip:inline-flex">
                        <X className="size-3" />
                      </span>
                    </button>
                  }
                />
                <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
                  Create images · FLUX.1 schnell (click to exit)
                </TooltipContent>
              </Tooltip>

              <ImageComposerControls
                menuPlacement={menuPlacement}
                isStreaming={isStreaming}
              />
            </>
          ) : isWebSearchEnabled ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={isStreaming}
                    onClick={handleToggleWebSearch}
                    className="h-8 gap-1.5 rounded-full border border-gemini-accent/40 bg-gemini-surface-active px-2.5 text-xs font-medium text-gemini-surface-active-fg shadow-xs hover:bg-gemini-surface-active disabled:opacity-50"
                  >
                    <Globe className="size-3.5 shrink-0" />
                    <span>Search</span>
                    <X className="size-3 opacity-80" />
                  </Button>
                }
              />
              <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
                Web search enabled (click to disable)
              </TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        {showTemplateChips && selectedTemplate && onSelectTemplate ? (
          <ImageTemplateChipPrompt
            selectedTemplate={selectedTemplate}
            templateOptions={templateOptions}
            attachments={attachments}
            menuPlacement={menuPlacement}
            onTriggerUpload={handleTriggerUpload}
            onRemoveAttachment={handleRemoveAttachment}
            onSelectTemplate={onSelectTemplate}
            onSwitchToFreeform={handleSwitchToFreeform}
          />
        ) : (
          <ComposerTextInput
            inputHandleRef={inputHandleRef}
            textareaRef={textareaRef}
            composerAnchorRef={composerRef}
            menuPlacement={menuPlacement}
            autoFocus={autoFocus}
            focusTrigger={focusTrigger}
            placeholderText={placeholderText}
            isImageMode={isImageMode}
            hasActiveConnectors={hasActiveConnectors}
            hasAttachments={hasAttachments}
            isStreaming={isStreaming}
            isTallExpanded={isTallExpanded}
            onToggleTallExpanded={handleToggleTallExpanded}
            onHasTextChange={setHasDraft}
            onLineStateChange={handleLineStateChange}
            onSend={submitDraft}
            onPaste={handlePaste}
          />
        )}

        <div className="satyaki-composer-trailing flex shrink-0 items-center gap-1">
          <div className="hidden sm:block">
            <ModelPickerMenu
              menuPlacement={menuPlacement}
              imageMode={isImageMode}
              webSearchMode={isWebSearchEnabled}
            />
          </div>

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
            hasDraft={hasDraft || showTemplateChips}
            isImageMode={isImageMode}
            hasAttachments={hasAttachments}
            hasUploadingAttachment={hasUploadingAttachment}
            isStreaming={isStreaming}
            onSend={handleSendButton}
            onStop={handleStop}
          />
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
