"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  RotateCcw,
  RotateCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button, buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { useImageStudio } from "@/hooks/useImageStudio";
import { useWorkspacePersistence } from "@/hooks/useWorkspacePersistence";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setMobileSidebarOpen } from "@/store/workspaceUiSlice";
import { GeminiSparkleIcon } from "@/components/gemini/geminiIcons";
import { GeminiSidebar } from "@/components/gemini/geminiSidebar";
import { TooltipIconButton } from "@/components/gemini/shared/tooltipIconButton";
import { ImageGenerationCard } from "./imageGenerationCard";
import { ImageStudioComposer } from "./imageStudioComposer";
import {
  getPresetMeshColors,
  IMAGE_STUDIO_CATEGORIES,
  ImageStudioCarousel,
} from "./imageStudioPresets";
import { shouldBypassNextImageOptimization } from "./imageUtils";

const SearchChatsDialog = dynamic(
  () =>
    import("@/components/gemini/modals/searchChatsDialog").then(
      (mod) => mod.SearchChatsDialog,
    ),
  { ssr: false, loading: () => null },
);
const SettingsDialog = dynamic(
  () =>
    import("@/components/gemini/modals/settingsDialog").then(
      (mod) => mod.SettingsDialog,
    ),
  { ssr: false, loading: () => null },
);

