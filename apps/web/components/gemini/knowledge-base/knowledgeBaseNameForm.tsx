"use client";

import {
  memo,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import {
  PLACEHOLDER_FADE_MS,
  PLACEHOLDER_ROTATE_INTERVAL_MS,
} from "./constants";

export interface KnowledgeBaseNameFormProps {
  value: string;
  placeholders: readonly string[];
  isSubmitting: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (nextValue: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export const KnowledgeBaseNameForm = memo(function KnowledgeBaseNameForm({
  value,
  placeholders,
  isSubmitting,
  inputRef,
  onChange,
  onSubmit,
}: KnowledgeBaseNameFormProps) {
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [placeholderVisible, setPlaceholderVisible] = useState(true);
  const fadeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasValue = value.trim().length > 0;
  const activePlaceholder =
    placeholders[placeholderIndex % placeholders.length] ?? "";

  useEffect(() => {
    setPlaceholderIndex(0);
    setPlaceholderVisible(true);
  }, [placeholders]);

  useEffect(() => {
    if (value.length > 0 || placeholders.length <= 1) {
      setPlaceholderVisible(true);
      return;
    }

    const mediaQuery =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const stopRotation = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      if (fadeTimeoutRef.current !== null) {
        clearTimeout(fadeTimeoutRef.current);
        fadeTimeoutRef.current = null;
      }
      setPlaceholderVisible(true);
    };

    const startRotation = () => {
      if (intervalId !== null || mediaQuery?.matches) return;
      intervalId = setInterval(() => {
        setPlaceholderVisible(false);
        fadeTimeoutRef.current = setTimeout(() => {
          fadeTimeoutRef.current = null;
          setPlaceholderIndex((prev) => (prev + 1) % placeholders.length);
          setPlaceholderVisible(true);
        }, PLACEHOLDER_FADE_MS);
      }, PLACEHOLDER_ROTATE_INTERVAL_MS);
    };

    const handleMotionChange = () => {
      if (mediaQuery?.matches) {
        stopRotation();
      } else {
        startRotation();
      }
    };

    startRotation();
    mediaQuery?.addEventListener("change", handleMotionChange);

    return () => {
      mediaQuery?.removeEventListener("change", handleMotionChange);
      stopRotation();
    };
  }, [placeholders.length, value.length]);

  // Measure only via CSS grid stacking so the input grows natively without JS width reads.
  const sizerText = value.length > 0 ? value : activePlaceholder;

  return (
    <form
      onSubmit={onSubmit}
      className="relative flex max-w-full flex-row items-center gap-2 pt-1"
    >
      <div
        data-sizer={sizerText}
        className="inline-grid max-w-full min-w-0 flex-1 items-center after:invisible after:col-start-1 after:row-start-1 after:min-h-11 after:max-w-full after:overflow-hidden after:pr-1 after:text-[36px] after:leading-11 after:font-light after:whitespace-pre after:content-[attr(data-sizer)] min-[960px]:flex-initial min-[960px]:min-w-100"
      >
        <Input
          ref={inputRef}
          type="text"
          name="knowledgeBaseName"
          required
          autoFocus
          autoComplete="off"
          maxLength={120}
          disabled={isSubmitting}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={activePlaceholder}
          aria-label="Name of the knowledge base"
          className={cn(
            "col-start-1 row-start-1 block h-13 w-full min-w-0 rounded-none border-0 bg-transparent p-0 text-[36px] leading-11 font-light text-gemini-text shadow-none caret-[#0b57d0] outline-none transition-opacity duration-150 ease-in-out placeholder:text-black/40 placeholder:transition-opacity placeholder:duration-150 focus-visible:border-0 focus-visible:ring-0 disabled:opacity-60 motion-reduce:transition-none md:text-[36px] dark:bg-transparent dark:caret-[#a8c7fa] dark:placeholder:text-[#e3e3e3]/40",
            !placeholderVisible && value.length === 0
              ? "placeholder:opacity-0"
              : "placeholder:opacity-100",
          )}
        />
      </div>

      {hasValue ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="icon"
                disabled={isSubmitting}
                aria-label="Create knowledge base"
                className="hidden size-9 shrink-0 rounded-full border-0 bg-gemini-kb-accent-btn p-0 text-gemini-kb-accent-btn-fg shadow-none transition-[background-color,opacity,transform] duration-150 hover:bg-gemini-kb-accent-btn/90 disabled:opacity-60 motion-reduce:transition-none animate-in fade-in-0 zoom-in-75 min-[960px]:inline-flex"
              >
                {isSubmitting ? (
                  <Loader2 className="size-4.5 animate-spin" strokeWidth={2} />
                ) : (
                  <ArrowRight className="size-5" strokeWidth={2} />
                )}
              </Button>
            }
          />
          <TooltipContent side="top" sideOffset={8}>
            Create knowledge base
          </TooltipContent>
        </Tooltip>
      ) : null}
    </form>
  );
});
