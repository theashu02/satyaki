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
  FileText,
  Globe,
  Maximize2,
  Mic,
  Minimize2,
  Paperclip,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";
import { resolveActiveConnectorIds } from "@/hooks/compareStreamHelpers";
import { useConnectorsListQuery } from "@/hooks/queries/connectors";
import {
  useChatPdfArtifactsQuery,
  useUploadPdfMutation,
} from "@/hooks/queries/pdf";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import { useAutoResizeTextarea } from "@/hooks/useAutoResizeTextarea";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { useTransientMessage } from "@/hooks/useTransientState";
import {
  getArenaModelLabel,
  getWebSearchModeLabel,
} from "@/lib/arena/constants";
import { CONNECTOR_MENTIONS, GEMINI_TOOLS } from "@/lib/gemini/constants";
import { APP_ROUTES } from "@/lib/routes";
import {
  addAttachments,
  disableConnectorId,
  enableConnectorId,
  setActiveTool,
  setDraft,
  setPendingPdfChatId,
  setUnlinkedEditConversationId,
  updateAttachment,
} from "@/store/composerSlice";
import { openPdfViewer } from "@/store/workspaceUiSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import {
  selectActiveEditTargetImage,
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
import { renderProviderIcon } from "./chat/mcpToolCard";
import { PdfAttachmentChip } from "./pdf/pdfAttachmentChip";
import { ConnectorPickerMenu } from "./composer/connectorPickerMenu";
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

const ImageComposerControls = dynamic(
  () =>
    import("./composer/imageComposerControls").then(
      (mod) => mod.ImageComposerControls,
    ),
  { ssr: false, loading: () => null },
);

const EXPANDED_MAX_HEIGHT_PX = 340;
const DEFAULT_MAX_HEIGHT_PX = 184;
const TALL_MULTILINE_THRESHOLD_PX = 96;
const SINGLE_LINE_COLLAPSE_CHAR_LIMIT = 24;

interface ComposerTextInputHandle {
  getValue: () => string;
  setValue: (nextValue: string) => void;
  clear: () => void;
  focus: () => void;
}