export function ImageStudioWorkspace() {
  useWorkspacePersistence();

  const dispatch = useAppDispatch();
  const isSearchOpen = useAppSelector((state) => state.workspaceUi.isSearchOpen);
  const hasSettingsOpen = useAppSelector(
    (state) => state.workspaceUi.settingsTab !== null,
  );

  const {
    state,
    activeEditTarget,
    isBusy,
    setDraft,
    setAspectRatio,
    setCategory,
    selectPreset,
    clearStyle,
    attachFile,
    removeAttachment,
    selectEditTarget,
    clearEditTarget,
    toggleFeedback,
    submitPrompt,
    retryTurn,
    stopGeneration,
    resetStudio,
  } = useImageStudio();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaFocusRef = useRef<HTMLTextAreaElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const hasTurns = state.turns.length > 0;
  const meshColors = getPresetMeshColors(state.selectedPresetId);

  useEffect(() => {
    if (state.turns.length === 0) return;
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [state.turns.length]);

  const focusComposerWithTurn = (turnId: string) => {
    selectEditTarget(turnId);
    textareaFocusRef.current?.focus();
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-gemini-bg text-gemini-text">
      <GeminiSidebar />

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Ambient Turrell-style radial mesh tinted by selected preset card */}
        {!hasTurns ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500"
          >
            <div
              className="absolute left-[-10%] top-[-20%] h-[70%] w-[75%] rounded-full blur-3xl transition-colors duration-700"
              style={{
                background: `radial-gradient(circle, ${meshColors[0]} 0%, transparent 70%)`,
              }}
            />
            <div
              className="absolute right-[-10%] top-[10%] h-[65%] w-[65%] rounded-full blur-3xl transition-colors duration-700"
              style={{
                background: `radial-gradient(circle, ${meshColors[1]} 0%, transparent 70%)`,
              }}
            />
            <div
              className="absolute bottom-[-15%] left-[20%] h-[55%] w-[60%] rounded-full blur-3xl transition-colors duration-700"
              style={{
                background: `radial-gradient(circle, ${meshColors[2]} 0%, transparent 70%)`,
              }}
            />
          </div>
        ) : null}

        {/* Top Bar */}
        <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => dispatch(setMobileSidebarOpen(true))}
              aria-label="Open sidebar"
              className="size-10 rounded-full hover:bg-gemini-surface-hover md:hidden"
            >
              <GeminiSparkleIcon className="size-6" />
            </Button>

            <span className="text-[17px] font-medium tracking-[-0.02em] text-gemini-text md:hidden">
              Images
            </span>

            {hasTurns ? (
              <div className="hidden items-center gap-2 md:flex">
                <Sparkles className="size-4 text-gemini-accent" />
                <span className="text-sm font-medium text-gemini-text">
                  Image Studio
                </span>
              </div>
            ) : null}
          </div>

          {/* Desktop centered filter chips */}
          {!hasTurns ? (
            <nav
              aria-label="Image studio categories"
              className="hidden items-center gap-1 md:flex"
            >
              {IMAGE_STUDIO_CATEGORIES.map((cat) => {
                const isActive = state.category === cat.id;
                return (
                  <Button
                    key={cat.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCategory(cat.id)}
                    aria-pressed={isActive}
                    className={cn(
                      "h-9 rounded-full px-3.5 text-[15px] font-normal transition-colors",
                      isActive
                        ? "bg-gemini-surface/80 font-medium text-gemini-text"
                        : "text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
                    )}
                  >
                    {cat.label}
                  </Button>
                );
              })}
            </nav>
          ) : null}

          <div className="flex shrink-0 items-center gap-1.5">
            {hasTurns ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetStudio}
                aria-label="New image creation"
                className="h-9 gap-1.5 rounded-full px-3 text-xs font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden sm:inline">New image</span>
              </Button>
            ) : null}

            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "h-9 gap-1.5 rounded-full border border-gemini-border/70 bg-gemini-surface/65 px-3 text-xs font-medium text-gemini-text hover:bg-gemini-surface",
              )}
            >
              <ArrowLeft className="size-3.5" />
              <span>Chat</span>
            </Link>
          </div>
        </header>

        {/* Mobile scrollable category bar (matches mobile /image reference) */}
        {!hasTurns ? (
          <nav
            aria-label="Image studio categories"
            className="no-scrollbar relative z-10 flex shrink-0 items-center gap-1 overflow-x-auto border-b border-gemini-border/70 px-3 md:hidden"
          >
            {IMAGE_STUDIO_CATEGORIES.map((cat) => {
              const isActive = state.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "relative shrink-0 px-3 py-2.5 text-[14px] transition-colors",
                    isActive
                      ? "font-medium text-gemini-text after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-gemini-text"
                      : "text-gemini-text-subtle",
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </nav>
        ) : null}

        {/* Main Studio Body */}
        {!hasTurns ? (
          <ImageStudioCarousel
            category={state.category}
            selectedPresetId={state.selectedPresetId}
            onSelectStart={() =>
              selectPreset({
                presetId: "start",
                styleHandle: null,
                styleInstruction: null,
              })
            }
            onSelectPreset={(preset) => {
              selectPreset({
                presetId: preset.id,
                styleHandle: preset.handle,
                styleInstruction: preset.instruction,
                suggestedDraft:
                  state.draft.trim() === "" ? preset.suggestedPrompt : undefined,
              });
              textareaFocusRef.current?.focus();
            }}
            onDropFile={(file) => void attachFile(file)}
            onUploadClick={() => fileInputRef.current?.click()}
          />
        ) : (
          <div className="gemini-scrollbar relative z-10 min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4 sm:px-8">
            <div className="mx-auto max-w-190 space-y-8">
              {state.turns.map((turn, index) => {
                const isTurnLoading =
                  turn.stage === "refining" ||
                  turn.stage === "generating" ||
                  turn.stage === "uploading";
                const isTargetedForEdit = activeEditTarget?.id === turn.id;
                const isComplete =
                  turn.stage === "complete" && turn.imageUrl !== null;

                return (
                  <div key={turn.id} className="space-y-6">
                    {/* User Prompt Turn */}
                    <div className="flex flex-col items-end gap-2">
                      {turn.request.uploadedImage ? (
                        <div className="overflow-hidden rounded-2xl border border-gemini-border/70 bg-gemini-surface shadow-sm">
                          <Image
                            src={turn.request.uploadedImage.previewUrl}
                            alt={turn.request.uploadedImage.name}
                            width={180}
                            height={180}
                            unoptimized
                            className="max-h-40 w-auto object-cover"
                          />
                        </div>
                      ) : null}

                      <div className="max-w-[85%] rounded-[24px] bg-gemini-user-bubble px-4.5 py-2.5 text-[15px] leading-relaxed text-gemini-text sm:max-w-[75%]">
                        {turn.request.isEdit &&
                        !turn.request.uploadedImage &&
                        turn.request.sourceImageUrl ? (
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-gemini-text-subtle">
                            <Image
                              src={turn.request.sourceImageUrl}
                              alt="Previous image source"
                              width={16}
                              height={16}
                              unoptimized={shouldBypassNextImageOptimization(
                                turn.request.sourceImageUrl,
                              )}
                              className="size-4 rounded object-cover"
                            />
                            <span>Follow-up edit</span>
                          </div>
                        ) : null}
                        <p className="whitespace-pre-wrap wrap-break-word">
                          {turn.request.displayPrompt}
                        </p>
                      </div>
                    </div>

                    {/* Assistant Image Result Turn */}
                    <article className="animate-gemini-enter flex w-full min-w-0 items-start gap-3.5 sm:gap-4">
                      <div className="mt-1 shrink-0">
                        <GeminiSparkleIcon
                          className="size-6 sm:size-6.5"
                          isStreaming={isTurnLoading}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant="secondary"
                            className="h-6 px-2.5 text-xs font-medium text-gemini-text-muted"
                          >
                            {turn.modelLabel}
                          </Badge>
                          <span className="text-xs text-gemini-text-subtle">
                            v{index + 1} · {turn.request.aspectRatio}
                          </span>
                          {isTargetedForEdit ? (
                            <Badge className="h-6 bg-gemini-surface-active px-2.5 text-[11px] font-medium text-gemini-surface-active-fg">
                              Active for follow-up edit
                            </Badge>
                          ) : null}
                        </div>

                        <ImageGenerationCard
                          item={{
                            id: turn.id,
                            originalPrompt: turn.request.prompt,
                            refinedPrompt: turn.refinedPrompt,
                            stage: turn.stage,
                            imageUrl: turn.imageUrl,
                            key: turn.key,
                            error: turn.error,
                          }}
                          aspectRatio={turn.request.aspectRatio}
                          errorTitle={
                            turn.request.isEdit
                              ? "Image edit failed"
                              : "Image generation failed"
                          }
                          onRetry={() => void retryTurn(turn.id)}
                          onEdit={() => focusComposerWithTurn(turn.id)}
                        />

                        {isComplete ? (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5 text-gemini-text-muted">
                            <TooltipIconButton
                              tooltip="Good result"
                              size="icon-sm"
                              aria-label="Good result"
                              aria-pressed={turn.feedback === "up"}
                              onClick={() => toggleFeedback(turn.id, "up")}
                              className={cn(
                                "rounded-full",
                                turn.feedback === "up" &&
                                  "bg-gemini-surface-active text-gemini-accent",
                              )}
                            >
                              <ThumbsUp className="size-4" />
                            </TooltipIconButton>

                            <TooltipIconButton
                              tooltip="Bad result"
                              size="icon-sm"
                              aria-label="Bad result"
                              aria-pressed={turn.feedback === "down"}
                              onClick={() => toggleFeedback(turn.id, "down")}
                              className={cn(
                                "rounded-full",
                                turn.feedback === "down" &&
                                  "bg-gemini-surface-active text-gemini-accent",
                              )}
                            >
                              <ThumbsDown className="size-4" />
                            </TooltipIconButton>

                            <TooltipIconButton
                              tooltip="Regenerate"
                              size="icon-sm"
                              aria-label="Regenerate image"
                              onClick={() => void retryTurn(turn.id)}
                              className="rounded-full"
                            >
                              <RotateCw className="size-4" />
                            </TooltipIconButton>

                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => focusComposerWithTurn(turn.id)}
                              className={cn(
                                "ml-1 h-7 gap-1.5 rounded-full px-2.5 text-xs",
                                isTargetedForEdit
                                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                              )}
                            >
                              <Wand2 className="size-3.5" />
                              <span>
                                {isTargetedForEdit
                                  ? "Editing this version"
                                  : "Edit this version"}
                              </span>
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </article>
                  </div>
                );
              })}
              <div ref={threadEndRef} />
            </div>
          </div>
        )}

        {/* Bottom Floating Composer */}
        <div className="relative z-20 shrink-0 bg-linear-to-t from-gemini-bg via-gemini-bg/85 to-transparent px-4 pb-3 pt-2 sm:px-6 sm:pb-4">
          <div className="mx-auto max-w-170">
            <ImageStudioComposer
              draft={state.draft}
              aspectRatio={state.aspectRatio}
              attachedImage={state.attachedImage}
              activeStyleHandle={state.activeStyleHandle}
              activeEditTarget={activeEditTarget}
              isBusy={isBusy}
              validationError={state.validationError}
              textareaFocusRef={textareaFocusRef}
              fileInputRef={fileInputRef}
              onDraftChange={setDraft}
              onAspectRatioChange={setAspectRatio}
              onAttachFile={(file) => void attachFile(file)}
              onRemoveAttachment={removeAttachment}
              onClearStyle={clearStyle}
              onClearEditTarget={clearEditTarget}
              onResetStudio={resetStudio}
              onSubmit={() => void submitPrompt()}
              onStop={stopGeneration}
            />
            <p className="mt-2 text-center text-[11px] tracking-wide text-gemini-text-subtle">
              Satyaki can make mistakes, so double-check generated images.
            </p>
          </div>
        </div>
      </div>

      {isSearchOpen ? <SearchChatsDialog /> : null}
      {hasSettingsOpen ? <SettingsDialog /> : null}
    </div>
  );
}
