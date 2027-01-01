# Developer Authentication & OAuth 2.0 Credentials

Implemented in `src/lib/server/developers/devApps.ts` and `POST /api/v1/developers/oauth/token`.

## OAuth 2.0 `client_credentials` Flow
1. Sign in via Telebey's existing AUTHENTIC account system and create an app at `POST /api/v1/developers/apps`.
2. Receive `clientId` (`tb_sbx_...` or `tb_live_...`) and one-time `clientSecret` (`tbs_...`). **Only the SHA-256 hash of `clientSecret` is stored.**
3. Exchange credentials at `POST /api/v1/developers/oauth/token` (`grant_type: "client_credentials"`) for a 1-hour scoped Bearer token (`tb_tok_sbx_...` or `tb_tok_live_...`).
4. Rotate credentials anytime (`action: "rotate_secret"`)—all previously issued tokens for that application are immediately revoked.
5. Revoking an application (`action: "revoke"`) permanently invalidates both client credentials and active access tokens.
