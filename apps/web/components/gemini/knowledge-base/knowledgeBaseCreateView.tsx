"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Loader2, Notebook } from "lucide-react";
import { Button } from "@repo/ui/button";
import { APP_ROUTES } from "@/common";
import { KNOWLEDGE_BASE_MODES, type KnowledgeBaseMode } from "./constants";
import { KnowledgeBaseModeCard } from "./knowledgeBaseModeCard";
import { KnowledgeBaseNameForm } from "./knowledgeBaseNameForm";
import { addKnowledgeBase } from "./storage";

const MOCK_CREATE_DELAY_MS = 350;

export function KnowledgeBaseCreateView() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [selectedMode, setSelectedMode] =
    useState<KnowledgeBaseMode>("organize");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
        submitTimerRef.current = null;
      }
    };
  }, []);

  const activeModeConfig =
    KNOWLEDGE_BASE_MODES.find((mode) => mode.id === selectedMode) ??
    KNOWLEDGE_BASE_MODES[0]!;

  const handleSelectMode = useCallback((modeId: KnowledgeBaseMode) => {
    setSelectedMode(modeId);
    inputRef.current?.focus();
  }, []);

  const handleCreate = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed || submitTimerRef.current !== null) return;

    setIsSubmitting(true);
    submitTimerRef.current = setTimeout(() => {
      submitTimerRef.current = null;
      addKnowledgeBase({ name: trimmed, mode: selectedMode });
      setIsSubmitting(false);
      router.push(APP_ROUTES.knowledgeBase);
    }, MOCK_CREATE_DELAY_MS);
  }, [name, router, selectedMode]);

  const handleSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      handleCreate();
    },
    [handleCreate],
  );

  const canSubmit = name.trim().length > 0 && !isSubmitting;

  return (
    <div className="relative grid min-h-0 flex-1 items-start justify-items-stretch overflow-y-auto bg-gemini-kb-surface pt-18 pb-10 dark:bg-transparent min-[960px]:items-center min-[960px]:justify-items-center min-[960px]:pt-0 min-[960px]:pb-14">
      <div className="relative mx-7 w-auto min-w-0 max-w-full overflow-hidden min-[960px]:w-177 min-[960px]:overflow-visible">
        <div className="flex flex-col items-start gap-4">
          <span
            className="flex size-7 items-center justify-center text-gemini-text"
          >
            <Notebook className="size-7" strokeWidth={1.6} />
          </span>

          <h1
            className="m-0 p-0 text-[20px] leading-6 font-medium tracking-normal text-gemini-text"
          >
            {activeModeConfig.heading}
          </h1>
        </div>

        <KnowledgeBaseNameForm
          value={name}
          placeholders={activeModeConfig.placeholders}
          isSubmitting={isSubmitting}
          inputRef={inputRef}
          onChange={setName}
          onSubmit={handleSubmit}
        />

        <div
          className="no-scrollbar mt-10 grid w-full grid-flow-col auto-cols-auto justify-start gap-3 overflow-x-auto"
        >
          {KNOWLEDGE_BASE_MODES.map((mode) => (
            <KnowledgeBaseModeCard
              key={mode.id}
              mode={mode}
              selected={selectedMode === mode.id}
              disabled={isSubmitting}
              onSelect={handleSelectMode}
            />
          ))}
        </div>

        <div className="mt-12 min-[960px]:hidden">
          <Button
            disabled={!canSubmit}
            onClick={handleCreate}
            className="flex h-12.5 w-full items-center justify-center gap-2 rounded-full border-0 bg-gemini-kb-accent-btn px-3 text-[14px] font-medium text-gemini-kb-accent-btn-fg shadow-none transition-[background-color,opacity] duration-150 hover:bg-gemini-kb-accent-btn/90 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" strokeWidth={2} />
                <span>Creating...</span>
              </>
            ) : (
              <span>Create knowledge base</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
