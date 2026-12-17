import {
  DEFAULT_REGISTRY,
  type RegisteredIntegrationsSnapshot,
} from "./registry.js";
import {
  McpConnectorManager,
  type McpConnectorManagerOptions,
} from "./runtime/pool.js";

export interface McpRuntimeInstance {
  readonly manager: McpConnectorManager;
  readonly registry: RegisteredIntegrationsSnapshot;
  dispose: () => Promise<void>;
}

export function createMcpServerRuntime(
  options?: McpConnectorManagerOptions,
): McpRuntimeInstance {
  const registry = options?.registry ?? DEFAULT_REGISTRY;
  const manager = new McpConnectorManager({ ...options, registry });
  return {
    manager,
    registry,
    dispose: () => manager.disposeAll(),
  };
}
