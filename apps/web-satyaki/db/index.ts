import "server-only";
import { neon } from "@neondatabase/serverless";
import { lt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { getDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

let db: ReturnType<typeof createDb> | undefined;

function createDb() {
  return drizzle(neon(getDatabaseUrl()), { schema });
}

export function getDb() {
  return (db ??= createDb());
}

export async function purgeExpiredSessions() {
  await getDb().delete(schema.sessions).where(lt(schema.sessions.expires, new Date()));
}
