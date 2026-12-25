import { desc, eq } from "drizzle-orm";
import type { DrizzleDatabase } from "../client.js";
import { mcpConnectors } from "../schema/mcp-connectors.js";

export interface StoredMcpConnectorRecord {
  id: string;
  providerId: string;
  updatedAt: string;
}

export class DrizzleMcpConnectionStore<
  TRecord extends StoredMcpConnectorRecord = StoredMcpConnectorRecord,
> {
  constructor(private readonly db: DrizzleDatabase) {}

  async list(): Promise<TRecord[]> {
    const rows = await this.db
      .select({ record: mcpConnectors.record })
      .from(mcpConnectors)
      .orderBy(desc(mcpConnectors.updatedAt), desc(mcpConnectors.id));
    return rows.map((row) => row.record as unknown as TRecord);
  }

  async get(id: string): Promise<TRecord | null> {
    const rows = await this.db
      .select({ record: mcpConnectors.record })
      .from(mcpConnectors)
      .where(eq(mcpConnectors.id, id))
      .limit(1);
    const found = rows[0]?.record;
    return found ? (found as unknown as TRecord) : null;
  }

  async upsert(record: TRecord): Promise<TRecord> {
    const copy = structuredClone(record);
    await this.db
      .insert(mcpConnectors)
      .values({
        id: copy.id,
        providerId: copy.providerId,
        updatedAt: copy.updatedAt,
        record: copy as unknown as Record<string, unknown>,
      })
      .onConflictDoUpdate({
        target: mcpConnectors.id,
        set: {
          providerId: copy.providerId,
          updatedAt: copy.updatedAt,
          record: copy as unknown as Record<string, unknown>,
        },
      });
    return copy;
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(mcpConnectors)
      .where(eq(mcpConnectors.id, id))
      .returning({ id: mcpConnectors.id });
    return deleted.length > 0;
  }

  async flush(): Promise<void> {
    // Neon HTTP driver is stateless per query.
  }
}
