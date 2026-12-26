import { describe, expect, test } from "bun:test";
import { LiveMessagesStore } from "./liveMessagesStore";
import type { WorkspaceUIMessage } from "./uiMessageParts";

function createMessage(
  id: string,
  role: "user" | "assistant",
  text: string,
): WorkspaceUIMessage {
  return {
    id,
    role,
    parts: [{ type: "text", text }],
  };
}

describe("LiveMessagesStore", () => {
  test("notifies only the mutated message subscriber during streaming deltas", () => {
    const store = new LiveMessagesStore();
    const userMsg = createMessage("u1", "user", "Hello");
    const assistantMsg1 = createMessage("a1", "assistant", "Hi");
    const assistantMsg2 = createMessage("a1", "assistant", "Hi there!");

    let userCalls = 0;
    let assistantCalls = 0;
    let metaCalls = 0;

    const unsubUser = store.subscribeMessage("u1", () => {
      userCalls += 1;
    });
    const unsubAssistant = store.subscribeMessage("a1", () => {
      assistantCalls += 1;
    });
    const unsubMeta = store.subscribeMeta(() => {
      metaCalls += 1;
    });

    store.publish([userMsg, assistantMsg1]);
    expect(userCalls).toBe(1);
    expect(assistantCalls).toBe(1);
    expect(metaCalls).toBe(1);
    expect(store.getMeta().ids).toEqual(["u1", "a1"]);
    expect(store.getMeta().lastMessageId).toBe("a1");
    expect(store.getMeta().lastRole).toBe("assistant");
    expect(store.getMeta().rolesById.get("u1")).toBe("user");

    // Stream delta on a1 while keeping u1 reference identical.
    store.publish([userMsg, assistantMsg2]);
    expect(userCalls).toBe(1);
    expect(assistantCalls).toBe(2);
    expect(metaCalls).toBe(1);
    expect(store.getMessage("a1")).toBe(assistantMsg2);

    unsubUser();
    unsubAssistant();
    unsubMeta();

    // Removed message triggers notification for active listeners only.
    let afterUnsubCalls = 0;
    store.subscribeMessage("a1", () => {
      afterUnsubCalls += 1;
    });
    store.publish([userMsg]);
    expect(afterUnsubCalls).toBe(1);
    expect(store.getMessage("a1")).toBeUndefined();
    expect(store.getMeta().lastMessageId).toBe("u1");
    expect(store.getMeta().lastRole).toBe("user");
  });
});
