import { RequestContext } from "@mastra/core/request-context";
import { compactText, dedupeByUrl } from "../lib/utils";
import { IMAGE_ASPECT_RATIOS, type ImageAspectRatio } from "../providers/cloudflare-flux";
import { assertUserImageKey } from "../providers/s3";
import { devSearchTool } from "./dev-search";
import {
  getThreadImage,
  IMAGE_RUN_CONTEXT_KEY,
  imageTool,
  type ImageArtifact,
  type ImageRunContext,
  type ImageToolOutput,
} from "./image";
import { researchPaperTool } from "./research-paper";
import { scrapeUrlTool } from "./scrape";
import {
  WEB_SEARCH_MODE_KEY,
  WEB_SEARCH_MODES,
  webSearchTool,
  type WebSearchMode,
} from "./web-search";

export { IMAGE_ASPECT_RATIOS, WEB_SEARCH_MODES, type ImageAspectRatio, type WebSearchMode };

export const manualTools = {
  "web-search": webSearchTool,
  "dev-search": devSearchTool,
  "research-paper": researchPaperTool,
  "image": imageTool,
} as const;

export const tools = {
  ...manualTools,
  "scrape-url": scrapeUrlTool,
} as const;

export type ManualToolName = keyof typeof manualTools;
export type ToolName = keyof typeof tools;

export const MANUAL_TOOL_NAMES = Object.keys(manualTools) as ManualToolName[];

export interface ToolRuntimeConfig {
  session: { userId: string; threadId: string };
  searchMode: WebSearchMode;
  imageKey?: string;
  aspectRatio?: ImageAspectRatio;
}

export async function prepareToolRuntime(config: ToolRuntimeConfig): Promise<{
  requestContext: RequestContext;
  systemHint?: string;
}> {
  const safeImageKey = config.imageKey
    ? assertUserImageKey(config.imageKey, config.session.userId)
    : undefined;

  const activeImage = await getThreadImage(config.session);

  const imageRunCtx: ImageRunContext = {
    session: config.session,
    imageKey: safeImageKey,
    aspectRatio: config.aspectRatio,
    activeImage,
  };

  const requestContext = new RequestContext();
  requestContext.set(WEB_SEARCH_MODE_KEY, config.searchMode);
  requestContext.set(IMAGE_RUN_CONTEXT_KEY, imageRunCtx);

  let systemHint: string | undefined;
  if (safeImageKey || activeImage) {
    const ratioNote = activeImage?.aspectRatio ? ` (aspectRatio: ${activeImage.aspectRatio})` : "";
    const promptNote = activeImage?.prompt
      ? ` Current image description: "${compactText(activeImage.prompt, 180)}".`
      : " Current image was uploaded by the user.";
    systemHint = `Session state: An active image exists in this thread${ratioNote}.${promptNote} Use the \`image\` tool with action='edit' when modifying it, or action='generate' only if the user asks for an unrelated brand-new image.`;
  }

  return { requestContext, systemHint };
}

export type SourceArtifact = {
  title: string;
  url: string;
  snippet: string;
  [key: string]: unknown;
};

export function collectToolArtifacts(
  toolResults: ReadonlyArray<{ payload: { toolName?: string; result?: unknown } }>,
): { sources: SourceArtifact[]; images: ImageArtifact[] } {
  const rawSources: SourceArtifact[] = [];
  const images: ImageArtifact[] = [];

  for (const chunk of toolResults) {
    if (chunk.payload.toolName === "image") {
      const out = chunk.payload.result as ImageToolOutput | undefined;
      if (out?.image) images.push(out.image);
      continue;
    }
    const out = chunk.payload.result as { results?: SourceArtifact[] } | undefined;
    if (!Array.isArray(out?.results)) continue;

    if (chunk.payload.toolName === "scrape-url") {
      for (let i = 0; i < out.results.length; i++) {
        const item = out.results[i]!;
        rawSources.push({ title: item.title, url: item.url, snippet: item.snippet });
      }
    } else {
      rawSources.push(...out.results);
    }
  }

  return { sources: dedupeByUrl(rawSources), images };
}
