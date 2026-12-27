"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { APP_ROUTES } from "@/common";
import { addKnowledgeBase } from "@/components/gemini/knowledge-base/storage";

const MOCK_CREATE_DELAY_MS = 350;

export function useKnowledgeBaseCreate() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
        submitTimerRef.current = null;
      }
    };
  }, []);

  const handleCreate = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed || submitTimerRef.current !== null) return;

    setIsSubmitting(true);
    submitTimerRef.current = setTimeout(() => {
      submitTimerRef.current = null;
      addKnowledgeBase({ name: trimmed });
      setIsSubmitting(false);
      router.push(APP_ROUTES.knowledgeBase);
    }, MOCK_CREATE_DELAY_MS);
  }, [name, router]);

  const handleSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      handleCreate();
    },
    [handleCreate],
  );

  return {
    name,
    setName,
    isSubmitting,
    canSubmit: name.trim().length > 0 && !isSubmitting,
    handleCreate,
    handleSubmit,
  };
}
