# Milestone 001 — Authentication design

**Proposed** · [Acceptance criteria](spec.md) · [System architecture](../../docs/architecture.md)

## Sign-in and verification

1. The browser uses [Supabase password sign-in](https://supabase.com/docs/guides/auth/passwords) with the configured project URL and publishable key. Supabase handles the password, token persistence and refresh. Keep the access token out of URLs and logs. Never expose administrative keys to the browser.
2. The shared client sends the current access token in the Authorization header only to the configured FastAPI origin. Allow this header for the existing local dashboard origins. Cover the browser's CORS preflight.
3. FastAPI resolves a request-scoped `current_user` dependency. It reads the bearer credential and calls [Supabase Auth user verification](https://supabase.com/docs/reference/python/auth-getuser) with that explicit token and a bounded timeout. Avoid shared mutable authentication state. This adds a network call per protected request and keeps key handling with Supabase.
4. The route accepts the verified identity through `Depends`. The dependency authenticates the caller once per request. Later resource queries must use that identity to enforce ownership. No account selector is accepted from the browser.

## HTTP contract

| Endpoint | Response |
| --- | --- |
| `GET /health` | Unchanged, public and independent of Auth availability |
| `GET /me` | 200 with `{"id":"<uuid>","email":"alice@example.test"}` for a verified email account |
| `GET /me` with missing or invalid credentials | 401 with a generic error and a Bearer challenge |
| `GET /me` with credentials when verification is unavailable | 503 with a generic retryable error |

Set `Cache-Control: no-store` on account responses. Declare models and authentication in OpenAPI. Regenerate shared TypeScript definitions and validate the success payload in the client. Use only the verified user ID as the stable account identifier. No application database migration is needed.

## Session changes and failure handling

Keep connection and identity states independent. On session changes, clear the visible identity and cancel outstanding account requests. Only apply a response if it belongs to the current session and request. Attempt one refresh after a 401 and retry once on success. End the local session on definitive rejection. Preserve a retry path for transient outages.

Use [local sign-out](https://supabase.com/docs/reference/javascript/auth-signout) for the current session. Hide private UI immediately. If sign-out fails, keep private content hidden, report the failure and allow retry. Restore a saved session only after verification. A copied access token can remain valid until expiry under [Supabase session semantics](https://supabase.com/docs/guides/auth/sessions). Immediate revocation of copied tokens would need a separate session check.

## Verification and local setup

Keep `pnpm verify` independent of service credentials. Use a test double at the provider boundary in pytest and Vitest. Run a separate integration check against [local Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) with a Docker-compatible runtime, two disposable users and Playwright. Restrict fixture setup to a local project and clean up only the users the test created. Keep credentials out of test output, traces and committed files.

Use the local integration run to demonstrate real token verification, sign-out and isolation. The test doubles cover outages, rejected credentials, refresh failure and delayed responses deterministically. Both suites are required for milestone review.
