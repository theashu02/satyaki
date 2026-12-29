"use client";

import { Loader2, Notebook } from "lucide-react";
import { Button } from "@repo/ui/button";
import { KNOWLEDGE_BASE_CREATE_STYLES as s } from "@/css/knowledgeBase.styles";
import { useKnowledgeBaseCreate } from "@/hooks/knowledgeBaseHooks/useKnowledgeBaseCreate";
import { KnowledgeBaseNameForm } from "./knowledgeBaseNameForm";
import { KnowledgeBaseUploadModal } from "./knowledgeBaseUploadModal";

export function KnowledgeBaseCreateView() {
  const {
    name,
    setName,
    isSubmitting,
    canSubmit,
    handleCreate,
    handleSubmit,
    createdKb,
    selectedFiles,
    isUploading,
    uploadError,
    handleSelectFiles,
    handleRemoveFile,
    handleUpload,
  } = useKnowledgeBaseCreate();

  return (
    <>
      <div className={s.root}>
        <Notebook className={s.icon} strokeWidth={1.6} />
        <h1 className={s.heading}>What are you working on?</h1>

        <KnowledgeBaseNameForm
          value={name}
          isSubmitting={isSubmitting}
          onChange={setName}
          onSubmit={handleSubmit}
        />

        <Button disabled={!canSubmit} onClick={handleCreate} className={s.mobileSubmitBtn}>
          {isSubmitting ? (
            <>
              <Loader2 className={s.spinner} strokeWidth={2} />
              Creating...
            </>
          ) : (
            "Create knowledge base"
          )}
        </Button>
      </div>

      <KnowledgeBaseUploadModal
        open={createdKb !== null}
        knowledgeBaseName={createdKb?.name ?? ""}
        files={selectedFiles}
        isUploading={isUploading}
        error={uploadError}
        onSelectFiles={handleSelectFiles}
        onRemoveFile={handleRemoveFile}
        onUpload={() => void handleUpload()}
      />
    </>
  );
}
