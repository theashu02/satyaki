import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { normalizeOAuthScopeString, resolveFetchLike } from "../../core/http.js";
import type {
  SlackMappedOAuthError,
  SlackNormalizedTokenResponse,
} from "./types.js";

function isSlackOAuthTokenUrl(input: string | URL): boolean {
  try {
    const parsed = typeof input === "string" ? new URL(input) : input;
    return (
      parsed.hostname === "slack.com" &&
      (parsed.pathname === "/api/oauth.v2.user.access" ||
        parsed.pathname === "/api/oauth.v2.access")
    );
  } catch {
    return false;
  }
}

function mapSlackOAuthError(slackError: string): SlackMappedOAuthError {
  switch (slackError) {
    case "bad_redirect_uri":
    case "oauth_authorization_url_mismatch":
      return {
        error: "invalid_request",
        error_description:
          "Slack rejected the redirect_uri. Add the exact Redirect URL from connector setup to your Slack App under OAuth & Permissions -> Redirect URLs.",
      };
    case "invalid_client_id":
    case "bad_client_secret":
    case "invalid_client":
      return {
        error: "invalid_client",
        error_description:
          "Invalid Slack OAuth Client ID or Client Secret. Verify your credentials in Slack App -> Basic Information.",
      };
    case "invalid_code":
    case "code_already_used":
      return {
        error: "invalid_grant",
        error_description:
          "Slack authorization code is invalid or expired. Please try authorizing again.",
      };
    case "invalid_scope":
    case "missing_scope":
      return {
        error: "invalid_scope",
        error_description:
          "One or more requested Slack scopes are not enabled on your Slack App. Update your User Token Scopes or adjust the scopes field.",
      };
    default:
      return {
        error: "invalid_grant",
        error_description: `Slack OAuth token exchange failed (${slackError}).`,
      };
  }
}

function normalizeSlackSuccessPayload(
  parsed: Record<string, unknown>,
): SlackNormalizedTokenResponse | null {
  const authedUser =
    parsed.authed_user && typeof parsed.authed_user === "object"
      ? (parsed.authed_user as Record<string, unknown>)
      : undefined;

  const accessToken =
    typeof parsed.access_token === "string" && parsed.access_token
      ? parsed.access_token
      : typeof authedUser?.access_token === "string"
        ? authedUser.access_token
        : undefined;
  if (!accessToken) return null;

  const refreshToken =
    typeof parsed.refresh_token === "string"
      ? parsed.refresh_token
      : typeof authedUser?.refresh_token === "string"
        ? authedUser.refresh_token
        : undefined;
  const expiresIn =
    typeof parsed.expires_in === "number"
      ? parsed.expires_in
      : typeof authedUser?.expires_in === "number"
        ? authedUser.expires_in
        : undefined;
  const rawScope =
    typeof parsed.scope === "string"
      ? parsed.scope
      : typeof authedUser?.scope === "string"
        ? authedUser.scope
        : undefined;
  const scope = normalizeOAuthScopeString(rawScope);

  return {
    access_token: accessToken,
    token_type: "Bearer",
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
    ...(expiresIn !== undefined ? { expires_in: expiresIn } : {}),
    ...(scope ? { scope } : {}),
  };
}

/**
 * Wraps fetch to normalize Slack's OAuth 2.1 token endpoint (`oauth.v2.user.access`),
 * which returns HTTP 200 with `{ ok: false, error }` on failures and may nest user
 * token fields inside `authed_user`.
 */
export function createSlackCompatibleOAuthFetch(
  baseFetch?: FetchLike,
): FetchLike {
  const underlying = resolveFetchLike(baseFetch);

  return async (input, init) => {
    const response = await underlying(input, init);
    if (!isSlackOAuthTokenUrl(input)) {
      return response;
    }

    const text = await response.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return new Response(text, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    }

    if (parsed.ok === false) {
      const code = typeof parsed.error === "string" ? parsed.error : "unknown_error";
      return new Response(JSON.stringify(mapSlackOAuthError(code)), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (parsed.ok === true) {
      const normalized = normalizeSlackSuccessPayload(parsed);
      if (normalized) {
        return new Response(JSON.stringify(normalized), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    return new Response(text, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };
}
