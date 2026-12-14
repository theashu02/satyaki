import { api } from "../client";

export type ApiHealthData = NonNullable<
  Awaited<ReturnType<typeof api.api.health.get>>["data"]
>;

export async function getApiHealth(
  signal?: AbortSignal,
): Promise<ApiHealthData> {
  const response = await api.api.health.get({ fetch: { signal } });
  if (response.error) {
    throw new Error(`API health request failed (${response.status})`);
  }
  return response.data;
}
