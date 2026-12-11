import type { McpAuthMode, McpProviderId, McpTransportKind } from "@satyaki/types";
import { t } from "elysia";

const McpProviderIdSchema = t.Union([
  t.Literal("database"),
  t.Literal("notion"),
  t.Literal("linear"),
  t.Literal("slack"),
  t.Literal("figma"),
  t.Literal("github"),
  t.Literal("custom"),
]);

const McpTransportKindSchema = t.Union([t.Literal("http"), t.Literal("stdio")]);

const McpAuthModeSchema = t.Union([
  t.Literal("oauth"),
  t.Literal("token"),
  t.Literal("headers"),
  t.Literal("stdio"),
]);

export const CreateConnectorBodySchema = t.Object({
  providerId: McpProviderIdSchema,
  presetId: t.Optional(t.String({ minLength: 1 })),
  name: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
  transport: t.Optional(McpTransportKindSchema),
  authMode: t.Optional(McpAuthModeSchema),
  url: t.Optional(t.String()),
  command: t.Optional(t.String()),
  args: t.Optional(t.Array(t.String())),
  bearerToken: t.Optional(t.String()),
  oauthClientId: t.Optional(t.String()),
  oauthClientSecret: t.Optional(t.String()),
  oauthScopes: t.Optional(t.String()),
  headers: t.Optional(t.Record(t.String(), t.String())),
  env: t.Optional(t.Record(t.String(), t.String())),
  enabled: t.Optional(t.Boolean()),
  testOnCreate: t.Optional(t.Boolean()),
});

export interface CreateConnectorBody {
  providerId: McpProviderId;
  presetId?: string;
  name?: string;
  transport?: McpTransportKind;
  authMode?: McpAuthMode;
  url?: string;
  command?: string;
  args?: string[];
  bearerToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  enabled?: boolean;
  testOnCreate?: boolean;
}

export const UpdateConnectorBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
  enabled: t.Optional(t.Boolean()),
  url: t.Optional(t.String()),
  command: t.Optional(t.String()),
  args: t.Optional(t.Array(t.String())),
  authMode: t.Optional(McpAuthModeSchema),
  bearerToken: t.Optional(t.String()),
  oauthClientId: t.Optional(t.String()),
  oauthClientSecret: t.Optional(t.String()),
  oauthScopes: t.Optional(t.String()),
  headers: t.Optional(t.Record(t.String(), t.String())),
  env: t.Optional(t.Record(t.String(), t.String())),
});

export interface UpdateConnectorBody {
  name?: string;
  enabled?: boolean;
  url?: string;
  command?: string;
  args?: string[];
  authMode?: McpAuthMode;
  bearerToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

export const ConnectorIdParamsSchema = t.Object({
  id: t.String({ minLength: 1 }),
});

export const StartOAuthBodySchema = t.Optional(
  t.Object({
    callbackOrigin: t.Optional(t.String()),
  }),
);
