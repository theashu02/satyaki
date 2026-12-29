import { describe, expect, it } from "bun:test";
import type { PageIndexClient } from "@pageindex/sdk";
import type { DocumentStorageAdapter } from "@satyaki/db/documents";
import { processDocument } from "./pipeline.js";
import { queryKnowledgeBase } from "./retrieval.js";
import { createPageIndexTools } from "./tools.js";
import {
  getUserDocumentPageImage,
  getUserFolderName,
  resetCachedUserFolderId,
} from "./user-scope.js";

function createFakeStorage(files: Record<string, Uint8Array>): DocumentStorageAdapter {
  return {
    backend: "local",
    generateOpaqueKey: () => "attachments/fake.pdf",
    putBytes: async () => {},
    getBytes: async (key) => {
      const bytes = files[key];
      if (!bytes) throw new Error(`Missing ${key}`);
      return bytes;
    },
    getByteRange: async () => ({ bytes: new Uint8Array(), totalSize: 0 }),
    stat: async () => ({ exists: true, size: 10 }),
    delete: async () => {},
    putJson: async () => {},
    getJson: async () => ({}) as never,
  };
}

describe("@satyaki/knowledge-base user scoping and indexing", () => {
  it("indexes documents into the user's dedicated PageIndex folder with outline waiting", async () => {
    const userId = "test_user_scope_1";
    await resetCachedUserFolderId(userId);

    const calls: {
      createdFolder?: string;
      submitOptions?: Record<string, unknown>;
      waitedDocId?: string;
      waitedOutlineDocId?: string;
    } = {};

    const fakeClient = {
      api: {
        listFolders: async () => ({ folders: [], total: 0 }),
        createFolder: async (opts: { name: string }) => {
          calls.createdFolder = opts.name;
          return { folder: { id: "fld_user_1", name: opts.name } };
        },
        submitDocument: async (
          _payload: Blob,
          _fileName: string,
          opts: Record<string, unknown>,
        ) => {
          calls.submitOptions = opts;
          return { doc_id: "pi_doc_1", name: "guide.pdf", status: "queued" };
        },
        waitDocument: async (docId: string) => {
          calls.waitedDocId = docId;
          return { id: docId, name: "guide.pdf", status: "completed", pageNum: 5 };
        },
        waitOutline: async (docId: string) => {
          calls.waitedOutlineDocId = docId;
          return {
            doc_id: docId,
            status: "completed",
            index_status: "completed",
            result: { pages: 5, outline: "p.1 Intro\np.2 Details" },
          };
        },
      },
      close: async () => {},
    } as unknown as PageIndexClient;

    const storage = createFakeStorage({
      "attachments/att_1.pdf": new TextEncoder().encode("%PDF-1.4\n%%EOF"),
    });

    const result = await processDocument(
      {
        storageKey: "attachments/att_1.pdf",
        fileName: "guide.pdf",
        userId,
        chatId: "conv_123",
      },
      { client: fakeClient, storage },
    );

    expect(calls.createdFolder).toBe(getUserFolderName(userId));
    expect(calls.submitOptions).toMatchObject({
      folderId: "fld_user_1",
      index: true,
      outlineStructure: "flat",
      tier: "standard",
    });
    expect(calls.submitOptions?.metadata).toBeUndefined();
    expect(calls.waitedDocId).toBe("pi_doc_1");
    expect(calls.waitedOutlineDocId).toBe("pi_doc_1");
    expect(result).toEqual({
      docId: "pi_doc_1",
      name: "guide.pdf",
      status: "completed",
      userId,
      folderId: "fld_user_1",
      duplicate: undefined,
      pageNum: 5,
      outlineReady: true,
    });
  });

  it("fast-paths empty user folders without querying other users' documents", async () => {
    const userId = "test_user_empty_2";
    await resetCachedUserFolderId(userId);
    let listedFolderId: string | undefined;

    const fakeClient = {
      api: {
        listFolders: async () => ({
          folders: [{ id: "fld_empty_2", name: getUserFolderName(userId) }],
          total: 1,
        }),
        listDocuments: async (opts?: { folderId?: string }) => {
          listedFolderId = opts?.folderId;
          return { documents: [], total: 0, limit: 50, offset: 0 };
        },
      },
      close: async () => {},
    } as unknown as PageIndexClient;

    const result = await queryKnowledgeBase({
      userId,
      messages: [{ role: "user", content: "What documents do I have?" }],
      client: fakeClient,
    });

    const response = result.toTextStreamResponse();
    expect(listedFolderId).toBe("fld_empty_2");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("No indexed documents were found");
  });

  it("prunes discovery tools in direct mode to eliminate redundant LLM round-trips", () => {
    const fakeClient = { tools: {} } as unknown as PageIndexClient;
    const directTools = createPageIndexTools("fld_1", { client: fakeClient, mode: "direct" });
    expect(Object.keys(directTools).sort()).toEqual([
      "pageindex_get_page_content",
      "pageindex_search_pages",
    ]);

    const fullTools = createPageIndexTools("fld_1", { client: fakeClient, mode: "full" });
    expect(Object.keys(fullTools)).toContain("pageindex_browse_documents");
    expect(Object.keys(fullTools)).toContain("pageindex_get_document_structure");
  });

  it("recovers automatically when a cached user folder was deleted remotely (404 Folder not found)", async () => {
    const userId = "test_user_stale_folder";
    await resetCachedUserFolderId(userId);

    let listFolderCalls = 0;
    let submitAttempts = 0;

    const fakeClient = {
      api: {
        listFolders: async () => {
          listFolderCalls += 1;
          if (listFolderCalls === 1) {
            return {
              folders: [{ id: "fld_stale", name: getUserFolderName(userId) }],
              total: 1,
            };
          }
          return { folders: [], total: 0 };
        },
        createFolder: async (opts: { name: string }) => ({
          folder: { id: "fld_fresh", name: opts.name },
        }),
        submitDocument: async (_payload: Blob, _fileName: string, opts: { folderId?: string }) => {
          submitAttempts += 1;
          if (opts.folderId === "fld_stale") {
            throw new Error("Folder not found.");
          }
          return { doc_id: "pi_doc_recovered", name: "doc.pdf", status: "queued" };
        },
        waitDocument: async (docId: string) => ({
          id: docId,
          name: "doc.pdf",
          status: "completed",
          pageNum: 3,
        }),
        waitOutline: async (docId: string) => ({
          doc_id: docId,
          status: "completed",
          index_status: "completed",
          result: { pages: 3, outline: "p.1 Title" },
        }),
      },
      close: async () => {},
    } as unknown as PageIndexClient;

    const storage = createFakeStorage({
      "attachments/att_stale.pdf": new TextEncoder().encode("%PDF-1.4\n%%EOF"),
    });

    const result = await processDocument(
      { storageKey: "attachments/att_stale.pdf", fileName: "doc.pdf", userId },
      { client: fakeClient, storage },
    );

    expect(submitAttempts).toBe(2);
    expect(result.folderId).toBe("fld_fresh");
    expect(result.docId).toBe("pi_doc_recovered");
  });

  it("fetches and caches user-scoped page images while blocking cross-folder access", async () => {
    const userId = "test_user_page_img";
    await resetCachedUserFolderId(userId);
    let pageImageCalls = 0;

    const fakeClient = {
      api: {
        listFolders: async () => ({
          folders: [{ id: "fld_img_1", name: getUserFolderName(userId) }],
          total: 1,
        }),
        listDocuments: async () => ({
          documents: [
            {
              id: "pi_owned",
              name: "paper.pdf",
              description: null,
              status: "completed",
              createdAt: "2026-12-27T00:00:00.000Z",
              pageNum: 5,
            },
          ],
          total: 1,
          limit: 50,
          offset: 0,
        }),
        getDocument: async (docId: string) => ({
          id: docId,
          name: "other.pdf",
          description: null,
          status: "completed",
          createdAt: "2026-12-27T00:00:00.000Z",
          pageNum: 5,
          folderId: "fld_someone_else",
        }),
        pageImage: async () => {
          pageImageCalls += 1;
          return new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
        },
      },
    } as unknown as PageIndexClient;

    // Owned document page -> returns image and caches subsequent reads
    const first = await getUserDocumentPageImage({
      userId,
      docId: "pi_owned",
      page: 3,
      client: fakeClient,
    });
    expect(first?.mimeType).toBe("image/jpeg");
    expect(first?.bytes).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));

    const second = await getUserDocumentPageImage({
      userId,
      docId: "pi_owned",
      page: 3,
      client: fakeClient,
    });
    expect(second?.bytes).toEqual(first?.bytes);
    expect(pageImageCalls).toBe(1);

    // Out-of-bounds page -> null without hitting pageImage
    const outOfBounds = await getUserDocumentPageImage({
      userId,
      docId: "pi_owned",
      page: 99,
      client: fakeClient,
    });
    expect(outOfBounds).toBeNull();
    expect(pageImageCalls).toBe(1);

    // Document belonging to another user's folder -> null
    const foreign = await getUserDocumentPageImage({
      userId,
      docId: "pi_other_user_doc",
      page: 1,
      client: fakeClient,
    });
    expect(foreign).toBeNull();
    expect(pageImageCalls).toBe(1);
  });
});
