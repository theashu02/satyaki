"use client";

import { useEffect, useRef, useState } from "react";
import { useGeminiWorkspace } from "@/hooks/useGeminiWorkspace";
import { GEMINI_MODELS } from "@/lib/gemini/constants";
import { CanvasPanel } from "./canvas-panel";
import { ChatThread } from "./chat-thread";
import { GeminiHeader } from "./gemini-header";
import { GeminiSidebar } from "./gemini-sidebar";
import { HomeWelcome } from "./home-welcome";
import { SearchChatsDialog } from "./modals/search-chats-dialog";
import { SettingsDialog, type SettingsTab } from "./modals/settings-dialog";
import { PromptComposer } from "./prompt-composer";
import { GemsView } from "./views/gems-view";
import { LibraryView } from "./views/library-view";

export function GeminiWorkspace() {
  const workspace = useGeminiWorkspace();
  const [isDesktopSidebarExpanded, setIsDesktopSidebarExpanded] =
    useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);

  // Keep a single long-lived global shortcut listener without re-binding on state changes
  const shortcutStateRef = useRef({
    startNewChat: workspace.startNewChat,
    selectedModel: workspace.selectedModel,
    setSelectedModel: workspace.setSelectedModel,
  });

  useEffect(() => {
    shortcutStateRef.current = {
      startNewChat: workspace.startNewChat,
      selectedModel: workspace.selectedModel,
      setSelectedModel: workspace.setSelectedModel,
    };
  });

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const isModifier = event.metaKey || event.ctrlKey;
      if (!isModifier) return;

      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        setIsSearchOpen(true);
      } else if (event.shiftKey && key === "o") {
        event.preventDefault();
        shortcutStateRef.current.startNewChat();
      } else if (event.shiftKey && key === "m") {
        event.preventDefault();
        const { selectedModel, setSelectedModel } = shortcutStateRef.current;
        const idx = GEMINI_MODELS.findIndex((m) => m.id === selectedModel);
        const next = GEMINI_MODELS[(idx + 1) % GEMINI_MODELS.length];
        if (next) setSelectedModel(next.id);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const showActiveChat =
    workspace.activeView === "chat" &&
    workspace.activeConversation !== null &&
    workspace.activeConversation.messages.length > 0;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--gemini-bg)] text-[var(--gemini-text)]">
      <GeminiSidebar
        conversations={workspace.conversations}
        activeConversationId={workspace.activeConversationId}
        activeView={workspace.activeView}
        isDesktopExpanded={isDesktopSidebarExpanded}
        isMobileOpen={isMobileSidebarOpen}
        onToggleDesktop={() =>
          setIsDesktopSidebarExpanded((prev) => !prev)
        }
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onNewChat={workspace.startNewChat}
        onSelectConversation={workspace.selectConversation}
        onSelectView={(view) => workspace.setActiveView(view)}
        onPinConversation={workspace.pinConversation}
        onRenameConversation={workspace.renameConversation}
        onDeleteConversation={workspace.deleteConversation}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSettings={(tab) => setSettingsTab(tab)}
      />

      <div className="flex min-w-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <GeminiHeader
            activeConversation={workspace.activeConversation}
            isTemporaryMode={workspace.isTemporaryMode}
            hasCanvasArtifact={workspace.hasCanvasInActiveConversation}
            isCanvasOpen={workspace.isCanvasOpen}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
            onNewChat={workspace.startNewChat}
            onToggleTemporary={workspace.toggleTemporaryMode}
            onToggleCanvas={() =>
              workspace.setIsCanvasOpen((prev) => !prev)
            }
            onPinConversation={workspace.pinConversation}
            onRenameConversation={workspace.renameConversation}
            onDeleteConversation={workspace.deleteConversation}
            onOpenSettings={(tab) => setSettingsTab(tab)}
          />

          {workspace.activeView === "library" ||
          workspace.activeView === "images" ||
          workspace.activeView === "scheduled" ||
          workspace.activeView === "students" ||
          workspace.activeView === "notebooks" ? (
            <LibraryView
              mode={workspace.activeView}
              conversations={workspace.conversations}
              onOpenArtifact={(conversationId, artifact) => {
                workspace.selectConversation(conversationId);
                workspace.openCanvasArtifact(artifact);
              }}
              onOpenConversation={workspace.selectConversation}
              onStartPrompt={(prompt) => {
                workspace.startNewChat();
                workspace.sendPrompt(prompt);
              }}
            />
          ) : workspace.activeView === "gems" ? (
            <GemsView
              gems={workspace.gems}
              onSelectGem={workspace.selectGem}
              onCreateGem={(gemInput) => {
                const created = workspace.createGem(gemInput);
                workspace.selectGem(created.id);
              }}
            />
          ) : showActiveChat && workspace.activeConversation ? (
            <>
              <ChatThread
                messages={workspace.activeConversation.messages}
                activeCanvasId={
                  workspace.isCanvasOpen
                    ? (workspace.activeCanvas?.id ?? null)
                    : null
                }
                onEditUserMessage={workspace.editUserMessage}
                onRegenerate={workspace.regenerateAssistantMessage}
                onRewriteResponse={workspace.rewriteAssistantMessage}
                onFeedback={workspace.setMessageFeedback}
                onOpenCanvas={workspace.openCanvasArtifact}
                onOpenCodeInCanvas={workspace.openCodeInCanvas}
              />

              <div className="shrink-0 bg-gradient-to-t from-[var(--gemini-bg)] via-[var(--gemini-bg)] to-transparent px-4 pb-3 pt-2 sm:px-6 sm:pb-4">
                <div className="mx-auto max-w-[740px]">
                  <PromptComposer
                    value={workspace.draft}
                    onChange={workspace.setDraft}
                    selectedModel={workspace.selectedModel}
                    onSelectModel={workspace.setSelectedModel}
                    composerMode={workspace.composerMode}
                    activeTool={workspace.activeTool}
                    onSelectTool={workspace.setActiveTool}
                    activeGem={workspace.activeGem}
                    onClearGem={() => workspace.startNewChat()}
                    attachments={workspace.attachments}
                    onAddAttachments={workspace.addAttachments}
                    onRemoveAttachment={workspace.removeAttachment}
                    isStreaming={workspace.isStreaming}
                    onSubmit={() => workspace.sendPrompt()}
                    onStop={workspace.stopStreaming}
                    menuPlacement="up"
                  />
                  <p className="mt-2 text-center text-[11px] text-[var(--gemini-text-subtle)]">
                    Gemini can make mistakes, so double-check it.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <HomeWelcome
              draft={workspace.draft}
              onDraftChange={workspace.setDraft}
              selectedModel={workspace.selectedModel}
              onSelectModel={workspace.setSelectedModel}
              composerMode={workspace.composerMode}
              onChangeComposerMode={workspace.setComposerMode}
              activeTool={workspace.activeTool}
              onSelectTool={workspace.setActiveTool}
              activeGem={workspace.activeGem}
              onClearGem={workspace.startNewChat}
              attachments={workspace.attachments}
              onAddAttachments={workspace.addAttachments}
              onRemoveAttachment={workspace.removeAttachment}
              isTemporaryMode={workspace.isTemporaryMode}
              isStreaming={workspace.isStreaming}
              onSubmit={workspace.sendPrompt}
              onStop={workspace.stopStreaming}
            />
          )}
        </main>

        {workspace.isCanvasOpen && workspace.activeCanvas ? (
          <CanvasPanel
            key={workspace.activeCanvas.id}
            artifact={workspace.activeCanvas}
            onUpdateContent={workspace.updateActiveCanvasContent}
            onClose={() => workspace.setIsCanvasOpen(false)}
          />
        ) : null}
      </div>

      {isSearchOpen ? (
        <SearchChatsDialog
          open={isSearchOpen}
          conversations={workspace.conversations}
          onSelectConversation={workspace.selectConversation}
          onClose={() => setIsSearchOpen(false)}
        />
      ) : null}

      {settingsTab ? (
        <SettingsDialog
          activeTab={settingsTab}
          settings={workspace.settings}
          onChangeTab={setSettingsTab}
          onSaveInstructions={workspace.updateCustomInstructions}
          onToggleApp={workspace.toggleConnectedApp}
          onClearHistory={workspace.clearAllHistory}
          onClose={() => setSettingsTab(null)}
        />
      ) : null}
    </div>
  );
}
