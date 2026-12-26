import { describe, expect, it, spyOn } from "bun:test";
import { createApp } from "../app.js";
import type { RateLimitClient } from "./rate-limit.js";

describe("rate-limit plugin", () => {
  it("enforces request limits with headers and skips health/ready probes", async () => {
    const app = createApp({
      rateLimit: {
        enabled: true,
        maxRequests: 2,
        windowSeconds: 60,
        client: null,
      },
    });

    const headers = { "X-Forwarded-For": "203.0.113.10" };
    const r1 = await app.handle(
      new Request("http://localhost/api/connectors/catalog", { headers }),
    );
    expect(r1.status).toBe(200);
    expect(r1.headers.get("x-ratelimit-limit")).toBe("2");
    expect(r1.headers.get("x-ratelimit-remaining")).toBe("1");

    const r2 = await app.handle(
      new Request("http://localhost/api/connectors/catalog", { headers }),
    );
    expect(r2.status).toBe(200);
    expect(r2.headers.get("x-ratelimit-remaining")).toBe("0");

    const r3 = await app.handle(
      new Request("http://localhost/api/connectors/catalog", { headers }),
    );
    expect(r3.status).toBe(429);
    expect(r3.headers.get("retry-after")).toBe("60");
    const body = (await r3.json()) as { errorCode: string };
    expect(body.errorCode).toBe("RATE_LIMIT_EXCEEDED");

    // Health and readiness probes are exempt even after rate limit exhaustion.
    const healthRes = await app.handle(
      new Request("http://localhost/api/health", { headers }),
    );
    expect(healthRes.status).toBe(200);

    const readyRes = await app.handle(
      new Request("http://localhost/api/ready", { headers }),
    );
    expect(readyRes.status).toBe(200);
  });

  it("fails open when the distributed Valkey client errors transiently", async () => {
    const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
    const brokenClient = {
      async eval() {
        throw new Error("Valkey unreachable");
      },
    } as unknown as RateLimitClient;

    try {
      const app = createApp({
        rateLimit: {
          enabled: true,
          maxRequests: 1,
          windowSeconds: 60,
          client: brokenClient,
        },
      });

      const res = await app.handle(
        new Request("http://localhost/api/connectors/catalog", {
          headers: { "X-Forwarded-For": "198.51.100.7" },
        }),
      );
      expect(res.status).toBe(200);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
