import { Valkey } from "iovalkey";

export function createValkeyClient(
  url = process.env.VALKEY_URL,
): InstanceType<typeof Valkey> {
  if (!url) {
    throw new Error("VALKEY_URL must be set before creating the Valkey client");
  }

  return new Valkey(url);
}
