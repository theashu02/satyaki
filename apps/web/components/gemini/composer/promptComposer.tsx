"use client";

import {
  useCallback,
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
import { ModelPickerMenu } from "./modelPickerMenu";
import { renderGeminiToolIcon, UploadToolsMenu } from "./uploadToolsMenu";
import { useComposerFileUpload } from "./useComposerFileUpload";

const ImageComposerControls = dynamic(
  () =>
    import("./imageComposerControls").then((mod) => mod.ImageComposerControls),
  { ssr: false, loading: () => null },
);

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

  const activeToolMeta = activeTool
    ? (GEMINI_TOOLS.find((tool) => tool.id === activeTool) ?? null)
    : isImageMode
      ? (GEMINI_TOOLS.find((tool) => tool.id === "create-images") ?? null)
      : null;

  const showEditTargetChip = isImageMode && Boolean(activeEditTargetImage);
  const showTopToolChip =
    Boolean(activeToolMeta) && !isImageMode && activeTool !== "web-search";
  const hasAttachments = attachments.length > 0;
  const hasUploadingAttachment = attachments.some(
    (att) => att.documentUploadStage === "uploading",
  );
  const hasChips =
    hasAttachments ||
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
      if (store.getState().composer.draft) {
        dispatch(setDraft(""));
      }
      void sendPrompt(rawDraft);
    },
    [
      dispatch,
      hasAttachments,
      hasUploadingAttachment,
      isImageMode,
      isStreaming,
      sendPrompt,
      showNotice,
      store,
    ],
  );

  const handleSendButton = useCallback(() => {
    submitDraft(inputHandleRef.current?.getValue() ?? "");
  }, [submitDraft]);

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
        "relative w-full rounded-[32px] border bg-gemini-composer transition-[border-color,box-shadow,padding] duration-150 motion-reduce:transition-none",
        isMultilineLayout
          ? "px-3.5 pb-2.5 pt-3.5 sm:px-4 sm:pb-3 sm:pt-3"
          : "px-3 py-2.5 sm:px-3 sm:py-3",
        isImageMode
          ? "border-gemini-border/35 bg-gemini-composer/85 shadow-[0_6px_24px_rgba(0,0,0,0.28)] backdrop-blur-xl"
          : "border-gemini-composer-border/75 shadow-gemini-composer dark:border-transparent",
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
            attachments={attachments}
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
            activeConnectorCount={activeConnectors.length}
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
          ) : isWebSearchEnabled ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={isStreaming}
                    aria-pressed
                    aria-label="Disable web search"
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

        <div className="satyaki-composer-trailing flex shrink-0 items-center gap-1">
          <div className="hidden sm:block">
            <ModelPickerMenu
              menuPlacement={menuPlacement}
              imageMode={isImageMode}
              webSearchMode={isWebSearchEnabled}
              connectorsActive={activeConnectors.length > 0}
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
            hasDraft={hasDraft}
            isImageMode={isImageMode}
            hasAttachments={hasAttachments}
            hasUploadingAttachment={hasUploadingAttachment}
            isStreaming={isStreaming}
            onSend={handleSendButton}
            onStop={handleStop}
          />
        </div>
      </div>

      {isImageMode ? (
        <ImageComposerControls
          menuPlacement={menuPlacement}
          isStreaming={isStreaming}
        />
      ) : null}

      {notice ? (
        <div className="mx-2 mt-1.5 rounded-xl bg-gemini-surface px-3 py-1.5 text-xs text-gemini-text-muted">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
