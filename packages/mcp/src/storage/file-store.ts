import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { resolveMcpStorePath } from "../core/config.js";
import type { McpConnectionRecord, McpConnectionStore } from "../core/types.js";

/**
 * Non-blocking atomic JSON file store for local development MCP connectors.
 * Serializes mutations through a promise tail without spawning worker threads.
 */
export class FileMcpConnectionStore implements McpConnectionStore {
  private readonly path: string;
  private cache?: Map<string, McpConnectionRecord>;
  private tail: Promise<void> = Promise.resolve();

  constructor(filePath?: string) {
    this.path = resolveMcpStorePath(filePath);
  }

  private async load(): Promise<Map<string, McpConnectionRecord>> {
    if (this.cache) return this.cache;
    const records = new Map<string, McpConnectionRecord>();
    try {
      const file = (await Bun.file(this.path).json()) as {
        records?: McpConnectionRecord[];
      };
      if (!Array.isArray(file?.records)) {
        throw new Error("Invalid MCP connector store.");
      }
      for (const record of file.records) {
        if (typeof record?.id === "string") {
          records.set(record.id, record);
        }
      }
    } catch (error) {
      if (
        !(error instanceof Error && "code" in error && error.code === "ENOENT")
      ) {
        throw error;
      }
    }
    this.cache = records;
    return records;
  }

  private async persist(
    records: Map<string, McpConnectionRecord>,
  ): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${crypto.randomUUID()}.tmp`;
    try {
      const contents = `${JSON.stringify(
        { version: 1, records: [...records.values()] },
        null,
        2,
      )}\n`;
      await writeFile(tmp, contents, { mode: 0o600, flag: "wx" });
      await rename(tmp, this.path);
    } finally {
      await unlink(tmp).catch(() => {});
    }
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn);
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }

  list(): Promise<McpConnectionRecord[]> {
    return this.enqueue(async () => {
      const records = await this.load();
      return [...records.values()].map((record) => structuredClone(record));
    });
  }

  get(id: string): Promise<McpConnectionRecord | null> {
    return this.enqueue(async () => {
      const records = await this.load();
      const found = records.get(id);
      return found ? structuredClone(found) : null;
    });
  }

  upsert(record: McpConnectionRecord): Promise<McpConnectionRecord> {
    const copy = structuredClone(record);
    return this.enqueue(async () => {
      const records = await this.load();
      records.set(copy.id, copy);
      try {
        await this.persist(records);
      } catch (error) {
        this.cache = undefined;
        throw error;
      }
      return structuredClone(copy);
    });
  }

  delete(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const records = await this.load();
      if (!records.delete(id)) return false;
      try {
        await this.persist(records);
      } catch (error) {
        this.cache = undefined;
        throw error;
      }
      return true;
    });
  }

  flush(): Promise<void> {
    return this.tail;
  }
}
