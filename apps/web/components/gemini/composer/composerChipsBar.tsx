"use client";

import { memo, type ReactNode } from "react";
import Image from "next/image";
import { Paperclip, Sparkles, X } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { McpConnectionPublic } from "@satyaki/types";
import type {
  GeminiAttachment,
  GeminiGem,
  GeminiGeneratedImage,
} from "@/common";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";
import { DocumentAttachmentChip } from "../pdf/documentAttachmentChip";
import { renderProviderIcon } from "../shared/mcpProviderIcon";
import { Button } from "@repo/ui/button";
import { COMPOSER_CHIPS_STYLES as s } from "@/css/composer.styles";

function RemovableBadge({
  variant,
  className,
  closeLabel,
  onRemove,
  children,
}: {
  variant: "secondary" | "outline";
  className?: string;
  closeLabel: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <Badge
      variant={variant}
      className={cn(s.badgeBase, className)}
    >
      {children}
      <Button
        onClick={onRemove}
        variant="ghost"
        className={s.removeBtn}
      >
        <X className={s.removeIcon} />
      </Button>
    </Badge>
  );
}

interface ComposerChipsBarProps {
  activeGem: GeminiGem | null;
  isImageMode: boolean;
  activeConnectors: readonly McpConnectionPublic[];
  showEditTargetChip: boolean;
  activeEditTargetImage: GeminiGeneratedImage | null;
  activeConversationId: string | null;
  attachments: readonly GeminiAttachment[];
  onClearGem: () => void;
  onDisableConnector: (connectorId: string) => void;
  onUnlinkEditImage: (conversationId: string | null) => void;
  onRemoveAttachment: (attachmentId: string) => void;
}

export const ComposerChipsBar = memo(function ComposerChipsBar({
  activeGem,
  isImageMode,
  activeConnectors,
  showEditTargetChip,
  activeEditTargetImage,
  activeConversationId,
  attachments,
  onClearGem,
  onDisableConnector,
  onUnlinkEditImage,
  onRemoveAttachment,
}: ComposerChipsBarProps) {
  return (
    <div className={s.bar}>
      {activeGem ? (
        <RemovableBadge
          variant="secondary"
          className={s.gemBadge}
          closeLabel="Clear active Gem"
          onRemove={onClearGem}
        >
          <Sparkles
            className={s.gemIcon}
            style={{ color: activeGem.accentColor }}
          />
          <span>Gem: {activeGem.name}</span>
        </RemovableBadge>
      ) : null}

      {!isImageMode
        ? activeConnectors.map((connector) => (
            <RemovableBadge
              key={connector.id}
              variant="secondary"
              className={s.connectorBadge}
              closeLabel={`Disable ${connector.name} connector`}
              onRemove={() => onDisableConnector(connector.id)}
            >
              <span className={s.connectorIcon}>
                {renderProviderIcon(connector.providerId, s.gemIcon)}
              </span>
              <span className={s.connectorName}>{connector.name}</span>
            </RemovableBadge>
          ))
        : null}

      {showEditTargetChip && activeEditTargetImage?.imageUrl ? (
        <RemovableBadge
          variant="outline"
          className={s.editTargetBadge}
          closeLabel="Unlink latest image edit context"
          onRemove={() => onUnlinkEditImage(activeConversationId)}
        >
          <Image
            src={activeEditTargetImage.imageUrl}
            alt={activeEditTargetImage.originalPrompt}
            width={16}
            height={16}
            unoptimized={shouldBypassNextImageOptimization(
              activeEditTargetImage.imageUrl,
            )}
            className={s.thumb}
          />
          <span className={s.truncate}>Editing latest result</span>
        </RemovableBadge>
      ) : null}

      {attachments.map((file) =>
        file.documentUploadStage || file.documentAttachmentId ? (
          <DocumentAttachmentChip
            key={file.id}
            file={file}
            onRemove={onRemoveAttachment}
          />
        ) : (
          <RemovableBadge
            key={file.id}
            variant="outline"
            className={s.attachmentBadge}
            closeLabel={`Remove ${file.name}`}
            onRemove={() => onRemoveAttachment(file.id)}
          >
            {file.previewUrl ? (
              <Image
                src={file.previewUrl}
                alt={file.name}
                width={16}
                height={16}
                unoptimized
                className={s.thumb}
              />
            ) : (
              <Paperclip className={s.paperclip} />
            )}
            <span className={s.truncate}>{file.name}</span>
          </RemovableBadge>
        ),
      )}
    </div>
  );
});
