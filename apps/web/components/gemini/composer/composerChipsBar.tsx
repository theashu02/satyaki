"use client";

import { memo } from "react";
import Image from "next/image";
import { Paperclip, Sparkles, X } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import type { McpConnectionPublic } from "@satyaki/types";
import type { GeminiToolOption } from "@/common/config/tools";
import type {
  GeminiAttachment,
  GeminiGem,
  GeminiGeneratedImage,
} from "@/common/types";
import { shouldBypassNextImageOptimization } from "@/components/images/imageUtils";
import { DocumentAttachmentChip } from "../pdf/documentAttachmentChip";
import { renderProviderIcon } from "../shared/mcpProviderIcon";
import { renderGeminiToolIcon } from "./uploadToolsMenu";

interface ComposerChipsBarProps {
  activeGem: GeminiGem | null;
  showTopToolChip: boolean;
  activeToolMeta: GeminiToolOption | null;
  isImageMode: boolean;
  activeConnectors: readonly McpConnectionPublic[];
  showEditTargetChip: boolean;
  activeEditTargetImage: GeminiGeneratedImage | null;
  activeConversationId: string | null;
  attachments: readonly GeminiAttachment[];
  onClearGem: () => void;
  onClearTool: () => void;
  onDisableConnector: (connectorId: string) => void;
  onUnlinkEditImage: (conversationId: string | null) => void;
  onRemoveAttachment: (attachmentId: string) => void;
}

export const ComposerChipsBar = memo(function ComposerChipsBar({
  activeGem,
  showTopToolChip,
  activeToolMeta,
  isImageMode,
  activeConnectors,
  showEditTargetChip,
  activeEditTargetImage,
  activeConversationId,
  attachments,
  onClearGem,
  onClearTool,
  onDisableConnector,
  onUnlinkEditImage,
  onRemoveAttachment,
}: ComposerChipsBarProps) {
  return (
    <div className="satyaki-composer-chips no-scrollbar flex w-full flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1">
      {activeGem ? (
        <Badge
          variant="secondary"
          className="h-7 gap-1.5 bg-gemini-surface px-3 text-xs font-medium text-gemini-text"
        >
          <Sparkles
            className="size-3.5"
            style={{ color: activeGem.accentColor }}
          />
          <span>Gem: {activeGem.name}</span>
          <button
            type="button"
            onClick={onClearGem}
            aria-label="Clear active Gem"
            className="rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <X className="size-3" />
          </button>
        </Badge>
      ) : null}

      {showTopToolChip && activeToolMeta ? (
        <Badge className="h-7 gap-1.5 bg-gemini-surface-active px-3 text-xs font-medium text-gemini-surface-active-fg">
          {renderGeminiToolIcon(activeToolMeta.id)}
          <span>{activeToolMeta.label}</span>
          <button
            type="button"
            onClick={onClearTool}
            aria-label={`Remove ${activeToolMeta.label}`}
            className="rounded-full p-0.5 hover:bg-foreground/10"
          >
            <X className="size-3" />
          </button>
        </Badge>
      ) : null}

      {!isImageMode
        ? activeConnectors.map((connector) => (
            <Badge
              key={connector.id}
              variant="secondary"
              className="h-7 shrink-0 gap-1.5 border border-gemini-accent/30 bg-gemini-surface px-2.5 text-xs font-medium text-gemini-text"
            >
              <span className="text-gemini-accent">
                {renderProviderIcon(connector.providerId, "size-3.5")}
              </span>
              <span className="max-w-36 truncate">{connector.name}</span>
              <button
                type="button"
                onClick={() => onDisableConnector(connector.id)}
                aria-label={`Disable ${connector.name} connector`}
                className="rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))
        : null}

      {showEditTargetChip && activeEditTargetImage?.imageUrl ? (
        <Badge
          variant="outline"
          className="h-7 max-w-60 gap-2 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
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
          <button
            type="button"
            onClick={() => onUnlinkEditImage(activeConversationId)}
            aria-label="Unlink latest image edit context"
            className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <X className="size-3" />
          </button>
        </Badge>
      ) : null}

      {attachments.map((file) =>
        file.documentUploadStage || file.documentAttachmentId ? (
          <DocumentAttachmentChip
            key={file.id}
            file={file}
            onRemove={onRemoveAttachment}
          />
        ) : (
          <Badge
            key={file.id}
            variant="outline"
            className="h-7 max-w-50 gap-2 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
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
            <button
              type="button"
              onClick={() => onRemoveAttachment(file.id)}
              aria-label={`Remove ${file.name}`}
              className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <X className="size-3" />
            </button>
          </Badge>
        ),
      )}
    </div>
  );
});
