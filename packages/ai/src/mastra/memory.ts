import { Memory } from "@mastra/memory";
import { MongoDBStore } from "@mastra/mongodb";

export const DEFAULT_USER_WORKING_MEMORY_TEMPLATE = `# User Profile
- **Name / Role**:
- **Preferences & Response Style**:
- **Current Projects & Goals**:
- **Key Facts to Remember**:
`;

const DEFAULT_MAX_HISTORY_TOKENS = 16_000;
const DEFAULT_AT_MAX_REMOVE_TOKENS = 4_000;

export interface CreateSatyakiMemoryOptions {
  uri?: string;
  dbName?: string;
  enabled?: boolean;
  maxHistoryTokens?: number;
}

export interface SatyakiMemoryBundle {
  storage: MongoDBStore | null;
  memory: Memory | undefined;
  close(): Promise<void>;
}

export interface AgentMemoryTarget {
  threadId?: string;
  resourceId?: string;
  readOnly?: boolean;
}

function isTestEnvironment(): boolean {
  return process.env.NODE_ENV === "test";
}

export function createSatyakiMemory(
  options: CreateSatyakiMemoryOptions = {},
): SatyakiMemoryBundle {
  const uri = options.uri?.trim() || process.env.MONGODB_URI?.trim();
  const dbName =
    options.dbName?.trim() ||
    process.env.MONGODB_DB_NAME?.trim() ||
    "satyaki_pdf";

  const shouldEnable =
    options.enabled ?? (Boolean(uri) && (!isTestEnvironment() || Boolean(options.uri)));

  if (!shouldEnable || !uri) {
    return {
      storage: null,
      memory: undefined,
      async close() {},
    };
  }

  const maxTokens = options.maxHistoryTokens ?? DEFAULT_MAX_HISTORY_TOKENS;
  const storage = new MongoDBStore({
    id: "satyaki-mongodb",
    uri,
    dbName,
  });

  const memory = new Memory({
    storage,
    options: {
      lastMessages: 20,
      messageHistory: {
        maxTokens,
        atMaxRemoveTokens: Math.min(DEFAULT_AT_MAX_REMOVE_TOKENS, Math.floor(maxTokens / 4)),
      },
      workingMemory: {
        enabled: true,
        scope: "resource",
        template: DEFAULT_USER_WORKING_MEMORY_TEMPLATE,
      },
      generateTitle: false,
    },
  });

  return {
    storage,
    memory,
    async close() {
      try {
        await memory.settled();
      } finally {
        await storage.close();
      }
    },
  };
}

export function resolveAgentMemoryOption(
  memory: Memory | undefined,
  target?: AgentMemoryTarget,
) {
  const thread = target?.threadId?.trim();
  const resource = target?.resourceId?.trim();
  if (!memory || !thread || !resource) return undefined;
  return {
    thread,
    resource,
    ...(target?.readOnly ? { options: { readOnly: true } } : {}),
  };
}
