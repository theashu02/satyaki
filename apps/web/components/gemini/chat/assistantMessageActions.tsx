"use client";

import { memo } from "react";
import {
  Check,
  Copy,
  MoreVertical,
  PanelRightOpen,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import type { ResponseRewriteStyle } from "@/common";
import { useClipboardCopy, useSpeechSynthesis } from "@/hooks";
import {
  rewriteAssistantMessageContent,
  toggleMessageFeedback,
} from "@/store";
import { useAppDispatch } from "@/store/hooks";
import { ASSISTANT_ACTIONS_STYLES as s } from "@/css/chat.styles";
import { TooltipIconButton } from "../shared/tooltipIconButton";

const REWRITE_OPTIONS: ReadonlyArray<{
  style: ResponseRewriteStyle;
  label: string;
}> = [
  { style: "shorter", label: "Shorter" },
  { style: "longer", label: "Longer" },
  { style: "simpler", label: "Simpler" },
  { style: "professional", label: "More professional" },
];

interface AssistantMessageActionsProps {
  conversationId: string | null;
  messageId: string;
  content: string;
  feedback: "up" | "down" | null | undefined;
  onRedo: () => void;
  onOpenCanvas: (code: string, language: string) => void;
}

export const AssistantMessageActions = memo(function AssistantMessageActions({
  conversationId,
  messageId,
  content,
  feedback,
  onRedo,
  onOpenCanvas,
}: AssistantMessageActionsProps) {
  const dispatch = useAppDispatch();
  const { copied, copyText } = useClipboardCopy(1800);
  const { isSpeaking, toggleSpeak } = useSpeechSynthesis();

  const handleFeedback = (direction: "up" | "down") => {
    if (!conversationId) return;
    dispatch(
      toggleMessageFeedback({
        conversationId,
        messageId,
        feedback: direction,
      }),
    );
  };

  return (
    <div className={s.root}>
      <TooltipIconButton
        tooltip="Good response"
        size="icon-sm"
        onClick={() => handleFeedback("up")}
        aria-label="Good response"
        className={cn(s.btn, feedback === "up" && s.btnActive)}
      >
        <ThumbsUp className={s.icon} />
      </TooltipIconButton>

      <TooltipIconButton
        tooltip="Bad response"
        size="icon-sm"
        onClick={() => handleFeedback("down")}
        aria-label="Bad response"
        className={cn(s.btn, feedback === "down" && s.btnDown)}
      >
        <ThumbsDown className={s.icon} />
      </TooltipIconButton>

      <TooltipIconButton
        tooltip="Redo"
        size="icon-sm"
        onClick={onRedo}
        aria-label="Redo response"
        className={s.btn}
      >
        <RotateCw className={s.icon} />
      </TooltipIconButton>

      {content ? (
        <TooltipIconButton
          tooltip="Open response in Canvas"
          size="icon-sm"
          onClick={() => onOpenCanvas(content, "markdown")}
          aria-label="Open response in Canvas"
          className={s.btn}
        >
          <PanelRightOpen className={s.icon} />
        </TooltipIconButton>
      ) : null}

      {content ? (
        <>
          <TooltipIconButton
            tooltip={copied ? "Copied" : "Copy"}
            size="icon-sm"
            onClick={() => void copyText(content)}
            aria-label="Copy response"
            className={s.btn}
          >
            {copied ? (
              <Check className={s.copiedIcon} />
            ) : (
              <Copy className={s.icon} />
            )}
          </TooltipIconButton>

          <TooltipIconButton
            tooltip={isSpeaking ? "Stop" : "Listen"}
            size="icon-sm"
            onClick={() => toggleSpeak(content)}
            aria-label={isSpeaking ? "Stop listening" : "Listen"}
            className={cn(s.btn, isSpeaking && s.btnActive)}
          >
            {isSpeaking ? (
              <VolumeX className={s.icon} />
            ) : (
              <Volume2 className={s.icon} />
            )}
          </TooltipIconButton>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="More response actions"
                  className={s.btn}
                >
                  <MoreVertical className={s.icon} />
                </Button>
              }
            />
            <DropdownMenuContent side="top" align="start" className={s.menuContent}>
              <DropdownMenuGroup>
                <DropdownMenuLabel className={s.menuLabel}>
                  Modify response
                </DropdownMenuLabel>
                {REWRITE_OPTIONS.map(({ style, label }) => (
                  <DropdownMenuItem
                    key={style}
                    onClick={() => {
                      if (!conversationId) return;
                      dispatch(
                        rewriteAssistantMessageContent({
                          conversationId,
                          messageId,
                          style,
                        }),
                      );
                    }}
                    className={s.menuItem}
                  >
                    {label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : null}
    </div>
  );
});
