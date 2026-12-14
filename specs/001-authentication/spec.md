# Milestone 001 — Authentication

**Approved for implementation · 2026-12-14**

## Goal

As a job seeker, I want to sign in, confirm which account I am using and sign out on a shared computer. When another person signs in, they should see only their own account. This covers the identity part of [P1](../../docs/PRD.md). Each future resource needs its own ownership tests.

## Scope

Use two synthetic accounts in local Supabase Auth. Start with email and password so we can test sign-in without an OAuth provider or live email. The dashboard shows the verified account email and a sign-out action. Keep the existing API status indicator available to signed-out visitors.

## Acceptance criteria

| ID | Scenario | Observable result |
| --- | --- | --- |
| A1 | Open the dashboard with no session | The sign-in form is available when Auth is configured. Without Auth configuration the page explains that sign-in is unavailable. In either case the public health check and Retry still work. |
| A2 | Submit a valid account and reload | A single submission starts one sign-in. Show the email only after FastAPI verifies the account. Reloading restores a valid session without a second password prompt. |
| A3 | Submit a wrong password or unknown email | Both cases show the same actionable error, leave the form usable and reveal no account details. |
| A4 | Request the current account directly | A valid bearer token returns only the caller's ID and email. Missing, malformed, expired or rejected credentials return 401 without account data. The public health endpoint still returns its exact original response. |
| A5 | Sign out, reload and use the browser Back button | The account disappears and stays hidden. The current browser session stops sending credentials. An independent session on another browser stays signed in. |
| A6 | Switch from account A to B and finish a delayed request for A | Only B's identity appears after the switch. A caller using B's token cannot select A by supplying A's ID. Test with two distinct Supabase users. |
| A7 | Lose the Auth service or let a session expire | A provider outage shows a retryable verification error and no private information. After recovery, Retry verifies the account. When a session cannot be refreshed, return to sign-in without a request loop. |

## Review demonstration

Open two browser contexts. Sign in as Alice in one and Bob in the other. Refresh both, compare the account emails, sign Alice out and verify Bob remains signed in. Reuse Alice's browser for Bob while holding back a response for Alice. Release it and confirm that Bob's identity remains visible.

## Outside this milestone

Account registration, password recovery, Google sign-in, Gmail access, extension sessions, profile persistence and deployments are deferred. The [design](design.md) describes the session boundary. The [task checklist](tasks.md) maps each criterion to its checks.
