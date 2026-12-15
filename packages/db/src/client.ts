import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { schema } from "./schema/index.js";

export type DrizzleDatabase = NeonHttpDatabase<typeof schema>;

export function createDb(
  databaseUrl = process.env.DATABASE_URL,
): DrizzleDatabase {
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL must be set before creating the database client",
    );
  }

  return drizzle(neon(databaseUrl), { schema });
}
