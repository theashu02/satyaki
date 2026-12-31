"use client";

import { BookOpen, LayoutGrid, MessageCircleDashed, User, X, type LucideIcon } from "lucide-react";
import { cn } from "@repo/ui/utils";
import { CHAT_HOME_WELCOME_STYLES as s } from "@/css/workspace.styles";
import { useSendPromptMutation } from "@/hooks/queries/chats";
import { ZERO_STATE_SUGGESTIONS, type ZeroStateSuggestion } from "@/lib/tools";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { PromptComposer } from "../composer/promptComposer";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { ChatSparkToggle } from "./chatSparkToggle";
import { SatyakiSparkleIcon } from "./satyakiIcons";
import { Button } from "@repo/ui/button";

const SUGGESTION_ICONS: Record<ZeroStateSuggestion["icon"], LucideIcon> = {
  dynamic: LayoutGrid,
  person: User,
  journal: BookOpen,
};

export function ChatHomeWelcome() {
  const isTemporaryMode = useWorkspaceStore((state) => state.isTemporaryMode);
  const composerMode = useWorkspaceStore((state) => state.composerMode);
  const chatModelId = useWorkspaceStore((state) => state.chatModelId);
  const dismissedIds = useWorkspaceStore((state) => state.dismissedSuggestionIds);
  const dismissSuggestion = useWorkspaceStore((state) => state.dismissSuggestion);
  const { mutate: sendPrompt, isPending: isSending } = useSendPromptMutation();

  const visibleSuggestions = ZERO_STATE_SUGGESTIONS.filter(
    (item) => !dismissedIds.includes(item.id),
  );

  return (
    <div className={s.root}>
      <div className={s.backdrop} />

      <div className={s.stack}>
        <div className={s.headerGroup}>
          <div className={cn(s.headingWrap, isTemporaryMode ? s.tempHeader : s.defaultHeader)}>
            {isTemporaryMode ? (
              <>
                <MessageCircleDashed className={s.tempIcon} />
                <h1 className={s.tempTitle}>Temporary chat</h1>
                <p className={s.tempDesc}>This chat won&apos;t appear in your recent history.</p>
              </>
            ) : (
              <>
                <SatyakiSparkleIcon className={s.defaultLogo} />
                <h1 className={s.defaultTitle}>Where should we start?</h1>
              </>
            )}
          </div>

          {visibleSuggestions.length > 0 ? (
            <div className={s.suggestionsGroup}>
              {visibleSuggestions.map((suggestion) => {
                const SuggestionIcon = SUGGESTION_ICONS[suggestion.icon];
                return (
                  <div key={suggestion.id} className={s.suggestionRow}>
                    <Button
                      disabled={isSending}
                      variant="ghost"
                      onClick={() =>
                        sendPrompt({
                          prompt: suggestion.text,
                          toolId: suggestion.toolId ?? null,
                          mode: composerMode,
                          modelId: chatModelId,
                          isTemporary: isTemporaryMode,
                          files: [],
                        })
                      }
                      className={s.suggestionBtn}
                    >
                      <SuggestionIcon className={s.suggestionIcon} />
                      <span className={s.suggestionText}>{suggestion.text}</span>
                    </Button>
                    <TooltipIconButton
                      tooltip="Dismiss"
                      size="icon-xs"
                      onClick={() => dismissSuggestion(suggestion.id)}
                      className={s.dismissBtn}
                    >
                      <X className={s.dismissIcon} />
                    </TooltipIconButton>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <ChatSparkToggle className={s.toggleWrap} />
        <PromptComposer menuPlacement="up" autoFocus className={s.composerWrap} />
      </div>
    </div>
  );
}
