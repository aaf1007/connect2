# Milestone 000 — Task checklist

**Complete · reviewed · 2026-12-12**

Follow the [working agreements](../../AGENTS.md). Use the [criteria](spec.md) as the test oracle and the [design](design.md) for implementation decisions.

## Ordered tasks

- [x] User approved the spec on 2026-12-12.
- [x] **F1** — Create the minimal workspaces and test harnesses. Document prerequisites, local defaults, installation and startup. Verify both processes start.
- [x] **F2** — Write the HTTP response test, observe the missing route, then implement it. Test the documented response schema and ensure it constrains the status value.
- [x] **F5** — Verify a stale generated contract fails using a temporary fixture. Implement generation and comparison, then check that a second generation produces identical output.
- [x] **F3** — Test the pending and connected states. Implement the typed request and accessible indicator.
- [x] **F4** — Add one failing case at a time for network failure, timeout, non-success status, invalid JSON and an unexpected status value. Implement recovery and verify Retry cannot issue duplicate requests while pending.
- [x] **F3, F4, F6** — Exercise the connection in Playwright against the local API. Verify failure and recovery without navigation. Resolve any integration failures and rerun.
- [x] **F1, F6** — Repeat setup from a clean copy, run every documented check and fill in the record below.
- [x] User accepted the foundation after the request cancellation follow-up on 2026-12-12.

## Validation record

Verified on macOS arm64 with Node 26.15.0, pnpm 12.29.0, uv 0.11.7 and Python 3.13.13. The [README](../../README.md) includes the commands for setup and a manual recovery walkthrough.

| Criterion | Initial observation | Passing verification |
| --- | --- | --- |
| F1 | Started with planning documents only. | In a clean source copy, ran `pnpm install --frozen-lockfile`, `uv sync --directory apps/api --locked` and `pnpm exec playwright install chromium --only-shell`. Both processes started via the documented dev scripts without secrets. |
| F2 | The route returned 404. After adding it, the generic dictionary response lacked a model reference. A later test exposed missing extra-field constraints. | `pnpm test:api` verified exact JSON, the required literal in OpenAPI and rejection of extra properties in the schema. |
| F3 | The dashboard had no status region. Browser tests then showed the local API was unreadable because the CORS response header was missing. | `pnpm test:web` verified pending and connected states. Origin tests and `pnpm test:e2e` passed after allowing the two local dashboard origins. |
| F4 | Network failure and timeout left the UI pending. A 503 carrying a healthy body and an unexpected extra field each produced false success. Malformed JSON and a wrong status value already passed when added. | `pnpm test:web` covered failure cases, four-second abort, late results and duplicate retry prevention. Playwright aborted the first request, restored access and verified successful Retry without navigation. |
| F5 | A stale fixture initially passed before comparison was implemented. In the clean copy, temporarily changing the API literal to `online` made `pnpm contract:check` fail without altering the definitions. | `pnpm contract:generate` exposed the stale consumer via TypeScript TS2322. Updating the temporary consumer restored `pnpm typecheck` and `pnpm contract:check`. Restoring the original API and regenerating produced byte-identical output. |
| F6 | Initial lint flagged build artifacts, an unnecessary effect dependency and decorative SVG accessibility. | `pnpm verify` passed all 5 API, 9 component and 2 Chromium tests, Ruff, Biome, mypy, TypeScript and the contract check. `pnpm --filter @connect2/web build` passed. |

No required checks were skipped. Validation covered Chromium on macOS with local servers. The clean copy used the machine's package and browser caches. No database, provider availability or production deployment was tested.

### F3 and F4 follow-up — Request cancellation

The development log recorded an unhandled AbortError from dashboard cleanup. Fresh Chrome and Chromium sessions reproduced a duplicate startup request and a cancellation after success. They did not independently reproduce the unhandled rejection.

- **Red** — `pnpm test:web` showed an aborted signal after a successful response and two requests on a Strict Mode mount.
- **Green** — Start the request after the development cleanup cycle and skip cancellation after completion. Keep the timeout and cancellation of pending work on unmount. The dashboard smoke test now checks browser errors as well as the rendered state.
- **Verification** — `pnpm test:api` passed 5 tests and `pnpm test:web` passed 9. Lint, type checks and the contract check passed. Ran both Playwright cases against the existing servers in Chrome once and Chromium three times. No new AbortError appeared in the development log during these runs.
