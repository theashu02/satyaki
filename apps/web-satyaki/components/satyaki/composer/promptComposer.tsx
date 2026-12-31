"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import { ArrowUp, Maximize2, Mic, Minimize2, Paperclip, X } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Textarea } from "@repo/ui/textarea";
import { cn } from "@repo/ui/utils";
import {
  COMPOSER_ACTIONS_STYLES,
  COMPOSER_CHIPS_STYLES,
  COMPOSER_INPUT_STYLES,
  COMPOSER_LEADING_STYLES,
  COMPOSER_STYLES as s,
} from "@/css/composer.styles";
import { useSendPromptMutation } from "@/hooks/queries/chats";
import { useComposerAttachments } from "@/hooks/useComposerAttachments";
import { useTransientNotice } from "@/hooks/useTransientNotice";
import { getChatModelLabel } from "@/lib/models";
import {
  COMPOSER_FILE_ACCEPT,
  getSatyakiToolMeta,
  resolveComposerPlaceholder,
} from "@/lib/tools";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { ModelPickerMenu } from "../shared/modelPickerMenu";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { renderSatyakiToolIcon, UploadToolsMenu } from "./uploadToolsMenu";
import { Input } from "@repo/ui/input";

const DEFAULT_MAX_HEIGHT_PX = 184;
const EXPANDED_MAX_HEIGHT_PX = 340;
const TALL_THRESHOLD_PX = 96;
const SINGLE_LINE_CHAR_LIMIT = 24;

interface PromptComposerProps {
  menuPlacement?: "up" | "down";
  autoFocus?: boolean;
  className?: string;
}

