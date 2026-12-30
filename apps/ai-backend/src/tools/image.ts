import type { RequestContext } from "@mastra/core/request-context";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { TOOL_DESCRIPTIONS } from "../config/descriptions";
import { env } from "../config/env";
import { MOCK_USER } from "../config/mock-user";
import { getValkey } from "../db";
import { refinePrompt } from "../lib/prompt-refiner";
import { BadRequestError } from "../lib/utils";
import { withLogging } from "../logger";
import {
  formatFluxError,
  IMAGE_ASPECT_RATIOS,
  runFluxImage,
  type ImageAspectRatio,
} from "../providers/cloudflare-flux";
import {
  detectImageFormat,
  getImageObject,
  inferAspectRatio,
  putImageObject,
  type ImageMimeType,
} from "../providers/s3";

export const IMAGE_RUN_CONTEXT_KEY = "imageRunContext";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const THREAD_IMAGE_TTL_SECONDS = 86_400; // 24 hours

export interface ThreadImageRef {
  imageKey: string;
  imageUrl: string;
  contentType: ImageMimeType;
  aspectRatio: ImageAspectRatio;
  prompt?: string;
}

export interface ImageRunContext {
  session: { userId: string; threadId: string };
  imageKey?: string;
  aspectRatio?: ImageAspectRatio;
  activeImage: ThreadImageRef | null;
}

const threadKey = (s: { userId: string; threadId: string }) =>
  `img:thread:${s.userId}:${s.threadId}`;

export async function saveThreadImage(
  session: { userId: string; threadId: string },
  ref: ThreadImageRef,
): Promise<void> {
  if (!env.VALKEY_URL) return;
  try {
    await getValkey().set(threadKey(session), JSON.stringify(ref), "EX", THREAD_IMAGE_TTL_SECONDS);
  } catch {
    // Non-fatal if Valkey is temporarily unreachable
  }
}

export async function getThreadImage(session: {
  userId: string;
  threadId: string;
}): Promise<ThreadImageRef | null> {
  if (!env.VALKEY_URL) return null;
  try {
    const raw = await getValkey().get(threadKey(session));
    return raw ? (JSON.parse(raw) as ThreadImageRef) : null;
  } catch {
    return null;
  }
}

export const uploadUserImage = withLogging(
  "tool.imageUpload",
  async (params: { bytes: Uint8Array; session: { userId: string; threadId: string } }) => {
    if (params.bytes.byteLength === 0) {
      throw new BadRequestError("Uploaded file is empty");
    }
    if (params.bytes.byteLength > MAX_UPLOAD_BYTES) {
      throw new BadRequestError("Uploaded image exceeds 10 MB limit");
    }

    const format = detectImageFormat(params.bytes);
    if (!format) {
      throw new BadRequestError("Unsupported image format. Please upload PNG, JPEG, or WEBP");
    }

    const aspectRatio = inferAspectRatio(params.bytes, format.ext);
    const stored = await putImageObject(params.session.userId, params.bytes, format);

    await saveThreadImage(params.session, {
      imageKey: stored.imageKey,
      imageUrl: stored.imageUrl,
      contentType: stored.contentType,
      aspectRatio,
    });

    return { ...params.session, ...stored, aspectRatio };
  },
  ({ bytes, session }) => ({ ...session, bytes: bytes.byteLength }),
);

const imageArtifactSchema = z.object({
  action: z.enum(["generated", "edited"]),
  imageId: z.string(),
  imageKey: z.string(),
  imageUrl: z.string(),
  originalPrompt: z.string(),
  refinedPrompt: z.string(),
  aspectRatio: z.enum(IMAGE_ASPECT_RATIOS),
});

export type ImageArtifact = z.infer<typeof imageArtifactSchema>;

const outputSchema = z.object({
  image: imageArtifactSchema.optional(),
  error: z.string().optional(),
});

export type ImageToolOutput = z.infer<typeof outputSchema>;

