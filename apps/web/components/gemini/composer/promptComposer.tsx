"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Input } from "@repo/ui/input";
import { Toast } from "@repo/ui/toast";
import { cn } from "@repo/ui/utils";
import { hasSendablePromptText } from "@/common";
import type { ImageInspirationCard } from "@satyaki/types/image-templates";
import { useComposerStatus, useTransientMessage } from "@/hooks";
import {
  selectComposerPlaceholderFields,
  selectHasActiveEditTargetImage,
  selectHasActiveGem,
  selectHasComposerAttachments,
  selectHasNonImageComposerAttachments,
  selectIsActiveKnowledgeBaseConversation,
} from "@/store";
import { KnowledgeBaseComposerControls } from "../knowledge-base";
import { useAppSelector, useAppStore } from "@/store/hooks";
import { ComposerActions } from "./composerActions";
import { COMPOSER_STYLES as s } from "@/css/composer.styles";
import { ComposerChipsSlot } from "./composerChipsSlot";
import { ComposerDictationInput } from "./composerDictationInput";
import { ComposerTemplatePromptSlot } from "./composerTemplatePromptSlot";
import type { ComposerTextInputHandle } from "./composerTextInput";
import { ComposerToolControls } from "./composerToolControls";
import {
  COMPOSER_FILE_ACCEPT,
  getComposerToolMeta,
  resolveComposerPlaceholder,
  resolveComposerToolId,
} from "@/common/utils/composerUtils";
import { useComposerDictation } from "@/hooks/composerHooks/useComposerDictation";
import { useComposerDropzone } from "@/hooks/composerHooks/useComposerDropzone";
import { useComposerFileUpload } from "@/hooks/composerHooks/useComposerFileUpload";
import { useComposerLayout } from "@/hooks/composerHooks/useComposerLayout";
import { useComposerStreaming } from "@/hooks/composerHooks/useComposerStreaming";
import { useComposerSubmit } from "@/hooks/composerHooks/useComposerSubmit";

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
  const store = useAppStore();
  const isStreaming = useComposerStreaming();
  const activeConversationId = useAppSelector((state) => state.workspaceUi.activeConversationId);
  const {
    activeTool,
    activeConnectors,
    hasActiveConnectors,
    isImageMode,
    isWebSearchMode: isWebSearchEnabled,
  } = useComposerStatus({ imageMode });

  const isKnowledgeBaseChat = useAppSelector(
    selectIsActiveKnowledgeBaseConversation,
  );
  const hasAttachments = useAppSelector(selectHasComposerAttachments);
  const hasNonImageAttachments = useAppSelector(selectHasNonImageComposerAttachments);
  const hasActiveGem = useAppSelector(selectHasActiveGem);
  const hasEditTargetImage = useAppSelector((state) =>
    isImageMode ? selectHasActiveEditTargetImage(state) : false,
  );
  const placeholderFields = useAppSelector(selectComposerPlaceholderFields);

  const [hasDraft, setHasDraft] = useState(() =>
    hasSendablePromptText(store.getState().composer.draft),
  );
  const { message: notice, show: showNotice } = useTransientMessage(2600);

  const composerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputHandleRef = useRef<ComposerTextInputHandle | null>(null);

  const resolvedToolId = resolveComposerToolId({
    activeTool,
    isImageMode,
    isWebSearchEnabled,
  });
  const activeToolMeta = useMemo(() => getComposerToolMeta(resolvedToolId), [resolvedToolId]);

  const hasChips = hasAttachments || hasActiveGem || hasEditTargetImage || hasActiveConnectors;

  const {
    isTallExpanded,
    showTemplateChips,
    isMultilineLayout,
    handleLineStateChange,
    handleToggleTallExpanded,
    exitTemplateChipMode,
    resetLayout,
  } = useComposerLayout({
    selectedTemplateId: selectedTemplate?.id ?? null,
    hasTemplateHandler: Boolean(onSelectTemplate),
    isImageMode,
    hasChips,
    hasActiveTool: Boolean(activeToolMeta) || isKnowledgeBaseChat,
  });

  const handleFilesSelected = useComposerFileUpload({
    isImageMode,
    onNotice: showNotice,
  });
  const {
    isDragging,
    fileInputRef,
    triggerFileUpload,
    handleFileInputChange,
    handlePaste,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useComposerDropzone(handleFilesSelected);

  const {
    phase: dictationPhase,
    isListening,
    subscribeSpeechLevel,
    toggleDictation,
    cancelDictation,
    hasDictationDraft,
    getDictationTranscript,
    speechToast,
    clearSpeechToast,
    focusInputNextFrame,
  } = useComposerDictation({
    inputHandleRef,
    textareaRef,
    activeConversationId,
    isImageMode,
    isStreaming,
    onStart: exitTemplateChipMode,
  });

  const { submitDraft, handleSendButton, handleStop, handleClearTool } = useComposerSubmit({
    inputHandleRef,
    isImageMode,
    isStreaming,
    showTemplateChips,
    getDictationTranscript,
    cancelDictation,
    resetLayout,
    onNotice: showNotice,
    onClearTemplate,
  });

  const handleAfterSelectTool = useCallback(() => {
    textareaRef.current?.focus();
  }, []);

  const handleSwitchToFreeform = useCallback(() => {
    exitTemplateChipMode();
    focusInputNextFrame();
  }, [exitTemplateChipMode, focusInputNextFrame]);

  const placeholderText = resolveComposerPlaceholder({
    isImageMode,
    hasAttachments,
    hasEditTargetImage,
    isWebSearchEnabled,
    webSearchMode: placeholderFields.webSearchMode,
    activeToolPlaceholder: activeToolMeta?.placeholder,
    activeGemName: placeholderFields.activeGemName,
    composerMode: placeholderFields.composerMode,
    chatModelId: placeholderFields.chatModelId,
  });

  const showChipsBar =
    hasActiveGem ||
    hasEditTargetImage ||
    hasActiveConnectors ||
    (showTemplateChips ? hasNonImageAttachments : hasAttachments);

  const layoutClasses = isMultilineLayout ? s.layoutMultiline : s.layoutSingleLine;

  const themeClasses = isImageMode ? s.themeImage : s.themeChat;

  return (
    <div
      ref={composerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(s.root, layoutClasses, themeClasses, isDragging && s.dragging)}
    >
      <Input
        ref={fileInputRef}
        type="file"
        accept={isImageMode ? COMPOSER_FILE_ACCEPT.image : COMPOSER_FILE_ACCEPT.chat}
        multiple
        className={s.hiddenInput}
        onChange={handleFileInputChange}
      />

      <div className={s.grid} data-multiline={isMultilineLayout ? "true" : "false"}>
        {showChipsBar ? (
          <ComposerChipsSlot
            isImageMode={isImageMode}
            showTemplateChips={showTemplateChips}
            activeConnectors={activeConnectors}
          />
        ) : null}

        <ComposerToolControls
          menuPlacement={menuPlacement}
          isImageMode={isImageMode}
          hasActiveConnectors={hasActiveConnectors}
          isStreaming={isStreaming}
          activeToolMeta={activeToolMeta}
          onTriggerUpload={triggerFileUpload}
          onAfterSelectTool={handleAfterSelectTool}
          onClearTool={handleClearTool}
        >
          {isKnowledgeBaseChat ? (
            <KnowledgeBaseComposerControls menuPlacement={menuPlacement} />
          ) : null}
        </ComposerToolControls>

        {showTemplateChips && selectedTemplate && onSelectTemplate ? (
          <ComposerTemplatePromptSlot
            selectedTemplate={selectedTemplate}
            templateOptions={templateOptions}
            menuPlacement={menuPlacement}
            onTriggerUpload={triggerFileUpload}
            onSelectTemplate={onSelectTemplate}
            onSwitchToFreeform={handleSwitchToFreeform}
          />
        ) : (
          <ComposerDictationInput
            isListening={isListening}
            subscribeSpeechLevel={subscribeSpeechLevel}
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

        <ComposerActions
          menuPlacement={menuPlacement}
          isWebSearchEnabled={isWebSearchEnabled}
          dictationPhase={dictationPhase}
          hasDraft={hasDraft || showTemplateChips || (isListening && hasDictationDraft)}
          isImageMode={isImageMode}
          isStreaming={isStreaming}
          onToggleDictation={toggleDictation}
          onSend={handleSendButton}
          onStop={handleStop}
        />
      </div>

      {notice ? <div className={s.notice}>{notice}</div> : null}

      <Toast open={Boolean(speechToast)} variant="warning" onDismiss={clearSpeechToast}>
        {speechToast}
      </Toast>
    </div>
  );
}
