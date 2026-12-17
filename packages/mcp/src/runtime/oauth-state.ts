import { randomBytesWeb } from "../core/crypto.js";
import type { PendingOAuthState } from "../core/types.js";

const DEFAULT_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_OAUTH_STATES = 128;

/**
 * Bounded, TTL-cleaned store for in-flight OAuth PKCE authorization states.
 */
export class OAuthPendingStateRegistry {
  private readonly states = new Map<string, PendingOAuthState>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options?: { ttlMs?: number; maxEntries?: number }) {
    this.ttlMs = options?.ttlMs ?? DEFAULT_OAUTH_STATE_TTL_MS;
    this.maxEntries = options?.maxEntries ?? MAX_PENDING_OAUTH_STATES;
  }

  private ensureTimer(): void {
    if (this.sweepTimer || this.states.size === 0) return;
    this.sweepTimer = setInterval(() => {
      this.sweepExpired();
    }, Math.min(this.ttlMs, 60_000));
    this.sweepTimer.unref?.();
  }

  private maybeStopTimer(): void {
    if (this.states.size === 0 && this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  create(connectorId: string, redirectUri: string): PendingOAuthState {
    this.sweepExpired();
    while (this.states.size >= this.maxEntries) {
      const oldestKey = this.states.keys().next().value;
      if (!oldestKey) break;
      this.states.delete(oldestKey);
    }

    const state = randomBytesWeb(24).toString("base64url");
    const entry: PendingOAuthState = {
      state,
      connectorId,
      redirectUri,
      createdAt: Date.now(),
    };
    this.states.set(state, entry);
    this.ensureTimer();
    return entry;
  }

  consume(state: string): PendingOAuthState | null {
    this.sweepExpired();
    const entry = this.states.get(state);
    if (!entry) return null;
    this.states.delete(state);
    this.maybeStopTimer();
    return entry;
  }

  sweepExpired(now = Date.now()): void {
    for (const [key, value] of this.states.entries()) {
      if (now - value.createdAt > this.ttlMs) {
        this.states.delete(key);
      }
    }
    this.maybeStopTimer();
  }

  dispose(): void {
    this.states.clear();
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  get size(): number {
    return this.states.size;
  }
}
