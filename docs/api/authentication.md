# Authentication & Authorization Guide

The W1.com API platform supports three primary authentication schemes depending on the integration type:

## 1. Developer API Keys (`X-API-Key`)
Best suited for **server-to-server integrations**, background jobs, and backend microservices.

### Header Format
```http
X-API-Key: w1_live_abcdef1234567890abcdef1234567890
```
Alternative Bearer format:
```http
Authorization: Bearer w1_live_abcdef1234567890abcdef1234567890
```

### Environment Isolation
- Production API keys begin with `w1_live_` and can **only** access the Production environment.
- Sandbox API keys begin with `w1_test_` and can **only** access the Sandbox environment.
- Any attempt to use a test key in production or a live key in sandbox is rejected with `HTTP 401 Unauthorized`.

---

## 2. OAuth 2.0 User Tokens (Bearer JWT)
Best suited for **user-facing applications** (mobile apps, web clients, Smart TV, desktop) where actions are performed on behalf of an authenticated W1 user.

### Header Format
```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Access tokens are short-lived (15 minutes). Use the `/oauth/token` endpoint with `grant_type=refresh_token` to maintain persistent user sessions.

---

## 3. Client Credentials (Machine-to-Machine)
Best suited for internal services and partners accessing broad application-level data without a user context.

```http
POST /oauth/token HTTP/1.1
Host: api.w1.com
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&client_id=w1_app_123&client_secret=w1_sec_456&scope=news:read%20podcasts:read
```
