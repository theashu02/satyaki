import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { GeminiConversation } from "@/common/types";
import { STORAGE_KEYS } from "@/common/utils/storage";
import { makeStore } from "@/store";
import { finishStream, startStream } from "@/store/slices/chatStreamSlice";
import { setDraft } from "@/store/slices/composerSlice";
import {
  addGem,
  appendAssistantDelta,
  hydrateWorkspaceData,
  prependConversation,
  setCustomInstructions,
} from "@/store/slices/conversations";
import { subscribeWorkspacePersistence } from "./workspacePersistence";

const conversation: GeminiConversation = {
  id: "persistence-chat",
  title: "Persistence test",
  updatedAt: 1,
  pinned: false,
  isTemporary: false,
  isTask: false,
  gemId: null,
  messages: [{ id: "answer", role: "assistant", content: "", createdAt: 1 }],
};

describe("workspace persistence", () => {
  let originalWindow: PropertyDescriptor | undefined;
  let store: ReturnType<typeof makeStore>;
  let dispose: (() => void) | undefined;
  let events: EventTarget;
  let timers: Map<number, () => void>;
  let idleTasks: Map<number, () => void>;
  let writes: Array<{ key: string; value: string }>;

  const runTasks = (tasks: Map<number, () => void>) => {
    const callbacks = [...tasks.values()];
    tasks.clear();
    for (const callback of callbacks) callback();
  };

  const start = () => {
    dispose = subscribeWorkspacePersistence(store);
  };

  const readConversations = (): GeminiConversation[] => {
    const write = [...writes]
      .reverse()
      .find((item) => item.key === STORAGE_KEYS.conversations);
    if (!write) throw new Error("No conversations were persisted.");
    return JSON.parse(write.value);
  };

  beforeEach(() => {
    originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    events = new EventTarget();
    timers = new Map();
    idleTasks = new Map();
    writes = [];
    dispose = undefined;
    let nextId = 0;

    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        setTimeout(callback: () => void) {
          const id = ++nextId;
          timers.set(id, callback);
          return id;
        },
        clearTimeout(id: number) {
          timers.delete(id);
        },
        requestIdleCallback(callback: () => void) {
          const id = ++nextId;
          idleTasks.set(id, callback);
          return id;
        },
        cancelIdleCallback(id: number) {
          idleTasks.delete(id);
        },
        addEventListener: events.addEventListener.bind(events),
        removeEventListener: events.removeEventListener.bind(events),
        localStorage: {
          setItem(key: string, value: string) {
            writes.push({ key, value });
          },
        },
      },
    });

    store = makeStore();
    store.dispatch(hydrateWorkspaceData({ conversations: [conversation] }));
  });

  afterEach(() => {
    dispose?.();
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  });

  test("does not rewrite hydrated data or persist composer-only updates", () => {
    start();
    store.dispatch(setDraft("Draft only"));
    events.dispatchEvent(new Event("pagehide"));
    expect(writes).toHaveLength(0);
    expect(timers.size + idleTasks.size).toBe(0);
  });

  test("coalesces settings updates into one idle write of the latest value", () => {
    start();
    store.dispatch(setCustomInstructions("First"));
    store.dispatch(setCustomInstructions("Latest"));
    store.dispatch(setDraft("Unrelated"));
    expect(writes).toHaveLength(0);
    expect(idleTasks.size).toBe(1);

    runTasks(idleTasks);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]!.value).customInstructions).toBe("Latest");
    events.dispatchEvent(new Event("pagehide"));
    expect(writes).toHaveLength(1);
  });

  test("flushes pending gems and settings on pagehide, cancelling idle callbacks", () => {
    start();
    store.dispatch(setCustomInstructions("Save before leaving"));
    store.dispatch(
      addGem({
        id: "new-gem",
        name: "Test gem",
        description: "Test",
        instruction: "Test",
        accentColor: "var(--gemini-brand-blue)",
        icon: "code",
      }),
    );
    expect(idleTasks.size).toBe(2);

    events.dispatchEvent(new Event("pagehide"));
    expect(writes.map((item) => item.key).sort()).toEqual(
      [STORAGE_KEYS.gems, STORAGE_KEYS.settings].sort(),
    );
    expect(idleTasks.size).toBe(0);
    events.dispatchEvent(new Event("pagehide"));
    expect(writes).toHaveLength(2);
  });

  test("flushes the latest streaming text even when no write was scheduled", () => {
    start();
    store.dispatch(
      startStream({
        prompt: "Test",
        modelId: "test-model",
        conversationId: conversation.id,
        messageId: "answer",
      }),
    );
    store.dispatch(
      appendAssistantDelta({
        conversationId: conversation.id,
        messageId: "answer",
        delta: "Partial response",
      }),
    );
    expect(timers.size + idleTasks.size).toBe(0);
    expect(writes).toHaveLength(0);

    events.dispatchEvent(new Event("pagehide"));
    expect(readConversations()[0]?.messages[0]?.content).toBe(
      "Partial response",
    );
    expect(readConversations()[0]?.messages[0]?.isStreaming).toBe(false);
  });

  test("suspends a queued conversation write during streaming and resumes on stop", () => {
    start();
    store.dispatch(
      prependConversation({ ...conversation, id: "queued-chat", messages: [] }),
    );
    expect(timers.size).toBe(1);
    store.dispatch(
      startStream({
        prompt: "Test",
        modelId: "test-model",
        conversationId: conversation.id,
        messageId: "answer",
      }),
    );
    expect(timers.size + idleTasks.size).toBe(0);
    expect(writes).toHaveLength(0);

    // The stream can end without a token; the original queued write must survive.
    store.dispatch(finishStream());
    expect(timers.size).toBe(1);
    runTasks(timers);
    runTasks(idleTasks);
    expect(readConversations().map((item) => item.id)).toEqual([
      "queued-chat",
      conversation.id,
    ]);
  });

  test("debounces message changes and flushes before an idle callback runs", () => {
    start();
    for (const delta of ["One", " two"]) {
      store.dispatch(
        appendAssistantDelta({
          conversationId: conversation.id,
          messageId: "answer",
          delta,
        }),
      );
    }
    expect(timers.size).toBe(1);
    runTasks(timers);
    expect(idleTasks.size).toBe(1);
    events.dispatchEvent(new Event("pagehide"));
    expect(readConversations()[0]?.messages[0]?.content).toBe("One two");
    expect(timers.size + idleTasks.size).toBe(0);
  });

  test("flushes on disposal and removes subscriptions, listeners, and timers", () => {
    start();
    store.dispatch(setCustomInstructions("Persist on unmount"));
    store.dispatch(
      appendAssistantDelta({
        conversationId: conversation.id,
        messageId: "answer",
        delta: "Final text",
      }),
    );
    dispose?.();
    dispose = undefined;
    expect(writes).toHaveLength(2);
    expect(timers.size + idleTasks.size).toBe(0);

    store.dispatch(setCustomInstructions("No subscriber"));
    events.dispatchEvent(new Event("pagehide"));
    expect(writes).toHaveLength(2);
    expect(timers.size + idleTasks.size).toBe(0);

    start();
    events.dispatchEvent(new Event("pagehide"));
    expect(writes).toHaveLength(2);
  });

  test("never overwrites storage before workspace hydration", () => {
    store = makeStore();
    start();
    store.dispatch(setCustomInstructions("Not yet hydrated"));
    events.dispatchEvent(new Event("pagehide"));
    expect(writes).toHaveLength(0);
    expect(timers.size + idleTasks.size).toBe(0);
  });
});
