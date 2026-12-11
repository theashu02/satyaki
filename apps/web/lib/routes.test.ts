import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LandingPage } from "../components/landing/landingPage";
import { makeStore } from "../store";
import { prependConversation } from "../store/conversationsSlice";
import {
  clearAllHistoryThunk,
  startNewChatThunk,
  toggleTemporaryModeThunk,
} from "../store/workspaceThunks";
import {
  setActiveConversationId,
  setIsTemporaryMode,
} from "../store/workspaceUiSlice";
import {
  APP_ROUTES,
  NON_CHAT_WORKSPACE_SEGMENTS,
  decodeRouteParam,
  getConversationPath,
} from "./routes";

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
      gems: "/app/gems",
    });
    expect(getConversationPath("conv 123/abc")).toBe("/app/conv%20123%2Fabc");
    expect(decodeRouteParam("conv%20123%2Fabc")).toBe("conv 123/abc");
    expect(decodeRouteParam("%E0%A4%A")).toBe("%E0%A4%A");
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("image")).toBe(true);
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("library")).toBe(true);
    expect(NON_CHAT_WORKSPACE_SEGMENTS.has("gems")).toBe(true);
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

    expect(
      store.getState().conversations.items.some((c) => c.id === "conv-temp-1"),
    ).toBe(true);

    store.dispatch(toggleTemporaryModeThunk());
    expect(
      store.getState().conversations.items.some((c) => c.id === "conv-temp-1"),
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
    expect(
      store.getState().conversations.items.some((c) => c.id === "conv-temp-2"),
    ).toBe(false);

    store.dispatch(clearAllHistoryThunk());
    expect(store.getState().conversations.items).toEqual([]);
    expect(store.getState().composer.attachments).toEqual([]);
  });
});
