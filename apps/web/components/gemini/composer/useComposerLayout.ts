"use client";

import { useCallback, useEffect, useState } from "react";

export function useComposerLayout(params: {
  selectedTemplateId: string | null;
  hasTemplateHandler: boolean;
  isImageMode: boolean;
  hasChips: boolean;
  hasActiveTool: boolean;
}) {
  const {
    selectedTemplateId,
    hasTemplateHandler,
    isImageMode,
    hasChips,
    hasActiveTool,
  } = params;

  const [isTextMultiline, setIsTextMultiline] = useState(false);
  const [isTallExpanded, setIsTallExpanded] = useState(false);
  const [isTemplateChipMode, setIsTemplateChipMode] = useState(false);

  useEffect(() => {
    setIsTemplateChipMode(Boolean(selectedTemplateId));
  }, [selectedTemplateId]);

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

  const exitTemplateChipMode = useCallback(() => {
    setIsTemplateChipMode(false);
  }, []);

  const resetLayout = useCallback(() => {
    setIsTextMultiline(false);
    setIsTallExpanded(false);
    setIsTemplateChipMode(false);
  }, []);

  const showTemplateChips =
    isImageMode &&
    isTemplateChipMode &&
    Boolean(selectedTemplateId) &&
    hasTemplateHandler;

  // Stay in Gemini's crisp 64px single-line pill until multiline input, chips, or tool mode activates.
  const isMultilineLayout =
    isTextMultiline || hasChips || isImageMode || hasActiveTool;

  return {
    isTallExpanded,
    showTemplateChips,
    isMultilineLayout,
    handleLineStateChange,
    handleToggleTallExpanded,
    exitTemplateChipMode,
    resetLayout,
  };
}
