"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import dynamic from "next/dynamic";
import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@repo/ui/utils";
import { CONNECTOR_MENTIONS } from "@/common/config/tools";
import { useAutoResizeTextarea } from "@/common/hooks/useAutoResizeTextarea";
import type { GeminiMentionOption } from "@/common/types";
import { useConnectorsListQuery } from "@/hooks/queries/connectors";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { enableConnectorId, setActiveTool } from "@/store/slices/composerSlice";
import { TooltipIconButton } from "../shared/tooltipIconButton";

const MentionsPopover = dynamic(
  () => import("./mentionsPopover").then((mod) => mod.MentionsPopover),
  { ssr: false, loading: () => null },
);

const EXPANDED_MAX_HEIGHT_PX = 340;
const DEFAULT_MAX_HEIGHT_PX = 184;
const TALL_MULTILINE_THRESHOLD_PX = 96;
const SINGLE_LINE_COLLAPSE_CHAR_LIMIT = 24;

export interface ComposerTextInputHandle {
  getValue: () => string;
  setValue: (nextValue: string) => void;
  clear: () => void;
  focus: () => void;
}

interface ComposerTextInputProps {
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
}

export const ComposerTextInput = memo(function ComposerTextInput({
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
}: ComposerTextInputProps) {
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
