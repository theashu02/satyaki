import type { ImageAspectRatio, ImageGenerationStage } from "@satyaki/types";

export interface GeminiGeneratedImage {
  id: string;
  originalPrompt: string;
  refinedPrompt: string | null;
  stage: ImageGenerationStage;
  imageUrl: string | null;
  key: string | null;
  error: string | null;
  aspectRatio?: ImageAspectRatio;
  steps?: number;
  seed?: number;
  contentType?: string;
  createdAt?: number;
  parentImageId?: string;
  sourceAttachmentName?: string;
}
