"use client";

import type { WorkspaceUIMessage } from "./uiMessageParts";

type Listener = () => void;

export interface LiveThreadMeta {
  readonly ids: readonly string[];
  readonly rolesById: ReadonlyMap<string, "user" | "assistant">;
  readonly lastMessageId: string | null;
  readonly lastRole: "user" | "assistant" | null;
}

const EMPTY_META: LiveThreadMeta = {
  ids: [],
  rolesById: new Map(),
  lastMessageId: null,
  lastRole: null,
};

function isSameIds(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export class LiveMessagesStore {
  private readonly messagesById = new Map<string, WorkspaceUIMessage>();
  private readonly messageListeners = new Map<string, Set<Listener>>();
  private readonly metaListeners = new Set<Listener>();
  private meta: LiveThreadMeta = EMPTY_META;

  getMessage = (messageId: string): WorkspaceUIMessage | undefined =>
    this.messagesById.get(messageId);

  getMeta = (): LiveThreadMeta => this.meta;

  subscribeMessage = (messageId: string, listener: Listener): (() => void) => {
    let listeners = this.messageListeners.get(messageId);
    if (!listeners) {
      listeners = new Set();
      this.messageListeners.set(messageId, listeners);
    }
    listeners.add(listener);
    return () => {
      const current = this.messageListeners.get(messageId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.messageListeners.delete(messageId);
      }
    };
  };

  subscribeMeta = (listener: Listener): (() => void) => {
    this.metaListeners.add(listener);
    return () => {
      this.metaListeners.delete(listener);
    };
  };

  publish(messages: readonly WorkspaceUIMessage[]): void {
    const nextIds: string[] = [];
    const nextRoles = new Map<string, "user" | "assistant">();
    const seen = new Set<string>();
    const changedIds: string[] = [];

    for (const msg of messages) {
      if (msg.role !== "user" && msg.role !== "assistant") continue;
      seen.add(msg.id);
      nextIds.push(msg.id);
      nextRoles.set(msg.id, msg.role);

      const prev = this.messagesById.get(msg.id);
      if (prev !== msg) {
        this.messagesById.set(msg.id, msg);
        changedIds.push(msg.id);
      }
    }

    for (const existingId of this.messagesById.keys()) {
      if (!seen.has(existingId)) {
        this.messagesById.delete(existingId);
        changedIds.push(existingId);
      }
    }

    const lastMessageId = nextIds[nextIds.length - 1] ?? null;
    const lastRole = lastMessageId ? (nextRoles.get(lastMessageId) ?? null) : null;
    const metaChanged =
      !isSameIds(this.meta.ids, nextIds) ||
      this.meta.lastMessageId !== lastMessageId ||
      this.meta.lastRole !== lastRole;

    if (metaChanged) {
      this.meta = {
        ids: nextIds,
        rolesById: nextRoles,
        lastMessageId,
        lastRole,
      };
    }

    for (const id of changedIds) {
      const listeners = this.messageListeners.get(id);
      if (!listeners) continue;
      for (const listener of listeners) {
        listener();
      }
    }

    if (metaChanged) {
      for (const listener of this.metaListeners) {
        listener();
      }
    }
  }
}
