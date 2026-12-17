export interface MongoSrvOptions {
  resolveSrvFn?: (hostname: string) => Promise<Array<{ name: string; port: number }>>;
  resolveTxtFn?: (hostname: string) => Promise<string[][]>;
}

export interface MongoStdioEnv {
  MDB_MCP_CONNECTION_STRING: string;
}