export function PromptComposer({
  menuPlacement = "up",
  autoFocus = false,
  className,
}: PromptComposerProps) {
  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const composerMode = useWorkspaceStore((state) => state.composerMode);
  const chatModelId = useWorkspaceStore((state) => state.chatModelId);
  const isTemporaryMode = useWorkspaceStore((state) => state.isTemporaryMode);
  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);
  const { mutate: sendPrompt, isPending: isSending } = useSendPromptMutation();

  const { notice, showNotice } = useTransientNotice();
  const isImageMode = activeTool === "create-images";
  const { attachments, appendFiles, removeAttachment, clearAttachments } = useComposerAttachments({
    isImageMode,
    onNotice: showNotice,
  });

  const [value, setValue] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isMultiline, setIsMultiline] = useState(false);
  const [isTallExpanded, setIsTallExpanded] = useState(false);
  const [showExpandToggle, setShowExpandToggle] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resizeFrameRef = useRef<number | null>(null);
  const isMultilineRef = useRef(false);
  const showExpandRef = useRef(false);
  const singleLineHeightRef = useRef<number | null>(null);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
    return () => {
      if (resizeFrameRef.current !== null) cancelAnimationFrame(resizeFrameRef.current);
    };
  }, [autoFocus]);

  useEffect(() => {
    if (resizeFrameRef.current !== null) cancelAnimationFrame(resizeFrameRef.current);
    resizeFrameRef.current = requestAnimationFrame(() => {
      resizeFrameRef.current = null;
      const el = textareaRef.current;
      if (!el) return;

      const maxHeight = isTallExpanded ? EXPANDED_MAX_HEIGHT_PX : DEFAULT_MAX_HEIGHT_PX;
      el.style.height = "auto";
      const scrollHeight = el.scrollHeight;
      el.style.height = `${Math.min(scrollHeight, maxHeight)}px`;

      if (singleLineHeightRef.current === null && !value.includes("\n")) {
        singleLineHeightRef.current = scrollHeight;
      }

      const baseHeight = singleLineHeightRef.current ?? 28;
      const hasNewline = value.includes("\n");
      const overflows = scrollHeight > baseHeight + 8;
      const nextTall = scrollHeight >= TALL_THRESHOLD_PX;

      if (nextTall !== showExpandRef.current) {
        showExpandRef.current = nextTall;
        setShowExpandToggle(nextTall);
      }

      const nextMultiline =
        hasNewline || overflows
          ? true
          : isMultilineRef.current && value.length < SINGLE_LINE_CHAR_LIMIT
            ? false
            : isMultilineRef.current;

      if (nextMultiline !== isMultilineRef.current) {
        isMultilineRef.current = nextMultiline;
        setIsMultiline(nextMultiline);
      }
    });
  }, [value, isTallExpanded]);

  const activeToolMeta = useMemo(() => getSatyakiToolMeta(activeTool), [activeTool]);
  const hasSendableContent = isImageMode
    ? value.trim().length > 0
    : value.trim().length > 0 || attachments.length > 0;
  const isMultilineLayout =
    isMultiline || attachments.length > 0 || Boolean(activeToolMeta) || isTallExpanded;

  const focusInput = useCallback(() => textareaRef.current?.focus(), []);

  const handleSubmit = useCallback(() => {
    const trimmed = value.trim();
    if (!hasSendableContent || isSending) return;

    sendPrompt(
      {
        prompt: trimmed,
        toolId: activeTool,
        mode: composerMode,
        modelId: chatModelId,
        isTemporary: isTemporaryMode,
        files: attachments.map((item) => item.file),
      },
      {
        onSuccess: () => {
          setValue("");
          isMultilineRef.current = false;
          showExpandRef.current = false;
          setIsMultiline(false);
          setIsTallExpanded(false);
          setShowExpandToggle(false);
          clearAttachments();
          textareaRef.current?.focus();
        },
        onError: () => showNotice("Couldn't send message. Please try again."),
      },
    );
  }, [
    activeTool,
    attachments,
    chatModelId,
    clearAttachments,
    composerMode,
    hasSendableContent,
    isSending,
    isTemporaryMode,
    sendPrompt,
    showNotice,
    value,
  ]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) appendFiles(event.target.files);
    event.target.value = "";
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (event.clipboardData.files.length > 0) appendFiles(event.clipboardData.files);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files.length > 0) appendFiles(event.dataTransfer.files);
  };

  const placeholderText = resolveComposerPlaceholder({
    activeToolPlaceholder: activeToolMeta?.placeholder,
    composerMode,
    chatModelLabel: getChatModelLabel(chatModelId),
  });

  return (
    <div
      data-multiline={isMultilineLayout ? "true" : "false"}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        s.root,
        isMultilineLayout ? s.layoutMultiline : s.layoutSingleLine,
        isImageMode ? s.themeImage : s.themeChat,
        isDragging && s.dragging,
        className,
      )}
    >
      <Input
        ref={fileInputRef}
        type="file"
        hidden
        accept={isImageMode ? COMPOSER_FILE_ACCEPT.image : COMPOSER_FILE_ACCEPT.chat}
        multiple
        onChange={handleFileChange}
      />

      {attachments.length > 0 ? (
        <div className={COMPOSER_CHIPS_STYLES.bar}>
          {attachments.map((item) => (
            <Badge key={item.id} variant="outline" className={COMPOSER_CHIPS_STYLES.badge}>
              {item.previewUrl ? (
                <Image
                  src={item.previewUrl}
                  alt={item.file.name}
                  width={16}
                  height={16}
                  unoptimized
                  className={COMPOSER_CHIPS_STYLES.thumb}
                />
              ) : (
                <Paperclip className={COMPOSER_CHIPS_STYLES.paperclip} />
              )}
              <span className={COMPOSER_CHIPS_STYLES.truncate}>{item.file.name}</span>
              <button
                onClick={() => removeAttachment(item.id)}
                className={COMPOSER_CHIPS_STYLES.removeBtn}
              >
                <X className={COMPOSER_CHIPS_STYLES.removeIcon} />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className={COMPOSER_LEADING_STYLES.root}>
        <UploadToolsMenu
          menuPlacement={menuPlacement}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onAfterSelectTool={focusInput}
        />
        {activeToolMeta ? (
          <Button
            variant="ghost"
            onClick={() => {
              setActiveTool(null);
              focusInput();
            }}
            className={COMPOSER_LEADING_STYLES.toolChip}
          >
            {renderSatyakiToolIcon(activeToolMeta.id)}
            <span className={COMPOSER_LEADING_STYLES.chipLabel}>
              {activeToolMeta.chipLabel ?? activeToolMeta.label}
            </span>
            <span className={COMPOSER_LEADING_STYLES.chipRemove}>
              <X className={COMPOSER_LEADING_STYLES.chipRemoveIcon} strokeWidth={2.2} />
            </span>
          </Button>
        ) : null}
      </div>

      <div className={COMPOSER_INPUT_STYLES.root}>
        <Textarea
          ref={textareaRef}
          name="prompt"
          rows={1}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          spellCheck={false}
          placeholder={placeholderText}
          className={cn(
            COMPOSER_INPUT_STYLES.textarea,
            showExpandToggle
              ? COMPOSER_INPUT_STYLES.textareaWithToggle
              : COMPOSER_INPUT_STYLES.textareaDefault,
          )}
        />
        {showExpandToggle ? (
          <TooltipIconButton
            tooltip={isTallExpanded ? "Collapse input" : "Expand input"}
            tooltipSide="top"
            size="icon-xs"
            onClick={() => setIsTallExpanded((prev) => !prev)}
            className={COMPOSER_INPUT_STYLES.expandBtn}
          >
            {isTallExpanded ? (
              <Minimize2 className={COMPOSER_INPUT_STYLES.expandIcon} />
            ) : (
              <Maximize2 className={COMPOSER_INPUT_STYLES.expandIcon} />
            )}
          </TooltipIconButton>
        ) : null}
      </div>

      <div className={COMPOSER_ACTIONS_STYLES.root}>
        {!isImageMode ? (
          <ModelPickerMenu
            menuPlacement={menuPlacement}
            className={COMPOSER_ACTIONS_STYLES.modelPicker}
          />
        ) : null}
        <TooltipIconButton
          tooltip="Voice dictation coming soon"
          tooltipSide={menuPlacement === "up" ? "top" : "bottom"}
          size="icon"
          onClick={() => showNotice("Voice dictation will be connected next.")}
          className={COMPOSER_ACTIONS_STYLES.micBtn}
        >
          <Mic className={COMPOSER_ACTIONS_STYLES.micIcon} />
        </TooltipIconButton>
        {hasSendableContent ? (
          <Button
            size="icon"
            disabled={isSending}
            onClick={handleSubmit}
            className={COMPOSER_ACTIONS_STYLES.sendBtn}
          >
            <ArrowUp className={COMPOSER_ACTIONS_STYLES.sendIcon} />
          </Button>
        ) : null}
      </div>

      {notice ? <div className={s.notice}>{notice}</div> : null}
    </div>
  );
}
