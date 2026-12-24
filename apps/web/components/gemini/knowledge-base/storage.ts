"use client";

import { useSyncExternalStore } from "react";
import type { KnowledgeBaseMode, MockKnowledgeBase } from "./constants";

const STORAGE_KEY = "satyaki.knowledge-bases.v1";
const EMPTY_KNOWLEDGE_BASES: readonly MockKnowledgeBase[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedList: readonly MockKnowledgeBase[] = EMPTY_KNOWLEDGE_BASES;
let storageListenerAttached = false;

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function handleWindowStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  cachedRaw = null;
  notifyListeners();
}

function isMockKnowledgeBase(value: unknown): value is MockKnowledgeBase {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.name === "string" &&
    (candidate.mode === "organize" || candidate.mode === "study") &&
    typeof candidate.createdAt === "string"
  );
}

function parseSnapshot(raw: string | null): readonly MockKnowledgeBase[] {
  if (!raw) return EMPTY_KNOWLEDGE_BASES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_KNOWLEDGE_BASES;
    const valid = parsed.filter(isMockKnowledgeBase);
    return valid.length > 0 ? valid : EMPTY_KNOWLEDGE_BASES;
  } catch {
    return EMPTY_KNOWLEDGE_BASES;
  }
}

export function readKnowledgeBases(): readonly MockKnowledgeBase[] {
  if (typeof window === "undefined") return EMPTY_KNOWLEDGE_BASES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedList = parseSnapshot(raw);
    }
    return cachedList;
  } catch {
    return EMPTY_KNOWLEDGE_BASES;
  }
}

function writeKnowledgeBases(next: readonly MockKnowledgeBase[]): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedList = next;
    notifyListeners();
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

export function addKnowledgeBase(params: {
  name: string;
  mode: KnowledgeBaseMode;
}): MockKnowledgeBase {
  const created: MockKnowledgeBase = {
    id: `kb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: params.name,
    mode: params.mode,
    createdAt: new Date().toISOString(),
  };
  writeKnowledgeBases([created, ...readKnowledgeBases()]);
  return created;
}

export function removeKnowledgeBase(id: string): void {
  const current = readKnowledgeBases();
  const next = current.filter((item) => item.id !== id);
  if (next.length !== current.length) {
    writeKnowledgeBases(next);
  }
}

function subscribeKnowledgeBases(callback: () => void): () => void {
  listeners.add(callback);
  if (typeof window !== "undefined" && !storageListenerAttached) {
    window.addEventListener("storage", handleWindowStorage);
    storageListenerAttached = true;
  }
  return () => {
    listeners.delete(callback);
    if (
      listeners.size === 0 &&
      storageListenerAttached &&
      typeof window !== "undefined"
    ) {
      window.removeEventListener("storage", handleWindowStorage);
      storageListenerAttached = false;
    }
  };
}

export function useKnowledgeBases(): readonly MockKnowledgeBase[] {
  return useSyncExternalStore(
    subscribeKnowledgeBases,
    readKnowledgeBases,
    () => EMPTY_KNOWLEDGE_BASES,
  );
}
