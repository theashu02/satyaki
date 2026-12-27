"use client";

import { Loader2, Notebook } from "lucide-react";
import { Button } from "@repo/ui/button";
import { KNOWLEDGE_BASE_CREATE_STYLES } from "@/css/knowledgeBase.styles";
import { useKnowledgeBaseCreate } from "@/hooks/knowledgeBaseHooks/useKnowledgeBaseCreate";
import { KnowledgeBaseNameForm } from "./knowledgeBaseNameForm";

export function KnowledgeBaseCreateView() {
  const { name, setName, isSubmitting, canSubmit, handleCreate, handleSubmit } =
    useKnowledgeBaseCreate();

  return (
    <div className={KNOWLEDGE_BASE_CREATE_STYLES.root}>
      <div className={KNOWLEDGE_BASE_CREATE_STYLES.inner}>
        <div className={KNOWLEDGE_BASE_CREATE_STYLES.header}>
          <span className={KNOWLEDGE_BASE_CREATE_STYLES.iconWrap}>
            <Notebook className={KNOWLEDGE_BASE_CREATE_STYLES.icon} strokeWidth={1.6} />
          </span>

          <h1 className={KNOWLEDGE_BASE_CREATE_STYLES.heading}>
            What are you working on?
          </h1>
        </div>

        <KnowledgeBaseNameForm
          value={name}
          isSubmitting={isSubmitting}
          onChange={setName}
          onSubmit={handleSubmit}
        />

        <div className={KNOWLEDGE_BASE_CREATE_STYLES.mobileSubmitWrap}>
          <Button
            disabled={!canSubmit}
            onClick={handleCreate}
            className={KNOWLEDGE_BASE_CREATE_STYLES.mobileSubmitBtn}
          >
            {isSubmitting ? (
              <>
                <Loader2 className={KNOWLEDGE_BASE_CREATE_STYLES.spinner} strokeWidth={2} />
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
