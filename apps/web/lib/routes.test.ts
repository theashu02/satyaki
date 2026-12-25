import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  APP_ROUTES,
  NON_CHAT_WORKSPACE_SEGMENTS,
  decodeRouteParam,
  getConversationPath,
  getPluginPath,
} from "../common";
import { LandingPage } from "../components/landing/landingPage";
import {
  appendAssistantDelta,
  clearAllHistoryThunk,
  conversationsReducer,
  makeStore,
  prependConversation,
  selectActiveConversationMessageIds,
  selectMessageById,
  setActiveConversationId,
  setIsTemporaryMode,
  startNewChatThunk,
  toggleTemporaryModeThunk,
} from "../store";

describe("workspace routes & cleanup", () => {
  test("APP_ROUTES defines canonical App Router paths with no legacy redirect aliases", () => {
    expect(APP_ROUTES).toEqual({
      landing: "/",
      chat: "/app",
      image: "/app/image",
      library: "/app/library",
      scheduled: "/app/scheduled",
      students: "/app/students",
      notebooks: "/app/notebooks",
      knowledgeBase: "/app/knowledge-base",
      knowledgeBaseCreate: "/app/knowledge-base/create",
      gems: "/app/gems",
      plugins: "/app/plugins",
    });
    expect(getConversationPath("conv 123/abc")).toBe("/app/conv%20123%2Fabc");
    expect(getPluginPath("notion")).toBe("/app/plugins/notion");
    expect(getPluginPath("custom server/v1")).toBe(
      "/app/plugins/custom%20server%2Fv1",
    );
    expect(decodeRouteParam("conv%20123%2Fabc")).toBe("conv 123/abc");
    expect(decodeRouteParam("%E0%A4%A")).toBe("%E0%A4%A");
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("image")).toBe(true);
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("library")).toBe(true);
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("gems")).toBe(true);
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("knowledge-base")).toBe(true);
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("plugins")).toBe(true);
  });

  test("LandingPage renders Satyaki hero and links to /app and /app/image", () => {
    const html = renderToStaticMarkup(createElement(LandingPage));
    expect(html).toContain("Satyaki");
    expect(html).toContain('href="/app"');
    expect(html).toContain('href="/app/image"');
    expect(html).toContain("Launch Chat Workspace");
  });

  test("starting new chat or toggling temporary mode prunes orphaned temporary conversations", () => {
    const store = makeStore();
    store.dispatch(setIsTemporaryMode(true));
    store.dispatch(
      prependConversation({
        id: "conv-temp-1",
        title: "Temporary chat",
        updatedAt: 1000,
        pinned: false,
        isTemporary: true,
        gemId: null,
        messages: [
          {
            id: "msg-temp-1",
            role: "user",
            content: "Secret note",
            createdAt: 1000,
          },
        ],
      }),
    );
    store.dispatch(setActiveConversationId("conv-temp-1"));

    expect(Boolean(store.getState().conversations.byId["conv-temp-1"])).toBe(
      true,
    );
    expect(
      Boolean(store.getState().conversations.messagesById["msg-temp-1"]),
    ).toBe(true);

    store.dispatch(toggleTemporaryModeThunk());
    expect(Boolean(store.getState().conversations.byId["conv-temp-1"])).toBe(
      false,
    );
    expect(
      Boolean(store.getState().conversations.messagesById["msg-temp-1"]),
    ).toBe(false);
    expect(store.getState().workspaceUi.activeConversationId).toBeNull();

    store.dispatch(
      prependConversation({
        id: "conv-temp-2",
        title: "Temporary chat",
        updatedAt: 2000,
        pinned: false,
        isTemporary: true,
        gemId: null,
        messages: [],
      }),
    );
    store.dispatch(startNewChatThunk());
    expect(Boolean(store.getState().conversations.byId["conv-temp-2"])).toBe(
      false,
    );

    store.dispatch(clearAllHistoryThunk());
    expect(store.getState().conversations.order).toEqual([]);
    expect(store.getState().conversations.byId).toEqual({});
    expect(store.getState().conversations.messagesById).toEqual({});
    expect(store.getState().composer.attachments).toEqual([]);
  });

  test("appendAssistantDelta updates keyed message in O(1) without invalidating order, byId, or sibling messages", () => {
    const store = makeStore();
    store.dispatch(
      prependConversation({
        id: "conv-stream-test",
        title: "Stream test",
        updatedAt: 5000,
        pinned: false,
        isTemporary: false,
        gemId: null,
        messages: [
          { id: "m-user", role: "user", content: "Hi", createdAt: 5000 },
          {
            id: "m-asst",
            role: "assistant",
            content: "Hello",
            createdAt: 5001,
            isStreaming: true,
          },
        ],
      }),
    );
    store.dispatch(setActiveConversationId("conv-stream-test"));

    const before = store.getState();
    const beforeOrder = before.conversations.order;
    const beforeById = before.conversations.byId;
    const beforeMessageIds = selectActiveConversationMessageIds(before);
    const beforeUserMsg = selectMessageById(before, "m-user");

    store.dispatch(
      appendAssistantDelta({
        conversationId: "conv-stream-test",
        messageId: "m-asst",
        delta: " world",
      }),
    );

    const after = store.getState();
    expect(after.conversations.order).toBe(beforeOrder);
    expect(after.conversations.byId).toBe(beforeById);
    expect(selectActiveConversationMessageIds(after)).toBe(beforeMessageIds);
    expect(selectMessageById(after, "m-user")).toBe(beforeUserMsg);
    expect(selectMessageById(after, "m-asst")?.content).toBe("Hello world");
  });

  test("conversationsReducer migrates legacy { items } HMR state cleanly to keyed { order, byId, messagesById }", () => {
    const legacyState = {
      items: [
        {
          id: "conv-legacy-1",
          title: "Legacy HMR chat",
          updatedAt: 9000,
          pinned: true,
          isTemporary: false,
          gemId: null,
          messages: [
            { id: "m-legacy-1", role: "user" as const, content: "Still here", createdAt: 9000 },
          ],
        },
      ],
      gems: [],
      settings: { customInstructions: "Keep brief", connectedApps: [] },
      hydrated: true,
    };

    const migrated = conversationsReducer(
      legacyState as unknown as Parameters<typeof conversationsReducer>[0],
      { type: "@@redux/REPLACE" },
    );

    expect(migrated.order).toEqual(["conv-legacy-1"]);
    expect(migrated.byId["conv-legacy-1"]?.title).toBe("Legacy HMR chat");
    expect(migrated.messagesById["m-legacy-1"]?.content).toBe("Still here");
  });
});
