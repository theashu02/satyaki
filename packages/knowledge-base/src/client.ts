import { PageIndexClient, type PageIndexClientConfig } from "@pageindex/sdk";

export function createPageIndexClient(
  config: PageIndexClientConfig = {},
): PageIndexClient {
  const apiKey = config.apiKey ?? Bun.env.PAGEINDEX_API_KEY;
  if (!apiKey) {
    throw new Error("Missing PAGEINDEX_API_KEY in environment.");
  }
  return new PageIndexClient({ ...config, apiKey });
}

export function createScopedPageIndexClient(folderId: string): PageIndexClient {
  return createPageIndexClient({ folderScope: folderId });
}
