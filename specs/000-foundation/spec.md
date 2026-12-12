# Milestone 000 — Local foundation

**Complete · reviewed · 2026-12-12**

As a developer, I want to start the dashboard and API locally, see whether they can communicate, and prove the connection recovers after an interruption. This establishes the test workflow for [the first release](../../docs/PRD.md).

## Acceptance criteria

| ID | Given and when | Expected result |
| --- | --- | --- |
| F1 | A developer follows the documented setup in a fresh checkout with the listed prerequisites | Both processes start locally using lockfiles and documented defaults, without cloud accounts or secrets. |
| F2 | A client requests `GET /health` | The API returns HTTP 200 and exactly `{"status":"ok"}` as JSON. The response shape appears in OpenAPI. |
| F3 | The developer opens the dashboard with the API running | The page shows a pending state until a valid response arrives, then shows “API connected”. |
| F4 | The API is unreachable, hangs, returns an error or sends unexpected JSON | Within five seconds the page shows “API unavailable” and a Retry button. When the API recovers, Retry restores the connected state without reloading the page. |
| F5 | An API response schema changes while the shared types remain unchanged | The contract check fails. Regenerating the types and updating affected consumers restores passing checks. |
| F6 | A developer runs the documented verification steps | Backend tests, frontend tests, lint, type checks, contract validation and a real browser-to-API smoke test pass locally. |

## Scope boundary

This checks process availability and the dashboard connection. Database readiness, authentication, file uploads, model calls, extension code, production deployment and CI provisioning belong to later work. No personal data is needed.

Review the [design](design.md) and [task checklist](tasks.md) alongside these criteria.
