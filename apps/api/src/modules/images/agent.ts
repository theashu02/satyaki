import {
  convertToModelMessages,
  DEFAULT_CHAT_MODEL,
  getModel,
  runFlux2,
  runImageAgentStream,
  type ImageAspectRatio,
  type LanguageModel,
  type SatyakiHarness,
  type UIMessage,
} from "@satyaki/ai";
import {
  createImageChatStoreFromEnv,
  createImageTemplateStoreFromEnv,
  DUMMY_IMAGE_USER_ID,
  type ImageChatImageRef,
  type ImageChatMessage,
  type ImageChatSession,
  type ImageChatStore,
  type ImageTemplateStore,
} from "@satyaki/db/images";
import { extractLatestUserText } from "../../common/ai/ui-messages.js";
import { badRequestError } from "../../common/errors/app-error.js";
import { logger } from "../../common/logging/logger.js";
import { createS3ImageStorage, type ImageObjectStore } from "./storage.js";

export interface ImageAgentDeps {
  getModel: () => LanguageModel;
  runFlux2: typeof runFlux2;
  storage: ImageObjectStore;
  chatStore: ImageChatStore;
  templateStore: ImageTemplateStore;
  aiHarness?: SatyakiHarness;
  userId: string;
  sessionSecret?: string | null;
}

let defaultChatStore: ImageChatStore | null = null;
let defaultTemplateStore: ImageTemplateStore | null = null;

function getDefaultImageChatStore(): ImageChatStore {
  defaultChatStore ??= createImageChatStoreFromEnv();
  return defaultChatStore;
}

function getDefaultImageTemplateStore(): ImageTemplateStore {
  defaultTemplateStore ??= createImageTemplateStoreFromEnv();
  return defaultTemplateStore;
}

export async function closeDefaultImageChatStore(): Promise<void> {
  await defaultChatStore?.close?.();
  defaultChatStore = null;
}

export async function closeDefaultImageTemplateStore(): Promise<void> {
  await defaultTemplateStore?.close?.();
  defaultTemplateStore = null;
}

export function createLazyDefaultImageTemplateStore(): ImageTemplateStore {
  return {
    list: (category) => getDefaultImageTemplateStore().list(category),
    hasAsset: (filename) => getDefaultImageTemplateStore().hasAsset(filename),
    close: () => closeDefaultImageTemplateStore(),
  };
}

export function createLazyDefaultImageChatStore(): ImageChatStore {
  return {
    getSession: (userId, sessionId) =>
      getDefaultImageChatStore().getSession(userId, sessionId),
    listSessions: (userId, limit) =>
      getDefaultImageChatStore().listSessions(userId, limit),
    setLatestImage: (userId, sessionId, image) =>
      getDefaultImageChatStore().setLatestImage(userId, sessionId, image),
    appendMessages: (userId, sessionId, messages, options) =>
      getDefaultImageChatStore().appendMessages(
        userId,
        sessionId,
        messages,
        options,
      ),
    deleteSession: (userId, sessionId) =>
      getDefaultImageChatStore().deleteSession(userId, sessionId),
    listImages: (userId, params) =>
      getDefaultImageChatStore().listImages(userId, params),
    getImage: (userId, imageId) =>
      getDefaultImageChatStore().getImage(userId, imageId),
    removeImage: (userId, imageId) =>
      getDefaultImageChatStore().removeImage(userId, imageId),
    close: () => closeDefaultImageChatStore(),
  };
}

export function resolveImageAgentDeps(
  overrides: Partial<ImageAgentDeps> = {},
): ImageAgentDeps {
  return {
    getModel:
      overrides.getModel ??
      (() => getModel(DEFAULT_CHAT_MODEL, { disableReasoning: true })),
    runFlux2: overrides.runFlux2 ?? runFlux2,
    storage: overrides.storage ?? createS3ImageStorage(),
    chatStore: overrides.chatStore ?? createLazyDefaultImageChatStore(),
    templateStore:
      overrides.templateStore ?? createLazyDefaultImageTemplateStore(),
    aiHarness: overrides.aiHarness,
    userId: overrides.userId ?? DUMMY_IMAGE_USER_ID,
    sessionSecret: overrides.sessionSecret,
  };
}

function findLastImagePrompt(session: ImageChatSession | null): string | null {
  if (!session) return null;
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    const prompt = session.messages[i]?.image?.refinedPrompt;
    if (prompt) return prompt;
  }
  return null;
}

export async function runImageAgent(params: {
  sessionId: string;
  messages: UIMessage[];
  aspectRatio?: ImageAspectRatio;
  abortSignal?: AbortSignal;
  deps: ImageAgentDeps;
}): Promise<Response> {
  const { sessionId, messages, aspectRatio, abortSignal, deps } = params;
  const { userId, storage, chatStore } = deps;

  const latestUserContent = extractLatestUserText(messages);
  if (!latestUserContent) {
    throw badRequestError("At least one non-empty user message is required.");
  }

  const [existingSession, modelMessages] = await Promise.all([
    chatStore.getSession(userId, sessionId),
    convertToModelMessages(messages),
  ]);

  let latestImageKey = existingSession?.latestImageKey ?? null;
  let latestImageUrl = existingSession?.latestImageUrl ?? null;
  let turnImage: ImageChatImageRef | null = null;

  return runImageAgentStream({
    messages: modelMessages,
    hasLatestImage: Boolean(latestImageKey),
    lastImagePrompt: findLastImagePrompt(existingSession),
    aspectRatio,
    model: deps.getModel(),
    harness: deps.aiHarness,
    generate: deps.runFlux2,
    abortSignal,
    headers: { "X-Session-Id": sessionId },
    loadLatestImage: () =>
      latestImageKey ? storage.get(latestImageKey) : Promise.resolve(null),
    saveImage: async (asset) => {
      const imageId = crypto.randomUUID();
      const key = `images/${userId}/${sessionId}/${imageId}.${asset.ext}`;
      const url = await storage.put(key, asset.buffer, asset.contentType);

      const imageRef: ImageChatImageRef = {
        id: imageId,
        key,
        url,
        originalPrompt: asset.originalPrompt,
        refinedPrompt: asset.refinedPrompt,
        aspectRatio: asset.aspectRatio,
        action: asset.action,
        contentType: asset.contentType,
        createdAt: Date.now(),
      };

      latestImageKey = key;
      latestImageUrl = url;
      turnImage = imageRef;

      await chatStore.setLatestImage(userId, sessionId, {
        key,
        url,
        title: latestUserContent,
      });

      return { imageId, imageKey: key, imageUrl: url };
    },
    onFinish: async ({ text }) => {
      const now = Date.now();
      const assistantText =
        text.trim() || (turnImage ? `Image ${turnImage.action}.` : "");

      const newMessages: ImageChatMessage[] = [
        {
          id: crypto.randomUUID(),
          role: "user",
          content: latestUserContent,
          createdAt: now,
        },
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: assistantText,
          ...(turnImage ? { image: turnImage } : {}),
          createdAt: now + 1,
        },
      ];

      try {
        await chatStore.appendMessages(userId, sessionId, newMessages, {
          title: latestUserContent,
          ...(latestImageKey && latestImageUrl
            ? { latestImage: { key: latestImageKey, url: latestImageUrl } }
            : {}),
        });
      } catch (error) {
        logger.warn("Failed to persist image chat turn to MongoDB", {
          sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
  });
}