const executeImageAction = withLogging(
  "tool.image",
  async (params: {
    action: "generate" | "edit";
    prompt: string;
    requestedAspectRatio?: ImageAspectRatio;
    runCtx: ImageRunContext;
    signal?: AbortSignal;
  }): Promise<ImageArtifact> => {
    const { session, imageKey: overrideKey, activeImage } = params.runCtx;
    const isEdit = params.action === "edit" || Boolean(overrideKey);

    let referenceImage: Uint8Array | undefined;
    let referenceContentType: string | undefined;
    let targetRatio: ImageAspectRatio = params.requestedAspectRatio ?? "1:1";
    let refinedPrompt: string;

    if (isEdit) {
      const sameAsActive = overrideKey && overrideKey === activeImage?.imageKey;
      const targetKey = overrideKey ?? activeImage?.imageKey;

      if (!targetKey) {
        throw new BadRequestError(
          "No uploaded or previously generated image found in this session. Upload or generate an image first.",
        );
      }

      const priorPrompt = !overrideKey || sameAsActive ? activeImage?.prompt : undefined;
      const priorRatio = !overrideKey || sameAsActive ? activeImage?.aspectRatio : undefined;

      const [loaded, refined] = await Promise.all([
        getImageObject(targetKey),
        refinePrompt({
          prompt: params.prompt,
          preset: "image-edit",
          context: priorPrompt,
          signal: params.signal,
        }),
      ]);

      if (!loaded) {
        throw new BadRequestError("Reference image could not be found in storage.");
      }

      referenceImage = loaded.bytes;
      referenceContentType = loaded.format.contentType;
      targetRatio =
        params.requestedAspectRatio ??
        priorRatio ??
        inferAspectRatio(loaded.bytes, loaded.format.ext);
      refinedPrompt = refined;
    } else {
      refinedPrompt = await refinePrompt({
        prompt: params.prompt,
        preset: "image-generate",
        signal: params.signal,
      });
    }

    const generated = await runFluxImage({
      prompt: refinedPrompt,
      aspectRatio: targetRatio,
      referenceImage,
      referenceContentType,
      signal: params.signal,
    });

    const stored = await putImageObject(session.userId, generated.bytes, generated.format);
    const action = isEdit ? "edited" : "generated";

    await saveThreadImage(session, {
      imageKey: stored.imageKey,
      imageUrl: stored.imageUrl,
      contentType: stored.contentType,
      aspectRatio: targetRatio,
      prompt: refinedPrompt,
    });

    return {
      action,
      imageId: stored.imageId,
      imageKey: stored.imageKey,
      imageUrl: stored.imageUrl,
      originalPrompt: params.prompt,
      refinedPrompt,
      aspectRatio: targetRatio,
    };
  },
  (p) => ({
    action: p.runCtx.imageKey ? "edit" : p.action,
    aspectRatio: p.requestedAspectRatio ?? p.runCtx.activeImage?.aspectRatio ?? "1:1",
    threadId: p.runCtx.session.threadId,
  }),
);

function readImageRunContext(requestContext?: RequestContext): ImageRunContext {
  const ctx = requestContext?.get(IMAGE_RUN_CONTEXT_KEY) as ImageRunContext | undefined;
  return (
    ctx ?? {
      session: { userId: MOCK_USER.id, threadId: MOCK_USER.threadId },
      activeImage: null,
    }
  );
}

export const imageTool = createTool({
  id: "image",
  description: TOOL_DESCRIPTIONS.image.description,
  inputSchema: z.object({
    action: z.enum(["generate", "edit"]).describe(TOOL_DESCRIPTIONS.image.actionParam),
    prompt: z.string().trim().min(1).max(1_000).describe(TOOL_DESCRIPTIONS.image.promptParam),
    aspectRatio: z
      .enum(IMAGE_ASPECT_RATIOS)
      .optional()
      .describe(TOOL_DESCRIPTIONS.image.aspectRatioParam),
  }),
  outputSchema,
  execute: async (input, context) => {
    const signal = context?.abortSignal;
    if (signal?.aborted) throw signal.reason ?? new Error("Aborted");

    const runCtx = readImageRunContext(context?.requestContext);

    try {
      const image = await executeImageAction({
        action: input.action,
        prompt: input.prompt,
        requestedAspectRatio: runCtx.aspectRatio ?? input.aspectRatio,
        runCtx,
        signal,
      });
      return { image };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof BadRequestError) return { error: error.message };
      return { error: formatFluxError(error) };
    }
  },
});
