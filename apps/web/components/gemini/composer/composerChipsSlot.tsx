"use client";

import { memo, useCallback } from "react";
import dynamic from "next/dynamic";
import type { McpConnectionPublic } from "@satyaki/types";
import {
  disableConnectorId,
  removeAttachmentThunk,
  selectActiveEditTargetImage,
  selectActiveGem,
  selectComposerAttachments,
  selectComposerNonImageAttachments,
  setUnlinkedEditConversationId,
  startNewChatThunk,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const ComposerChipsBar = dynamic(
  () => import("./composerChipsBar").then((mod) => mod.ComposerChipsBar),
  { loading: () => null },
);

export const ComposerChipsSlot = memo(function ComposerChipsSlot({
  isImageMode,
  showTemplateChips,
  activeConnectors,
}: {
  isImageMode: boolean;
  showTemplateChips: boolean;
  activeConnectors: readonly McpConnectionPublic[];
}) {
  const dispatch = useAppDispatch();
  const activeGem = useAppSelector(selectActiveGem);
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const activeEditTargetImage = useAppSelector((state) =>
    isImageMode ? selectActiveEditTargetImage(state) : null,
  );
  const attachments = useAppSelector(
    showTemplateChips
      ? selectComposerNonImageAttachments
      : selectComposerAttachments,
  );

  const handleClearGem = useCallback(() => {
    dispatch(startNewChatThunk());
  }, [dispatch]);

  const handleDisableConnector = useCallback(
    (connectorId: string) => {
      dispatch(disableConnectorId(connectorId));
    },
    [dispatch],
  );

  const handleUnlinkEditImage = useCallback(
    (conversationId: string | null) => {
      dispatch(setUnlinkedEditConversationId(conversationId));
    },
    [dispatch],
  );

  const handleRemoveAttachment = useCallback(
    (attachmentId: string) => {
      dispatch(removeAttachmentThunk(attachmentId));
    },
    [dispatch],
  );

  const showEditTargetChip = isImageMode && Boolean(activeEditTargetImage);
  const hasChips =
    attachments.length > 0 ||
    Boolean(activeGem) ||
    showEditTargetChip ||
    activeConnectors.length > 0;

  if (!hasChips) return null;

  return (
    <ComposerChipsBar
      activeGem={activeGem}
      isImageMode={isImageMode}
      activeConnectors={activeConnectors}
      showEditTargetChip={showEditTargetChip}
      activeEditTargetImage={activeEditTargetImage}
      activeConversationId={activeConversationId}
      attachments={attachments}
      onClearGem={handleClearGem}
      onDisableConnector={handleDisableConnector}
      onUnlinkEditImage={handleUnlinkEditImage}
      onRemoveAttachment={handleRemoveAttachment}
    />
  );
});
