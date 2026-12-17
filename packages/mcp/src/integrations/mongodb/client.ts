import { Resolver, resolveSrv, resolveTxt } from "node:dns/promises";
import type { MongoSrvOptions } from "./types.js";

const FALLBACK_DNS_SERVERS = ["1.1.1.1", "8.8.8.8"];

async function resolveSrvAndTxtRecords(
  srvTarget: string,
  srvHost: string,
  options?: MongoSrvOptions,
): Promise<{ srvRecords: Array<{ name: string; port: number }>; txtRecords: string[][] } | null> {
  if (options?.resolveSrvFn) {
    const [srvRecords, txtRecords] = await Promise.all([
      options.resolveSrvFn(srvTarget),
      options.resolveTxtFn ? options.resolveTxtFn(srvHost).catch(() => []) : Promise.resolve([]),
    ]);
    return { srvRecords, txtRecords };
  }

  try {
    // Expand mongodb+srv:// in Bun where native DNS succeeds even when a spawned Node child's c-ares hits 127.0.0.1:53.
    const [srvRecords, txtRecords] = await Promise.all([
      resolveSrv(srvTarget),
      resolveTxt(srvHost).catch(() => []),
    ]);
    return { srvRecords, txtRecords };
  } catch {
    const fallback = new Resolver();
    fallback.setServers(FALLBACK_DNS_SERVERS);
    try {
      const [srvRecords, txtRecords] = await Promise.all([
        fallback.resolveSrv(srvTarget),
        fallback.resolveTxt(srvHost).catch(() => []),
      ]);
      return { srvRecords, txtRecords };
    } catch {
      return null;
    }
  }
}

export async function resolveMongoSrvConnectionString(
  rawUri: string,
  options?: MongoSrvOptions,
): Promise<string> {
  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith("mongodb+srv://")) {
    return rawUri;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return rawUri;
  }

  const srvHost = parsed.hostname;
  if (!srvHost) return rawUri;

  const resolved = await resolveSrvAndTxtRecords(`_mongodb._tcp.${srvHost}`, srvHost, options);
  if (!resolved || resolved.srvRecords.length === 0) {
    return rawUri;
  }

  const hostList = resolved.srvRecords
    .map((rec) => `${rec.name.replace(/\.$/, "")}:${rec.port || 27017}`)
    .join(",");

  const mergedParams = new URLSearchParams();
  mergedParams.set("tls", "true");

  for (const chunks of resolved.txtRecords) {
    const joined = chunks.join("").trim();
    if (!joined) continue;
    for (const [key, val] of new URLSearchParams(joined).entries()) {
      mergedParams.set(key, val);
    }
  }

  for (const [key, val] of parsed.searchParams.entries()) {
    mergedParams.set(key, val);
  }

  const authPart = parsed.username
    ? parsed.password
      ? `${parsed.username}:${parsed.password}@`
      : `${parsed.username}@`
    : "";
  const dbPath = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "/";
  const queryString = mergedParams.toString();
  return `mongodb://${authPart}${hostList}${dbPath}${queryString ? `?${queryString}` : ""}`;
}

export async function prepareMongoStdioEnv(
  env: Record<string, string>,
): Promise<Record<string, string>> {
  const mongoUri = env.MDB_MCP_CONNECTION_STRING;
  if (!mongoUri || !mongoUri.trim().toLowerCase().startsWith("mongodb+srv://")) {
    return env;
  }
  return {
    ...env,
    MDB_MCP_CONNECTION_STRING: await resolveMongoSrvConnectionString(mongoUri),
  };
}
