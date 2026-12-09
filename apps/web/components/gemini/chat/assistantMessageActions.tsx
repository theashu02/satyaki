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
import { useClipboardCopy } from "@/hooks/useClipboardCopy";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import type { ResponseRewriteStyle } from "@/lib/gemini/response-engine";
import {
  rewriteAssistantMessageContent,
  toggleMessageFeedback,
} from "@/store/conversationsSlice";
import { useAppDispatch } from "@/store/hooks";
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
  isArena: boolean;
  isImageMessage: boolean;
  onRedo: () => void;
  onOpenCanvas: (code: string, language: string) => void;
}

export const AssistantMessageActions = memo(function AssistantMessageActions({
  conversationId,
  messageId,
  content,
  feedback,
  isArena,
  isImageMessage,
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
    <div
      className={cn(
        "mt-2.5 flex items-center gap-0.5 text-gemini-text-muted",
        isImageMessage && "mx-auto w-full max-w-lg",
      )}
    >
      <TooltipIconButton
        tooltip="Good response"
        size="icon-sm"
        onClick={() => handleFeedback("up")}
        aria-label="Good response"
        className={cn(
          "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
          feedback === "up" && "text-gemini-accent",
        )}
      >
        <ThumbsUp className="size-4" />
      </TooltipIconButton>

      <TooltipIconButton
        tooltip="Bad response"
        size="icon-sm"
        onClick={() => handleFeedback("down")}
        aria-label="Bad response"
        className={cn(
          "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
          feedback === "down" && "text-destructive",
        )}
      >
        <ThumbsDown className="size-4" />
      </TooltipIconButton>

      <TooltipIconButton
        tooltip="Redo"
        size="icon-sm"
        onClick={onRedo}
        aria-label="Redo response"
        className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
      >
        <RotateCw className="size-4" />
      </TooltipIconButton>

      {!isArena && content ? (
        <TooltipIconButton
          tooltip="Open response in Canvas"
          size="icon-sm"
          onClick={() => onOpenCanvas(content, "markdown")}
          aria-label="Open response in Canvas"
          className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
        >
          <PanelRightOpen className="size-4" />
        </TooltipIconButton>
      ) : null}

      {content ? (
        <>
          <TooltipIconButton
            tooltip={copied ? "Copied" : "Copy"}
            size="icon-sm"
            onClick={() => void copyText(content)}
            aria-label="Copy response"
            className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            {copied ? (
              <Check className="size-4 text-gemini-success" />
            ) : (
              <Copy className="size-4" />
            )}
          </TooltipIconButton>

          <TooltipIconButton
            tooltip={isSpeaking ? "Stop" : "Listen"}
            size="icon-sm"
            onClick={() => toggleSpeak(content)}
            aria-label={isSpeaking ? "Stop listening" : "Listen"}
            className={cn(
              "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
              isSpeaking && "text-gemini-accent",
            )}
          >
            {isSpeaking ? (
              <VolumeX className="size-4" />
            ) : (
              <Volume2 className="size-4" />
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
                  className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <MoreVertical className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent
              side="top"
              align="start"
              className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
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
                    className="rounded-xl px-3 py-2 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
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
