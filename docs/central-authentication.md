# Central authentication (auth.diraco.com)

The public website (`apps/web`) has no login, registration or password logic of its own.
Every sign-in goes through the central DIRACO authentication platform,
[ArabicDiraco/arabicdiraco.auth](https://github.com/ArabicDiraco/arabicdiraco.auth),
using its official SDK (`@prysel/sso`, copied unchanged into `packages/prysel-sso`, see its `SOURCE.md`).

```
apps/web (diraco.com)  ──SDK──▶  auth API  ──▶  central user database
        ▲                            │
        └──── browser redirect ◀── auth.diraco.com (login, sign-up, consent)
```

The DIRACO corporate website (`apps/diraco`) uses the same flow for the **Log in** link in its navbar, see [below](#diraco-corporate-website-appsdiraco).

The CMS (`apps/admin`) still signs editors in through the Arabic Diraco API. That is a separate staff login and was not part of this change.

## Sign-in flow

1. **Log in** on the website (or any page that needs a signed-in user) goes to `/login`, which forwards to `/auth/login?redirectTo=<page>`.
2. `/auth/login` creates a random `state` and a PKCE pair (S256), keeps both in a 15-minute
   `HttpOnly`, `SameSite=Lax` cookie limited to `/auth`, and asks the auth API for an authorization
   session, sending the client secret server-side. The browser goes to `auth.diraco.com/company/<app>/<token>`.
3. On auth.diraco.com the user signs in or signs up (Auth0 Universal Login), then approves sharing their profile with DIRACO.
4. The auth site sends the browser to `https://diraco.com/auth/callback?code=…&state=…`.
5. `/auth/callback` checks the state (constant-time), exchanges the one-time code with the PKCE verifier
   for the central user, and starts the website session. The user then returns to the page they came from.
   Only same-site paths are accepted as a return address, so the flow cannot be used as an open redirect.

When the user is already signed in at auth.diraco.com, step 3 skips the credentials. Consent is asked only the first time: once the user has approved DIRACO, later sign-ins go straight back to the website. The screen comes back when the user revoked access or the website asks for more data than was approved.

## Website session

- Cookie `diraco_session`: random token, `HttpOnly`, `SameSite=Lax`, and `Secure` when `PUBLIC_SITE_URL` is https. It lasts 30 days.
- Turso table `auth_sessions` stores the token hash, the **central user id** and the profile the auth platform returned. It stores no password or credential.
- Every 5 minutes the user is checked again with `getUser()`:
  - Name, photo, email and role changes made centrally are picked up.
  - The session ends when the account was disabled or access was revoked, and all of that user's sessions are removed.
- If the auth platform cannot be reached, the last known profile keeps working for up to 24 hours, then the session ends.
- No access or refresh tokens are kept in the browser. The API tokens for practice accounts (below) stay in
  `auth_sessions`, sealed with AES-256-GCM, and only the website server uses them.
- Website-only data (`user_preferences`, and any future table) uses the central user id as its key.
- The former local tables `site_users`, `site_sessions` and `site_preferences` are no longer used. They are not deleted, but their old local ids do not match central ids, so users sign in again with a DIRACO account.

## API access for the signed-in person (practice accounts)

The website's own sign-in gives no token for the Arabic Diraco API. For pages that act for the person (the practice
account at `/invest/account` and the order ticket on `/invest/{symbol}`), the API takes part in the sign-in. This
was the owner's choice of 11 Dec 2026 ("Koppeling via API"); the auth repository is not changed.

1. In `/auth/callback`, when `API_SIGN_IN_APP` is set, the website sends the one-time code and the PKCE verifier to
   `POST /api/v1/auth/central/exchange` instead of redeeming the code itself.
2. The API redeems the code at the auth platform with the website's app credentials (`CentralAuth:Apps:<app>`), so
   the code is still used once and only with its verifier.
3. The API links the central account to one API user (`CentralIdentityLinks`, unique per issuer and central id):
   - a new person gets a customer account without a password (the API's own password login and reset refuse it);
   - an existing customer account with the same email is linked only when the auth platform says the email is
     verified;
   - staff accounts (any role above customer, a CMS role or a CMS access grant) are never linked or given tokens
     here: staff sign in to the admin.
4. The answer has the central user and, when linked, an API session (15-minute access token, refresh token marked
   `central:<app>`). Otherwise `apiUnavailableReason` says why (`STAFF_ACCOUNT`, `EMAIL_NOT_VERIFIED`,
   `ACCOUNT_NOT_ACTIVE`, `EMAIL_LINKED_ELSEWHERE`), and the website explains it on the page.
5. The website keeps the API tokens sealed in `auth_sessions`, refreshes the access token when it has less than a
   minute left (one refresh per refresh token at a time, because the API revokes every token when a refresh token is
   used twice), and revokes the refresh token when the session ends (sign-out, "sign out other devices", account
   disabled centrally).
6. A refresh is refused when that user has become staff since; a person signed in without API access can use
   **Sign in again** (`/auth/login?renew=1`), which replaces the session.

If the API can't be reached at sign-in, the website falls back to redeeming the code itself: the person is signed in
without a practice account and can sign in again later. The API answers 503 `NOT_CONFIGURED` while
`CentralAuth` is empty.

## Sign-out (central logout)

**Sign out** posts to `/api/auth/logout`. That ends the website session, then sends the browser to
`auth.diraco.com/logout?app_id=…&redirect_uri=https://diraco.com/`. The auth site ends its own session and
returns to the website, but only to an address on a registered callback host.

## Other addresses

| Address | Now |
|---|---|
| `/login`, `/register` | Forward to the central sign-in (its login page offers sign-up) |
| `/forgot-password`, `/reset-password` | Forward to `auth.diraco.com/forgot-password` |
| `/verify-email` | Forwards to sign-in; email verification is central |
| Settings → Profile | Shows the central name and email, with a link to `auth.diraco.com/profile` |
| `/auth/error` | Fixed, user-friendly messages: service unavailable, expired link, not completed, account blocked |

## Configuration (`apps/web`)

| Variable | Example | Notes |
|---|---|---|
| `PUBLIC_SITE_URL` | `https://diraco.com` | Callback is `${PUBLIC_SITE_URL}/auth/callback` |
| `AUTH_BASE_URL` | `https://auth.diraco.com` | Auth site |
| `AUTH_API_URL` | `https://api.auth.diraco.com` | Only when the API is not served under `AUTH_BASE_URL/api` |
| `AUTH_APP_ID` | `diraco-web` | |
| `AUTH_CLIENT_SECRET` | *(secret)* | Server-side only; never sent to the browser |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | | Website sessions and website-only data |
| `API_SIGN_IN_APP` | `web` | This site's key in the API's `CentralAuth:Apps`; empty = no API access at sign-in |
| `SITE_TOKEN_KEY` | *(secret)* | Seals the API tokens in `auth_sessions`; falls back to `AUTH_CLIENT_SECRET` |

The API needs the same app registration: `CentralAuth__ApiBaseUrl` (the auth API address),
`CentralAuth__Apps__web__AppId`, `CentralAuth__Apps__web__ClientSecret` and `CentralAuth__Apps__web__RedirectUri`
(`${PUBLIC_SITE_URL}/auth/callback`). In production the API refuses to start with an http address there.

Register the website once, in the auth repository:

```bash
cd backend
npm run migrate
npm run register-app -- --id diraco-web --name "DIRACO" --company "DIRACO" \
  --callback https://diraco.com/auth/callback
```

The client secret is printed once. Store it as `AUTH_CLIENT_SECRET`.

## DIRACO corporate website (`apps/diraco`)

- The navbar shows **Log in**. When signed in it shows the central name and **Sign out**. Both use the same `/login`, `/auth/login`, `/auth/callback` and `/auth/error` flow, with state and PKCE.
- This site has no database. Its session is an AES-256-GCM encrypted `HttpOnly` cookie (`diraco_corp_session`) holding the central user id, the profile and the time of the last check. It contains no password and no tokens.
- The same re-check applies every 5 minutes. If the auth platform cannot be reached, the session runs on the last known profile for at most a day.
- **Sign out** (`POST /auth/logout`) ends the session, then logs out centrally.
- Pages are only cached publicly for visitors who are not signed in.

| Variable | Example |
|---|---|
| `AUTH_BASE_URL`, `AUTH_API_URL` | As for `apps/web` |
| `AUTH_APP_ID` | `diraco-corporate`, registered separately with callback `https://<site>/auth/callback` |
| `AUTH_CLIENT_SECRET` | Server-side only |
| `SESSION_SECRET` | At least 32 random characters; encrypts the session cookie |

## Production note: `ORIGIN`

Both SvelteKit apps run on adapter-node. Set `ORIGIN` to the public address, for example `https://diraco.com`. Without it, SvelteKit's CSRF check rejects form posts such as **Sign out**. `docker-compose.yml` sets it from the site URL.

## Changes made in the auth repository (branch `claude/epic-franklin-rvn0fy`)

- PKCE (S256) on `/api/sso/sessions` and `/api/sso/token`, with migration `006_sso_pkce.sql`.
- `/api/sso/userinfo`: current user data for an app, or 403 when the grant is revoked or the account disabled.
- Token exchange refuses disabled accounts.
- `/logout` page and `/api/sso/logout-redirect` for central logout.
- `/api/sso/sessions/:appId/:token/continue`: skips the consent screen when the user already approved the app for the requested scopes.
- Server-to-server SSO calls are rate-limited per app, not per IP. Before, one website server would have hit the per-IP limit for all its users.
- SDK: `createPkcePair`, `createState`, `getUser`, `createLogoutUrl`, `createAccountUrl`, the `apiBaseUrl` and `fetch` options, and `PryselSSOError`.
- `npm run register-app` registers an SSO application.

## Tests

- `apps/web/tests/unit/authFlow.test.ts` covers return-address checks, the state check, the flow cookie, re-check timing and the profile mapping.
- These were run against a local auth API, the auth frontend and the website, with a browser on desktop and phone:
  - sign-in, consent and return to the original page
  - session cookies
  - central name change
  - SSO second sign-in without a consent click, and consent asked again after a revoke or for new scopes
  - central logout
  - revoked grant
  - disabled account
  - forged callback and open-redirect attempts
  - old pages forwarding to the auth site
  - auth service down

  The Auth0 credential screen itself could not run locally, so the test signed in with the auth platform's own session.
