# Milestone 001 — Authentication design

**Approved for implementation · 2026-12-14** · [Acceptance criteria](spec.md) · [System architecture](../../docs/architecture.md)

## Component boundaries

The dashboard can report a healthy API even when sign-in is unavailable. Only the protected route needs a verified identity (A1, A4).

```mermaid
flowchart TB
    subgraph Browser
        UI[Next.js dashboard]
        SDK[Supabase client]
        Client[Shared API client]
        UI -->|Sign in or out| SDK
        UI -->|API requests| Client
        SDK -->|Access token| Client
    end
    subgraph FastAPI
        Health["GET /health · public"]
        Me["GET /me · protected"]
        Verify["current_user dependency"]
        Me -->|Requires| Verify
    end
    Client -->|No credentials| Health
    Client -->|Bearer token| Me
    SDK -->|Credentials and refresh| Auth[Supabase Auth]
    Verify -->|Verify token| Auth
```

## Sign-in and verification

The password goes directly to Supabase Auth. The dashboard waits for FastAPI to confirm the account before showing its email. A reload with a saved session starts at the verification step (A2–A4).

```mermaid
sequenceDiagram
    participant Web as Dashboard
    participant Auth as Supabase Auth
    participant API as FastAPI
    Web->>Auth: Sign in with email and password
    alt Invalid credentials
        Auth-->>Web: Sign-in rejected
        Web->>Web: Show generic sign-in error
    else Session issued
        Auth-->>Web: Session with access token
        Web->>API: GET /me with bearer token
        API->>Auth: Verify token and fetch user
        Auth-->>API: Verified user
        API-->>Web: 200 with ID and email
        Web->>Web: Show email if session is still current
    end
```

1. The browser uses [Supabase password sign-in](https://supabase.com/docs/guides/auth/passwords) with the configured project URL and publishable key. Supabase handles the password, token persistence and refresh. Keep the access token out of URLs and logs. Never expose administrative keys to the browser.
2. The shared client sends the current access token in the Authorization header only to the configured FastAPI origin. Allow this header for the existing local dashboard origins. Cover the browser's CORS preflight.
3. FastAPI resolves a request-scoped `current_user` dependency. It uses HTTPX to call Supabase Auth’s `GET /auth/v1/user` with the bearer credential and a four-second network timeout. This performs [server-side user verification](https://supabase.com/docs/reference/python/auth-getuser) without storing a session in FastAPI. Avoid shared mutable authentication state. This adds a network call per protected request and keeps key handling with Supabase.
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

### Verification and recovery

Each verification attempt has one automatic refresh available. A second 401 ends the session. A temporary outage leaves the account hidden until the user retries (A4, A7).

```mermaid
stateDiagram-v2
    [*] --> Verifying : New or saved session
    Verifying --> SignedIn : 200 OK
    Verifying --> Refreshing : First 401
    Refreshing --> Rechecking : Refresh succeeded
    Refreshing --> SignedOut : Refresh rejected
    Rechecking --> SignedIn : 200 OK
    Rechecking --> SignedOut : Second 401
    Verifying --> Unavailable : Outage
    Refreshing --> Unavailable : Outage
    Rechecking --> Unavailable : Outage
    Unavailable --> Verifying : Retry
```

An outage includes a network failure or a 503 from the API. Retry starts verification again. Only a 200 for the current session and request can move the dashboard to the signed-in state.

### Switching accounts on a shared computer

On each session change, clear the visible identity and cancel outstanding account requests. A response may already be in transit, so discard it if its session or request is stale (A5, A6).

```mermaid
sequenceDiagram
    actor User as User
    participant Web as Dashboard
    participant API as FastAPI
    Web->>API: Request 1 for Alice
    User->>Web: Sign out
    Web->>Web: Hide Alice and cancel request 1
    alt Local sign-out fails
        Web-->>User: Keep account hidden and offer Retry
    else Local sign-out succeeds
        User->>Web: Sign in as Bob
        Web->>API: Request 2 for Bob
        API-->>Web: Bob's verified account
        Web-->>User: Show Bob
        API-->>Web: Delayed response for Alice
        Web->>Web: Discard request 1 and keep Bob visible
    end
```

Use [local sign-out](https://supabase.com/docs/reference/javascript/auth-signout) for the current session. Hide private UI immediately. If sign-out fails, keep private content hidden, report the failure and allow retry. Restore a saved session only after verification. A copied access token can remain valid until expiry under [Supabase session semantics](https://supabase.com/docs/guides/auth/sessions). Immediate revocation of copied tokens would need a separate session check.

## Verification and local setup

Follow the [local setup instructions](../../README.md#try-local-authentication) to run the demo. Keep `pnpm verify` independent of service credentials. Use a test double at the provider boundary in pytest and Vitest. Run a separate integration check against [local Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) with a Docker-compatible runtime, two disposable users and Playwright. Restrict fixture setup to a local project and clean up only the users the test created. Keep credentials out of test output, traces and committed files.

Use the local integration run to demonstrate real token verification, sign-out and isolation. The test doubles cover outages, rejected credentials, refresh failure and delayed responses deterministically. Both suites are required for milestone review.
