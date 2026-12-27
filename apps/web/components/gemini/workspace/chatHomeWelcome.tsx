"use client";

import {
  BookOpen,
  LayoutGrid,
  MessageCircleDashed,
  Sparkles,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { ZERO_STATE_SUGGESTIONS, type ZeroStateSuggestion } from "@/common";
import { CHAT_HOME_WELCOME_STYLES } from "@/css/workspace.styles";
import { dismissSuggestion, selectActiveGem } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useChatStreamActions } from "../chat/chatStreamContext";
import { PromptComposer } from "../composer/promptComposer";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { ChatSparkToggle } from "./chatSparkToggle";
import { GeminiSparkleIcon } from "./geminiIcons";

const SUGGESTION_ICONS: Record<ZeroStateSuggestion["icon"], LucideIcon> = {
  dynamic: LayoutGrid,
  person: User,
  journal: BookOpen,
};

export function ChatHomeWelcome() {
  const dispatch = useAppDispatch();
  const { sendPrompt } = useChatStreamActions();
  const activeGem = useAppSelector(selectActiveGem);
  const isTemporaryMode = useAppSelector((state) => state.workspaceUi.isTemporaryMode);
  const dismissedIds = useAppSelector((state) => state.workspaceUi.dismissedSuggestionIds);

  const visibleSuggestions = ZERO_STATE_SUGGESTIONS.filter(
    (item) => !dismissedIds.includes(item.id),
  );

  return (
    <div className={CHAT_HOME_WELCOME_STYLES.root}>
      <div aria-hidden="true" className={CHAT_HOME_WELCOME_STYLES.backdrop} />

      <div className={CHAT_HOME_WELCOME_STYLES.stack}>
        <div className={CHAT_HOME_WELCOME_STYLES.headerGroup}>
          <div className={CHAT_HOME_WELCOME_STYLES.headingWrap}>
            {activeGem ? (
              <div className={CHAT_HOME_WELCOME_STYLES.gemHeader}>
                <span
                  className={CHAT_HOME_WELCOME_STYLES.gemIconWrap}
                  style={{ backgroundColor: activeGem.accentColor }}
                >
                  <Sparkles className={CHAT_HOME_WELCOME_STYLES.gemIcon} />
                </span>
                <h1 className={CHAT_HOME_WELCOME_STYLES.gemTitle}>{activeGem.name}</h1>
                <p className={CHAT_HOME_WELCOME_STYLES.gemDesc}>{activeGem.description}</p>
              </div>
            ) : isTemporaryMode ? (
              <div className={CHAT_HOME_WELCOME_STYLES.tempHeader}>
                <MessageCircleDashed className={CHAT_HOME_WELCOME_STYLES.tempIcon} />
                <h1 className={CHAT_HOME_WELCOME_STYLES.gemTitle}>Temporary chat</h1>
                <p className={CHAT_HOME_WELCOME_STYLES.tempDesc}>
                  This chat won&apos;t appear in your recent history.
                </p>
              </div>
            ) : (
              <div className={CHAT_HOME_WELCOME_STYLES.defaultHeader}>
                <GeminiSparkleIcon className={CHAT_HOME_WELCOME_STYLES.defaultLogo} />
                <h1 className={CHAT_HOME_WELCOME_STYLES.defaultTitle}>Where should we start?</h1>
              </div>
            )}
          </div>

          {!activeGem && visibleSuggestions.length > 0 ? (
            <div className={CHAT_HOME_WELCOME_STYLES.suggestionsGroup}>
              {visibleSuggestions.map((suggestion) => {
                const SuggestionIcon = SUGGESTION_ICONS[suggestion.icon];
                return (
                  <div key={suggestion.id} className={CHAT_HOME_WELCOME_STYLES.suggestionRow}>
                    <button
                      onClick={() => void sendPrompt(suggestion.text, suggestion.toolId ?? null)}
                      className={CHAT_HOME_WELCOME_STYLES.suggestionBtn}
                    >
                      <SuggestionIcon className={CHAT_HOME_WELCOME_STYLES.suggestionIcon} />
                      <span className={CHAT_HOME_WELCOME_STYLES.suggestionText}>
                        {suggestion.text}
                      </span>
                    </button>
                    <TooltipIconButton
                      tooltip="Dismiss"
                      size="icon-xs"
                      onClick={() => dispatch(dismissSuggestion(suggestion.id))}
                      className={CHAT_HOME_WELCOME_STYLES.dismissBtn}
                    >
                      <X className={CHAT_HOME_WELCOME_STYLES.dismissIcon} />
                    </TooltipIconButton>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className={CHAT_HOME_WELCOME_STYLES.toggleWrap}>
          <ChatSparkToggle />
        </div>

        <div className={CHAT_HOME_WELCOME_STYLES.composerWrap}>
          <PromptComposer menuPlacement="up" autoFocus />
        </div>
      </div>
    </div>
  );
}
