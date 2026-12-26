"use client";

import { memo } from "react";
import dynamic from "next/dynamic";
import { isTextUIPart } from "ai";
import { Skeleton } from "@repo/ui/skeleton";
import type { GeminiGeneratedImage } from "@/common";
import {
  deriveImageFromToolPart,
  isImageToolPart,
  type WorkspaceUIMessagePart,
} from "@/hooks/chat/uiMessageParts";

export const MarkdownContent = dynamic(
  () => import("./markdownContent").then((mod) => mod.MarkdownContent),
  {
    loading: () => (
      <div className="space-y-2 py-1">
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-4 w-1/2 rounded" />
      </div>
    ),
  },
);

const ImageGenerationCard = dynamic(
  () =>
    import("@/components/images/imageGenerationCard").then(
      (mod) => mod.ImageGenerationCard,
    ),
  {
    loading: () => <Skeleton className="h-72 w-full max-w-md rounded-3xl" />,
  },
);

export const McpToolCard = dynamic(
  () => import("./mcpToolCard").then((mod) => mod.McpToolCard),
  {
    loading: () => <Skeleton className="mb-3 h-14 w-full rounded-2xl" />,
  },
);

export const DocumentArtifactMessageCard = dynamic(
  () =>
    import("../pdf/documentArtifactMessageCard").then(
      (mod) => mod.DocumentArtifactMessageCard,
    ),
  {
    loading: () => (
      <Skeleton className="mt-3 h-16 w-full max-w-md rounded-md" />
    ),
  },
);

interface AssistantMessagePartsProps {
  messageId: string;
  parts: readonly WorkspaceUIMessagePart[];
  isStreaming: boolean;
  hasImageToolPart: boolean;
  persistedImage?: GeminiGeneratedImage;
  derivedImage?: GeminiGeneratedImage;
  onRetryImage: () => void;
  onEditImage: () => void;
  onOpenCodeInCanvas: (code: string, language: string) => void;
}

export const AssistantMessageParts = memo(function AssistantMessageParts({
  messageId,
  parts,
  isStreaming,
  hasImageToolPart,
  persistedImage,
  derivedImage,
  onRetryImage,
  onEditImage,
  onOpenCodeInCanvas,
}: AssistantMessagePartsProps) {
  const imageFallback = {
    id: persistedImage?.id ?? messageId,
    originalPrompt: persistedImage?.originalPrompt ?? "",
    aspectRatio: persistedImage?.aspectRatio,
    steps: persistedImage?.steps,
    parentImageId: persistedImage?.parentImageId,
    sourceAttachmentName: persistedImage?.sourceAttachmentName,
  };

  return (
    <>
      {!hasImageToolPart && derivedImage ? (
        <ImageGenerationCard
          item={derivedImage}
          aspectRatio={derivedImage.aspectRatio}
          onRetry={onRetryImage}
          onEdit={onEditImage}
        />
      ) : null}

      {parts.map((part, index) => {
        if (isTextUIPart(part)) {
          if (!part.text) return null;
          return (
            <MarkdownContent
              key={`text-${index}`}
              content={part.text}
              isStreaming={isStreaming && index === parts.length - 1}
              onOpenCodeInCanvas={onOpenCodeInCanvas}
            />
          );
        }

        if (isImageToolPart(part)) {
          const imageItem = deriveImageFromToolPart(part, imageFallback);
          if (!imageItem) return null;

          return (
            <ImageGenerationCard
              key={`tool-${part.toolCallId}`}
              item={imageItem}
              aspectRatio={imageItem.aspectRatio}
              onRetry={onRetryImage}
              onEdit={
                part.state === "output-available" ? onEditImage : undefined
              }
            />
          );
        }

        return null;
      })}
    </>
  );
});