const ComposerTextInput = memo(function ComposerTextInput({
  inputHandleRef,
  textareaRef,
  composerAnchorRef,
  menuPlacement,
  autoFocus,
  focusTrigger,
  placeholderText,
  isImageMode,
  hasActiveConnectors,
  hasAttachments,
  isStreaming,
  isTallExpanded,
  onToggleTallExpanded,
  onHasTextChange,
  onLineStateChange,
  onSend,
  onPaste,
}: {
  inputHandleRef: RefObject<ComposerTextInputHandle | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  composerAnchorRef: RefObject<HTMLDivElement | null>;
  menuPlacement: "up" | "down";
  autoFocus: boolean;
  focusTrigger: number;
  placeholderText: string;
  isImageMode: boolean;
  hasActiveConnectors: boolean;
  hasAttachments: boolean;
  isStreaming: boolean;
  isTallExpanded: boolean;
  onToggleTallExpanded: () => void;
  onHasTextChange: (hasText: boolean) => void;
  onLineStateChange: (state: {
    wantsMultiline: boolean;
    canCollapseToSingleLine: boolean;
    showExpandToggle: boolean;
  }) => void;
  onSend: (draftValue: string) => void;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
}) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const draftRevision = useAppSelector((state) => state.composer.draftRevision);

  const [value, setValue] = useState(() => store.getState().composer.draft);
  const [mentionsDismissed, setMentionsDismissed] = useState(false);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);
  const [showExpandToggle, setShowExpandToggle] = useState(false);
  const valueRef = useRef(value);
  const lastRevisionRef = useRef(draftRevision);
  const lastHasTextRef = useRef(value.trim().length > 0);

  const syncHasText = useCallback(
    (nextValue: string) => {
      valueRef.current = nextValue;
      const nextHasText = nextValue.trim().length > 0;
      if (nextHasText !== lastHasTextRef.current) {
        lastHasTextRef.current = nextHasText;
        onHasTextChange(nextHasText);
      }
    },
    [onHasTextChange],
  );

  // Sync one-way when an external action (e.g. template card, edit image prompt, reset) writes to Redux.
  useEffect(() => {
    if (draftRevision !== lastRevisionRef.current) {
      lastRevisionRef.current = draftRevision;
      const externalDraft = store.getState().composer.draft;
      setValue(externalDraft);
      syncHasText(externalDraft);
      if (externalDraft) {
        textareaRef.current?.focus();
      }
    }
  }, [draftRevision, store, syncHasText, textareaRef]);

  useEffect(() => {
    inputHandleRef.current = {
      getValue: () => valueRef.current,
      setValue: (nextValue: string) => {
        setMentionsDismissed(false);
        setValue(nextValue);
        syncHasText(nextValue);
      },
      clear: () => {
        setMentionsDismissed(false);
        setValue("");
        syncHasText("");
      },
      focus: () => {
        textareaRef.current?.focus();
      },
    };
    return () => {
      inputHandleRef.current = null;
    };
  }, [inputHandleRef, syncHasText, textareaRef]);

  const handleLineMetrics = useCallback(
    ({
      height,
      isOverflowingSingleLine,
    }: {
      height: number;
      isOverflowingSingleLine: boolean;
    }) => {
      const current = valueRef.current;
      const hasNewline = current.includes("\n");
      const wantsMultiline = hasNewline || isOverflowingSingleLine;
      const canCollapseToSingleLine =
        !hasNewline &&
        !isOverflowingSingleLine &&
        current.length < SINGLE_LINE_COLLAPSE_CHAR_LIMIT;
      const nextShowExpand = height >= TALL_MULTILINE_THRESHOLD_PX;
      setShowExpandToggle((prev) =>
        prev === nextShowExpand ? prev : nextShowExpand,
      );
      onLineStateChange({
        wantsMultiline,
        canCollapseToSingleLine,
        showExpandToggle: nextShowExpand,
      });
    },
    [onLineStateChange],
  );

  const { textareaRef: boundRef } = useAutoResizeTextarea(value, textareaRef, {
    maxHeight: isTallExpanded ? EXPANDED_MAX_HEIGHT_PX : DEFAULT_MAX_HEIGHT_PX,
    onLineMetrics: handleLineMetrics,
  });

  useEffect(() => {
    if (autoFocus || focusTrigger > 0) {
      boundRef.current?.focus();
    }
  }, [autoFocus, focusTrigger, boundRef]);

  const { data: liveConnectors = [] } = useConnectorsListQuery();

  const filteredMentions = useMemo(() => {
    if (!value.includes("@")) return [];
    const match = /(?:^|\s)@([a-zA-Z0-9 _-]{0,24})$/.exec(value);
    const mentionQuery = match?.[1]?.toLowerCase() ?? null;
    if (mentionQuery === null || mentionsDismissed) return [];

    const normalizedQuery = mentionQuery.replace(/\s+/g, "");

    const mcpOptions: GeminiMentionOption[] = liveConnectors
      .filter((conn) => conn.enabled && conn.status !== "disconnected")
      .map((conn) => ({
        id: `mcp-${conn.id}`,
        label: conn.name,
        token: `@${conn.name}`,
        category: "Connector",
        description: `Connected MCP server with ${conn.toolCount} tool${conn.toolCount === 1 ? "" : "s"}`,
        connectorId: conn.id,
        providerId: conn.providerId,
      }));

    const baseMentions = hasActiveConnectors
      ? CONNECTOR_MENTIONS.filter((item) => item.toolId !== "web-search")
      : CONNECTOR_MENTIONS;

    return [...mcpOptions, ...baseMentions].filter((item) => {
      const labelLower = item.label.toLowerCase();
      const labelCompact = labelLower.replace(/\s+/g, "");
      const categoryLower = item.category.toLowerCase();
      return (
        labelLower.includes(mentionQuery) ||
        labelCompact.includes(normalizedQuery) ||
        categoryLower.includes(mentionQuery)
      );
    });
  }, [hasActiveConnectors, liveConnectors, mentionsDismissed, value]);

  const canSend =
    (isImageMode
      ? value.trim().length > 0
      : value.trim().length > 0 || hasAttachments) && !isStreaming;

  const handleTextChange = (nextValue: string) => {
    setMentionsDismissed(false);
    setActiveMentionIndex(0);
    setValue(nextValue);
    syncHasText(nextValue);
  };

  const insertMention = useCallback(
    (mention: GeminiMentionOption) => {
      const replaced = valueRef.current.replace(
        /(?:^|\s)@[a-zA-Z0-9 _-]{0,24}$/,
        (full) => `${full.startsWith(" ") ? " " : ""}${mention.token} `,
      );
      setMentionsDismissed(true);
      setActiveMentionIndex(0);
      setValue(replaced);
      syncHasText(replaced);
      if (mention.toolId) {
        if (mention.toolId === "web-search" && hasActiveConnectors) {
          boundRef.current?.focus();
          return;
        }
        dispatch(setActiveTool(mention.toolId));
      }
      if (mention.connectorId) {
        dispatch(enableConnectorId(mention.connectorId));
      }
      boundRef.current?.focus();
    },
    [boundRef, dispatch, hasActiveConnectors, syncHasText],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (filteredMentions.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveMentionIndex((prev) => (prev + 1) % filteredMentions.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveMentionIndex(
          (prev) =>
            (prev - 1 + filteredMentions.length) % filteredMentions.length,
        );
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMentionsDismissed(true);
        return;
      }
      if (
        (event.key === "Enter" || event.key === "Tab") &&
        !event.shiftKey &&
        !event.nativeEvent.isComposing
      ) {
        const chosen =
          filteredMentions[
            Math.min(activeMentionIndex, filteredMentions.length - 1)
          ];
        if (chosen) {
          event.preventDefault();
          insertMention(chosen);
          return;
        }
      }
    }

    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (canSend) {
        onSend(valueRef.current);
      }
    }
  };

  return (
    <div className="satyaki-composer-text relative flex min-w-0 items-start">
      {filteredMentions.length > 0 ? (
        <MentionsPopover
          items={filteredMentions}
          anchorRef={composerAnchorRef}
          placement={menuPlacement}
          activeIndex={activeMentionIndex}
          onActiveIndexChange={setActiveMentionIndex}
          onSelect={insertMention}
          onDismiss={() => setMentionsDismissed(true)}
        />
      ) : null}

      <textarea
        ref={boundRef}
        rows={1}
        value={value}
        onChange={(event) => handleTextChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={onPaste}
        placeholder={placeholderText}
        aria-label="Enter a prompt for Satyaki"
        className={cn(
          "no-scrollbar block min-h-7 w-full resize-none border-0 bg-transparent py-0.5 text-[15.5px] leading-6 text-gemini-text placeholder:truncate placeholder:text-gemini-text-subtle focus:outline-none sm:text-[16px]",
          showExpandToggle ? "pr-8" : "pr-1",
        )}
      />

      {showExpandToggle ? (
        <TooltipIconButton
          tooltip={isTallExpanded ? "Collapse input" : "Expand input"}
          tooltipSide="top"
          size="icon-xs"
          onClick={onToggleTallExpanded}
          aria-label={isTallExpanded ? "Collapse input" : "Expand input"}
          className="absolute right-0 top-0 size-7 rounded-full text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
        >
          {isTallExpanded ? (
            <Minimize2 className="size-3.5" />
          ) : (
            <Maximize2 className="size-3.5" />
          )}
        </TooltipIconButton>
      ) : null}
    </div>
  );
});

