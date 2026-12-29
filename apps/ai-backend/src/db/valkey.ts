import { RedisClient } from "bun";
import { requireEnvKey } from "../config/env";
import { logger, withLogging } from "../logger";

const valkeyLog = logger.scoped("valkey");
let client: RedisClient | null = null;

export function getValkey(): RedisClient {
  if (!client) {
    client = new RedisClient(requireEnvKey("VALKEY_URL"), {
      connectionTimeout: 10_000,
      autoReconnect: true,
    });

    client.onclose = (error) => {
      valkeyLog.warn("disconnected", { reason: error?.message ?? "closed" });
    };
  }
  return client;
}

export const initValkey = withLogging("db.valkey.init", async (): Promise<void> => {
  const valkey = getValkey();
  if (!valkey.connected) await valkey.connect();
  await valkey.ping();
});

export const closeValkey = withLogging("db.valkey.close", (): void => {
  if (!client) return;
  client.close();
  client = null;
});
