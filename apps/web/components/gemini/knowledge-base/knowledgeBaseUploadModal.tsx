"use client";

import { memo, useCallback } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/dialog";
import { cn } from "@repo/ui/utils";
import { KNOWLEDGE_BASE_UPLOAD_MODAL_STYLES as s } from "@/css/knowledgeBase.styles";
import { useComposerDropzone } from "@/hooks/composerHooks/useComposerDropzone";

const ACCEPTED_FILE_TYPES = ".pdf,.txt,application/pdf,text/plain";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface KnowledgeBaseUploadModalProps {
  open: boolean;
  knowledgeBaseName: string;
  files: readonly File[];
  isUploading: boolean;
  error: string | null;
  onSelectFiles: (files: FileList | File[]) => void;
  onRemoveFile: (index: number) => void;
  onUpload: () => void;
}

export const KnowledgeBaseUploadModal = memo(function KnowledgeBaseUploadModal({
  open,
  knowledgeBaseName,
  files,
  isUploading,
  error,
  onSelectFiles,
  onRemoveFile,
  onUpload,
}: KnowledgeBaseUploadModalProps) {
  const handleFilesSelected = useCallback(
    (incoming: FileList | File[]) => {
      if (!isUploading) onSelectFiles(incoming);
    },
    [isUploading, onSelectFiles],
  );

  const {
    isDragging,
    fileInputRef,
    triggerFileUpload,
    handleFileInputChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useComposerDropzone(handleFilesSelected);

  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen) {
          eventDetails.cancel();
        }
      }}
    >
      <DialogContent showCloseButton={false} className={s.content}>
        <DialogHeader>
          <DialogTitle className={s.title}>
            Upload documents for &ldquo;{knowledgeBaseName}&rdquo;
          </DialogTitle>
          <DialogDescription className={s.description}>
            Upload at least one PDF or TXT file to start chatting with your knowledge base.
          </DialogDescription>
        </DialogHeader>

        <div
          role="button"
          tabIndex={isUploading ? -1 : 0}
          aria-disabled={isUploading}
          onClick={() => {
            if (!isUploading) triggerFileUpload();
          }}
          onKeyDown={(event) => {
            if (!isUploading && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              triggerFileUpload();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            s.dropzone,
            isDragging && s.dropzoneActive,
            isUploading && s.dropzoneDisabled,
          )}
        >
          <Upload className={s.dropzoneIcon} strokeWidth={1.7} />
          <span className={s.dropzoneLabel}>Click to browse or drag and drop</span>
          <span className={s.dropzoneHint}>
            Only PDF (.pdf) and text (.txt) files are supported
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILE_TYPES}
            multiple
            disabled={isUploading}
            onChange={handleFileInputChange}
            className={s.hiddenInput}
          />
        </div>

        {files.length > 0 ? (
          <div className={s.fileList}>
            {files.map((file, index) => (
              <div key={`${file.name}-${file.size}-${index}`} className={s.fileRow}>
                <FileText className={s.fileIcon} strokeWidth={1.7} />
                <div className={s.fileMeta}>
                  <p className={s.fileName}>{file.name}</p>
                  <p className={s.fileSize}>{formatFileSize(file.size)}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={isUploading}
                  aria-label={`Remove ${file.name}`}
                  onClick={() => onRemoveFile(index)}
                  className={s.removeBtn}
                >
                  <X className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className={s.error}>
            {error}
          </p>
        ) : null}

        <DialogFooter className={s.footer}>
          <Button
            disabled={files.length === 0 || isUploading}
            onClick={onUpload}
            className={s.uploadBtn}
          >
            {isUploading ? (
              <>
                <Loader2 className={s.spinner} strokeWidth={2} />
                <span>Uploading...</span>
              </>
            ) : (
              <span>Upload &amp; Continue</span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});