const ComposerSendAction = memo(function ComposerSendAction({
  hasDraft,
  isImageMode,
  hasAttachments,
  isStreaming,
  onSend,
  onStop,
}: {
  hasDraft: boolean;
  isImageMode: boolean;
  hasAttachments: boolean;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
}) {
  const canSend =
    (isImageMode ? hasDraft : hasDraft || hasAttachments) && !isStreaming;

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
      className="size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg transition-transform duration-150 hover:bg-gemini-accent/90 active:scale-95"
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
  const enabledConnectorIds = useAppSelector(
    (state) => state.composer.enabledConnectorIds,
  );
  const excludedConnectorIds = useAppSelector(
    (state) => state.composer.excludedConnectorIds,
  );
  const { data: configuredConnectors = [] } = useConnectorsListQuery();
  const activeConnectors = useMemo(() => {
    const activeSet = new Set(
      resolveActiveConnectorIds(
        configuredConnectors,
        excludedConnectorIds,
        enabledConnectorIds,
      ),
    );
    return configuredConnectors.filter(
      (conn) =>
        conn.enabled &&
        conn.status !== "disconnected" &&
        activeSet.has(conn.id),
    );
  }, [configuredConnectors, enabledConnectorIds, excludedConnectorIds]);
  const attachments = useAppSelector((state) => state.composer.attachments);
  const pendingPdfChatId = useAppSelector(
    (state) => state.composer.pendingPdfChatId,
  );
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const isImageMode = imageMode ?? storeIsImageMode;
  const pdfChatId = activeConversationId ?? pendingPdfChatId;
  const { mutateAsync: uploadPdfAsync } = useUploadPdfMutation();
  const { data: chatPdfArtifacts = [] } = useChatPdfArtifactsQuery(
    activeConversationId,
    !isImageMode && Boolean(activeConversationId),
  );
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const activeGem = useAppSelector(selectActiveGem);
  const activeEditTargetImage = useAppSelector(selectActiveEditTargetImage);

  const [isDragging, setIsDragging] = useState(false);
  const [hasDraft, setHasDraft] = useState(
    () => store.getState().composer.draft.trim().length > 0,
  );
  const [isTextMultiline, setIsTextMultiline] = useState(false);
  const [isTallExpanded, setIsTallExpanded] = useState(false);

  const { message: notice, show: showNotice } = useTransientMessage(2600);
  const composerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputHandleRef = useRef<ComposerTextInputHandle | null>(null);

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
    ? GEMINI_TOOLS.find((tool) => tool.id === activeTool)
    : isImageMode
      ? GEMINI_TOOLS.find((tool) => tool.id === "create-images")
      : null;

  const hasActiveConnectors = !isImageMode && activeConnectors.length > 0;
  const showEditTargetChip = isImageMode && Boolean(activeEditTargetImage);
  const isWebSearchEnabled =
    !isImageMode && !hasActiveConnectors && activeTool === "web-search";
  const showTopToolChip =
    Boolean(activeToolMeta) && !isImageMode && activeTool !== "web-search";
  const hasAttachments = attachments.length > 0;
  const hasChips =
    hasAttachments ||
    showTopToolChip ||
    Boolean(activeGem) ||
    showEditTargetChip ||
    (!isImageMode && activeConnectors.length > 0) ||
    (!isImageMode && chatPdfArtifacts.length > 0);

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
      const trimmed = rawDraft.trim();
      if (isImageMode ? !trimmed : !trimmed && !hasAttachments) return;

      inputHandleRef.current?.clear();
      setIsTextMultiline(false);
      setIsTallExpanded(false);
      if (store.getState().composer.draft) {
        dispatch(setDraft(""));
      }
      void sendPrompt(rawDraft);
    },
    [dispatch, hasAttachments, isImageMode, isStreaming, sendPrompt, store],
  );

  const handleSendButton = useCallback(() => {
    submitDraft(inputHandleRef.current?.getValue() ?? "");
  }, [submitDraft]);

  const handleStop = useCallback(() => {
    stop();
    dispatch(stopStreamingThunk());
  }, [dispatch, stop]);

  const handleFilesSelected = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const pdfFiles: File[] = [];
      const otherFiles: File[] = [];

      for (const file of list) {
        const isPdf =
          !isImageMode &&
          (file.type === "application/pdf" ||
            file.name.toLowerCase().endsWith(".pdf"));
        if (isPdf) {
          pdfFiles.push(file);
        } else {
          otherFiles.push(file);
        }
      }

      if (otherFiles.length > 0) {
        const dt = new DataTransfer();
        for (const f of otherFiles) dt.items.add(f);
        dispatch(addAttachmentsThunk(dt.files));
      }

      if (pdfFiles.length > 0) {
        let targetChatId =
          store.getState().workspaceUi.activeConversationId ??
          store.getState().composer.pendingPdfChatId;
        if (!targetChatId) {
          targetChatId = createEntityId("conv");
          dispatch(setPendingPdfChatId(targetChatId));
        }

        for (const file of pdfFiles) {
          const attId = createEntityId("pdfatt");
          const requestId = createEntityId("pdfup");
          dispatch(
            addAttachments([
              {
                id: attId,
                name: file.name,
                size: file.size,
                mimeType: "application/pdf",
                pdfStage: "queued",
              },
            ]),
          );

          void uploadPdfAsync({
            chatId: targetChatId,
            file,
            requestId,
          })
            .then((res) => {
              dispatch(
                updateAttachment({
                  id: attId,
                  patch: {
                    pdfJobId: res.jobId,
                    pdfArtifactId: res.artifactId,
                    pdfStage: res.status,
                  },
                }),
              );
            })
            .catch((err) => {
              const message =
                err instanceof Error ? err.message : "PDF upload failed.";
              dispatch(
                updateAttachment({
                  id: attId,
                  patch: {
                    pdfStage: "failed",
                    pdfError: message,
                  },
                }),
              );
              showNotice(message);
            });
        }
      }
    },
    [dispatch, isImageMode, showNotice, store, uploadPdfAsync],
  );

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

  const isEditingImageContext =
    isImageMode && (hasAttachments || Boolean(activeEditTargetImage));

  const placeholderText = isEditingImageContext
    ? "Describe how to edit or refine this image..."
    : isImageMode
      ? "Describe your image"
      : isWebSearchEnabled
        ? `Search live web (${getWebSearchModeLabel(webSearchMode)})`
        : activeToolMeta?.placeholder ??
          (activeGem
            ? `Ask ${activeGem.name}...`
            : composerMode === "task"
              ? "Describe a task or workflow..."
              : responseMode === "single" || activeConnectors.length > 0
                ? `Ask ${getArenaModelLabel(singleModelId)}`
                : "Ask Satyaki");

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
          ? "px-3.5 pb-2.5 pt-3.5 sm:px-4 sm:pb-3 sm:pt-4"
          : "px-3 py-2.5 sm:px-3.5 sm:py-3",
        isImageMode
          ? "border-gemini-border/35 bg-gemini-composer/85 shadow-[0_6px_24px_rgba(0,0,0,0.28)] backdrop-blur-xl"
          : "border-gemini-composer-border/75 shadow-gemini-composer dark:border-transparent",
        isDragging && "border-gemini-accent ring-2 ring-gemini-accent/25",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={isImageMode ? "image/*" : "application/pdf,image/*,.pdf"}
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
          <div className="satyaki-composer-chips no-scrollbar flex w-full flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1">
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

            {!isImageMode
              ? activeConnectors.map((connector) => (
                  <Badge
                    key={connector.id}
                    variant="secondary"
                    className="h-7 shrink-0 gap-1.5 border border-gemini-accent/30 bg-gemini-surface px-2.5 text-xs font-medium text-gemini-text"
                  >
                    <span className="text-gemini-accent">
                      {renderProviderIcon(connector.providerId, "size-3.5")}
                    </span>
                    <span className="max-w-36 truncate">{connector.name}</span>
                    <button
                      type="button"
                      onClick={() => dispatch(disableConnectorId(connector.id))}
                      aria-label={`Disable ${connector.name} connector`}
                      className="rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))
              : null}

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

            {!isImageMode &&
              activeConversationId &&
              chatPdfArtifacts.map((pdf) => (
                <button
                  key={pdf.id}
                  type="button"
                  onClick={() =>
                    dispatch(
                      openPdfViewer({
                        chatId: activeConversationId,
                        artifactId: pdf.id,
                        version: pdf.latestVersion,
                      }),
                    )
                  }
                  className="inline-flex h-7 max-w-52 shrink-0 items-center gap-1.5 rounded-full border border-gemini-border bg-gemini-surface px-2.5 text-xs font-medium text-gemini-text transition-colors hover:bg-gemini-surface-hover"
                >
                  <FileText className="size-3.5 shrink-0 text-gemini-accent" />
                  <span className="truncate">{pdf.title}</span>
                  <span className="shrink-0 text-[10px] text-gemini-text-subtle">
                    v{pdf.latestVersion}
                  </span>
                </button>
              ))}

            {attachments.map((file) =>
              file.mimeType === "application/pdf" || file.pdfJobId ? (
                <PdfAttachmentChip
                  key={file.id}
                  file={file}
                  chatId={pdfChatId}
                  onRemove={(id) => dispatch(removeAttachmentThunk(id))}
                />
              ) : (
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
              ),
            )}
          </div>
        ) : null}

        <div className="satyaki-composer-leading flex shrink-0 items-center gap-1.5">
          <UploadToolsMenu
            menuPlacement={menuPlacement}
            imageMode={isImageMode}
            connectorsActive={hasActiveConnectors}
            onTriggerUpload={handleTriggerUpload}
            onAfterSelectTool={handleAfterSelectTool}
          />

          {!isImageMode ? (
            <ConnectorPickerMenu
              menuPlacement={menuPlacement}
              disabled={isStreaming}
            />
          ) : null}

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
