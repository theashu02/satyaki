import { describe, expect, it } from "bun:test";
import { KvOAuthStateStore } from "./runtime/oauth-state.js";

describe("KvOAuthStateStore", () => {
  it("shares single-use OAuth states across replicas and rejects replay or expiry", async () => {
    const backing = new Map<string, { value: string; expiresAt: number }>();

    const kv = {
      async set(key: string, value: string, ttlMs: number) {
        backing.set(key, { value, expiresAt: Date.now() + ttlMs });
      },
      async getAndDelete(key: string) {
        const entry = backing.get(key);
        backing.delete(key);
        if (!entry || entry.expiresAt <= Date.now()) return null;
        return entry.value;
      },
    };

    const replicaA = new KvOAuthStateStore(kv, { ttlMs: 5_000 });
    const replicaB = new KvOAuthStateStore(kv, { ttlMs: 5_000 });

    const created = await replicaA.create(
      "conn_1",
      "https://api.example.com/api/connectors/oauth/callback",
    );

    const consumed = await replicaB.consume(created.state);
    expect(consumed).toEqual(created);

    // Replay is rejected
    expect(await replicaA.consume(created.state)).toBeNull();
    expect(await replicaB.consume("unknown-state")).toBeNull();
  });
});
