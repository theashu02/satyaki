"use client";

import { memo, useCallback } from "react";
import { PdfArtifactCard } from "@repo/ui/pdf-artifact-card";
import type { PdfJobPublicStatus, PdfStageEventData } from "@satyaki/types";
import {
  isTerminalPdfJobState,
  usePdfJobQuery,
} from "@/hooks/queries/pdf";
import { getPdfVersionFileUrl } from "@/lib/api";
import { upsertAssistantPdfJob } from "@/store/conversationsSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import {
  openPdfViewer,
  setPdfSelectedVersion,
} from "@/store/workspaceUiSlice";

export interface PdfMessageCardProps {
  conversationId: string;
  messageId: string;
  job: PdfStageEventData;
}

export const PdfMessageCard = memo(function PdfMessageCard({
  conversationId,
  messageId,
  job,
}: PdfMessageCardProps) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const selectedViewerArtifactId = useAppSelector((state) =>
    state.workspaceUi.pdfViewer.isOpen
      ? state.workspaceUi.pdfViewer.artifactId
      : null,
  );

  const isActiveChat = activeConversationId === conversationId;
  const shouldPoll =
    isActiveChat &&
    Boolean(job.jobId) &&
    job.operation !== "upload_inspect" &&
    !isTerminalPdfJobState(job.stage);

  const handleSettled = useCallback(
    (status: PdfJobPublicStatus) => {
      dispatch(
        upsertAssistantPdfJob({
          conversationId,
          messageId,
          event: {
            jobId: status.jobId,
            operation: status.operation,
            stage: status.state,
            ...(status.artifactId ? { artifactId: status.artifactId } : {}),
            ...(status.version ? { version: status.version } : {}),
            ...(status.title ? { title: status.title } : {}),
            ...(status.mode ? { mode: status.mode } : {}),
            ...(status.pageCount ? { pageCount: status.pageCount } : {}),
            ...(status.unchanged !== undefined
              ? { unchanged: status.unchanged }
              : {}),
            ...(status.errorCode ? { errorCode: status.errorCode } : {}),
            ...(status.errorMessage
              ? { errorMessage: status.errorMessage }
              : {}),
          },
        }),
      );

      // If the user currently has this exact artifact open in the preview panel
      // on the active chat, advance the preview to the newly committed version.
      if (status.state === "ready" && status.artifactId && status.version) {
        const viewer = store.getState().workspaceUi.pdfViewer;
        if (
          viewer.isOpen &&
          viewer.chatId === conversationId &&
          viewer.artifactId === status.artifactId
        ) {
          dispatch(setPdfSelectedVersion(status.version));
        }
      }
    },
    [conversationId, dispatch, messageId, store],
  );

  const { data: liveStatus } = usePdfJobQuery({
    jobId: job.jobId,
    chatId: conversationId,
    enabled: shouldPoll,
    onSettled: handleSettled,
  });

  const stage = liveStatus?.state ?? job.stage;
  const artifactId = liveStatus?.artifactId ?? job.artifactId ?? null;
  const version = liveStatus?.version ?? job.version ?? null;
  const title = liveStatus?.title ?? job.title ?? "PDF Document";
  const pageCount = liveStatus?.pageCount ?? job.pageCount ?? null;
  const mode = liveStatus?.mode ?? job.mode ?? null;
  const isSigned = liveStatus?.isSigned ?? false;
  const errorMessage = liveStatus?.errorMessage ?? job.errorMessage ?? null;

  const canPreview = stage === "ready" && Boolean(artifactId) && Boolean(version);

  const handlePreview = useCallback(() => {
    if (!artifactId) return;
    dispatch(
      openPdfViewer({
        chatId: conversationId,
        artifactId,
        version: version ?? undefined,
      }),
    );
  }, [artifactId, conversationId, dispatch, version]);

  const downloadHref =
    canPreview && artifactId && version
      ? getPdfVersionFileUrl(artifactId, version, {
          download: true,
          chatId: conversationId,
        })
      : null;

  return (
    <PdfArtifactCard
      title={title}
      stage={stage}
      version={version}
      pageCount={pageCount}
      mode={mode}
      isSigned={isSigned}
      isSelected={Boolean(artifactId && selectedViewerArtifactId === artifactId)}
      errorMessage={errorMessage}
      onPreview={canPreview ? handlePreview : undefined}
      downloadHref={downloadHref}
      className="border-gemini-border bg-gemini-surface/80"
    />
  );
});
