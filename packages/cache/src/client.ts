import { Valkey } from "iovalkey";

export function createValkeyClient(
  url = process.env.VALKEY_URL,
): InstanceType<typeof Valkey> {
  if (!url) {
    throw new Error("VALKEY_URL must be set before creating the Valkey client");
  }

  return new Valkey(url, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: false,
  });
}

export async function pingValkey(
  client: { ping(): Promise<string> },
  timeoutMs = 2_000,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      client.ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Valkey ping timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
        timer.unref?.();
      }),
    ]);
    return result === "PONG";
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
