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
      className={cn("h-7 bg-gemini-surface text-xs text-gemini-text", className)}
    >
      {children}
      <Button
        onClick={onRemove}
        variant="ghost"
        className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
      >
        <X className="size-3" />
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
    <div className="satyaki-composer-chips no-scrollbar flex w-full flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1">
      {activeGem ? (
        <RemovableBadge
          variant="secondary"
          className="gap-1.5 px-3 font-medium"
          closeLabel="Clear active Gem"
          onRemove={onClearGem}
        >
          <Sparkles
            className="size-3.5"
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
              className="shrink-0 gap-1.5 border border-gemini-accent/30 px-2.5 font-medium"
              closeLabel={`Disable ${connector.name} connector`}
              onRemove={() => onDisableConnector(connector.id)}
            >
              <span className="text-gemini-accent">
                {renderProviderIcon(connector.providerId, "size-3.5")}
              </span>
              <span className="max-w-36 truncate">{connector.name}</span>
            </RemovableBadge>
          ))
        : null}

      {showEditTargetChip && activeEditTargetImage?.imageUrl ? (
        <RemovableBadge
          variant="outline"
          className="max-w-60 gap-2 border-gemini-border px-2.5 font-normal"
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
            className="size-4 rounded object-cover"
          />
          <span className="truncate">Editing latest result</span>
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
            className="max-w-50 gap-2 border-gemini-border px-2.5 font-normal"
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
                className="size-4 rounded object-cover"
              />
            ) : (
              <Paperclip className="size-3.5 shrink-0 text-gemini-text-muted" />
            )}
            <span className="truncate">{file.name}</span>
          </RemovableBadge>
        ),
      )}
    </div>
  );
});
