# Milestone 001 — Task checklist

**Complete · reviewed · 2026-12-14**

Follow the [working agreements](../../AGENTS.md), [spec](spec.md) and [design](design.md). For each task, record the failing test and its observed failure before implementing the smallest change. Re-run the related suite after refactoring.

- [x] User approved the spec on 2026-12-14.
- [x] **A1** — Document local Supabase setup and isolate synthetic user fixtures. Verify the existing dashboard and health flow without Auth configuration.
- [x] **A4** — Test missing and rejected credentials. Add FastAPI's authentication dependency, the verified account response, preflight handling and contract generation. Verify no account data is cached.
- [x] **A1, A2, A3** — Test signed-out, submitting, verified and invalid-credential states. Add sign-in and reload behavior. Check that repeated clicks cannot start duplicate sign-ins.
- [x] **A5** — Test sign-out, failure recovery, reload and browser history with a second independent session.
- [x] **A6** — Test account switching, mismatched identity inputs and late responses. Exercise two local Supabase accounts through the real API.
- [x] **A7** — Test an unavailable provider, successful retry, expiry, a single refresh and terminal rejection.
- [x] Run the baseline suite and build, then the local integration suite. Document commands, results, risks and skipped checks below.
- [x] Reviewed the automated [demonstration](spec.md#review-demonstration) results with the user before opening the pull request.

## Validation record

| Criterion | Initial observation | Passing check |
| --- | --- | --- |
| A1 | The dashboard had no explanation for missing Auth configuration. | Dashboard tests cover the unavailable message. Chromium checks connection and Retry without configuration and shows the sign-in form with local Auth. |
| A2 | The test could not find an Email field. | The sign-in button disables during submission. The web test observes a single call and no email before verification. Chromium restores both accounts on reload. |
| A3 | Invalid credentials produced no alert. | Unknown email and wrong password yield the same message in Vitest. Chromium recovers from a wrong password on the next submission. |
| A4 | The route returned 404. Early verification returned 503 for valid and rejected tokens, and preflight returned 400. | pytest checks 200, 401, the Bearer challenge, 503, no-store, allowed headers, schema and unchanged public health. Shared types match OpenAPI. |
| A5 | The verified view lacked a sign-out action. | Vitest checks immediate hiding and retry after failed sign-out. Chromium sends no credentials on Back or reload after sign-out and the other browser retains its session. |
| A6 | The first delayed-response test already passed with request cancellation. A follow-up test could not sign out during verification. | Chromium signs Alice out while her response is held, verifies Bob, then releases Alice’s response. Bob remains visible. A request with Bob’s token and Alice’s actual ID also returns Bob. |
| A7 | Provider errors caused unhandled rejections and a 401 never triggered refresh. | pytest covers timeout, bad payload and provider failure. Vitest covers retry, one refresh, a successful recheck, rejected refresh, a second 401 and a temporary refresh outage. |

## Checks run on 2026-12-14

- `pnpm install --frozen-lockfile` and `uv sync --directory apps/api --locked` passed.
- `pnpm verify` passed with 17 pytest tests, 22 Vitest tests and two Chromium tests. Ruff, Biome, mypy, TypeScript and the OpenAPI contract check passed.
- `pnpm --filter @connect2/web build` passed. A 320 px viewport check found no horizontal overflow.
- `pnpm auth:start` and `pnpm dev:auth` started the [local stack](../../README.md#try-local-authentication) and both app servers. Disabling the email provider initially caused a 422. Enabling the provider while keeping project registration disabled restored password sign-in.
- A launcher check initially inherited an unrelated API origin. After pinning local FastAPI, both launch modes used localhost. `NEXT_PUBLIC_API_URL=http://localhost:1 pnpm test:auth` passed the [two-account scenario](../../e2e/auth.spec.ts) against real local Supabase. The database contained zero disposable test accounts afterward. `pnpm auth:stop` stopped the stack.
- All four Mermaid diagrams in the [design](design.md) rendered as SVG in Chromium.

### Hook verification

- A temporary Git pre-push hook ran `pnpm verify`, `pnpm --filter @connect2/web build` and `pnpm test:auth` via `git hook run pre-push`. All 44 tests passed (17 API, 23 web, two connection and two authentication browser tests). The build, contract and type checks passed. Biome reported five warnings in the unrelated Modernize runtime.
- The [Vitest cleanup hook](../../apps/web/app/account.test.tsx) checked subscription disposal after each test. React Strict Mode kept one subscription active and unmounting canceled pending verification without triggering refresh.
- The [Playwright checks](../../e2e/auth.spec.ts) found no uncaught browser errors. After simulated 503 and 401 responses, Retry completed exactly one real local Supabase refresh and FastAPI verified the account. Both new tests passed on their first run. No application changes were needed. The final disposable user count was zero.

## Limits

No required checks were skipped. Provider outages and expiry were simulated. The integration test used local Supabase and synthetic users. Hosted Auth, live email, registration and Google sign-in are outside this milestone. Local sign-out leaves other sessions active and a copied access token may remain valid until expiry. Each future resource still needs its own ownership checks.
