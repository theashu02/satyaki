export interface ModelDefinition {
  id: string;
  provider: string;
  capabilities: readonly string[];
}

export const modelRegistry: readonly ModelDefinition[] = [];
