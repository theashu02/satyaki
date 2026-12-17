export interface SlackNormalizedTokenResponse {
  access_token: string;
  token_type: "Bearer";
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export interface SlackMappedOAuthError {
  error: string;
  error_description: string;
}
