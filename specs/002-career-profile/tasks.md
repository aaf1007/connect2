# Milestone 002 — Task checklist

**Complete · reviewed · 2026-12-14** · [Spec](spec.md) · [Design](design.md)

- [x] User approved the scope on 2026-12-14.

For each task, run the smallest failing check first. Record its observed failure, implement the behavior, then rerun the check and related suite after refactoring. Keep the [working agreements](../../AGENTS.md) in effect.

| Order | Criteria | Task | Verification |
| --- | --- | --- | --- |
| 1 | C1, C6 | Add SQLAlchemy session handling and the Alembic migration. | Upgrade a fresh disposable PostgreSQL database, downgrade and upgrade again. Verify private schema permissions, owner-scoped IDs and parent constraints. |
| 2 | C1, C6 | Implement the authenticated list and distinguish an empty profile from an unavailable database. | pytest checks 401, 503, no-store, empty results and two owners. Verify public health without database configuration. |
| 3 | C2, C4 | Create the four typed facts and assign manual provenance. | Parameterize valid bodies and invalid text, months, dates, parent and owner inputs. Assert persisted values and no partial writes on failure. |
| 4 | C3, C5, C6 | Implement corrections and individually confirmed removals. | Verify stable IDs, unchanged siblings and source kind, restricted role deletion, successful deletion after child removal and identical missing and foreign responses. |
| 5 | C7 | Guard writes against duplicate creation and stale versions. | Exercise repeated UUIDs and concurrent edits and deletes using separate database sessions. Verify only one write wins and no stale change persists. |
| 6 | C1–C7 | Regenerate OpenAPI types and extend the shared client as each route lands. | Check contract drift, authenticated CORS preflight, conditional headers and runtime handling of malformed and error responses. |
| 7 | C1–C5 | Add the signed-in editor, source labels, validation and removal confirmation. | Vitest covers empty state, load retry, keyboard form actions, one request per submission, edit cancellation, invalid input and blocked deletion. |
| 8 | C6, C7 | Handle account changes, lost responses and conflicting saves in the editor. | Hold Alice’s request until Bob signs in. Assert no prior draft or fact appears. Simulate a lost success, a same-account refresh and a stale write. Check explicit conflict resolution. |
| 9 | C1–C7 | Run the [review demonstration](spec.md#review-demonstration) with local Supabase. | Playwright uses two accounts and two tabs. Reload after each mutation, try cross-account requests through FastAPI, check browser errors and verify fixture cleanup. |

## Verification record · 2026-12-14

| Task | Initial observation | Passing evidence |
| --- | --- | --- |
| 1 | After setting up Alembic, the test found no facts table. | [Migration test](../../apps/api/integration/test_migration.py) ran upgrade, downgrade and upgrade on PostgreSQL 17. Browser roles lack access. The application role can store the same ID for two owners and a cross-owner parent fails. |
| 2 | GET returned 404 for signed-out, unavailable and empty states. | [API checks](../../apps/api/tests/test_profile.py) cover 401, 503, no-store and public health. The database suite checks empty and owner-filtered lists. |
| 3 | POST returned 405 for valid and invalid entries. A later regression test showed that an invalid start year highlighted the end field. | [Database tests](../../apps/api/integration/test_facts.py) cover all four kinds, manual source, invalid references, protected fields, month ordering and unchanged rows on failure. Invalid years now identify the supplied field. |
| 4 | PUT returned 404 and write preflights returned 400. | Updates preserve IDs, related entries and origin. Restricted deletion returns 409. Removing children first succeeds. Foreign and absent targets produce the same 404. |
| 5 | Duplicate and concurrent write checks passed on their first run against the conditional writes from tasks 3 and 4. | Two independent requests raced to edit or remove the same version. Only one change persisted. A repeated ID returned 409 and a stale delete left the newer version intact. |
| 6 | The shared client was missing. A later schema test found undocumented 401 and 503 responses and the default validation schema. | [Client tests](../../apps/web/app/profile-client.test.ts) verify headers, request data and malformed responses. FastAPI now declares safe errors. Generated types match the contract. |
| 7 | No profile heading, add action or saved entries appeared. Inline errors initially changed the input’s accessible name. | [Editor tests](../../apps/web/app/profile.test.tsx) verify submission, cancellation, correction, confirmation and role blockers. Field descriptions preserve accessible labels. |
| 8 | An uncertain save and two stale writes failed to show the saved version. | An identical retry resolves to one fact. An edit requires explicit replacement or dismissal. A stale deletion requires fresh confirmation. [Session tests](../../apps/web/app/account.test.tsx) verify a delayed response cannot restore the previous account’s draft. |
| 9 | The first local run passed. A repeat checked isolation after only one response. Strict Mode issued two loads in a focused regression test. | The editor now starts one request. The [browser scenario](../../e2e/profile.spec.ts) waits for all three cross-account denials and passed three consecutive runs. Screens were checked at 1280 and 320 pixels. |

## Sign-in and profile UI follow-up

- Tasks 7 and 8 initially failed the new tests for a password visibility control and an accessible modal editor. The [sign-in tests](../../apps/web/app/account.test.tsx) and [profile tests](../../apps/web/app/profile.test.tsx) now cover toggling the password, opening the dialog and cancelling with Escape.
- In task 9 the browser initially matched both the password and its new visibility control. The test now uses the exact field label. Conflict checks distinguish the saved value in the dialog from the refreshed entry behind it.
- Chromium reproduced lost keyboard focus when Escape dismissed the editor. Closing the native dialog before React detaches it restored focus to Add role. The [browser scenario](../../e2e/profile.spec.ts) checks initial focus, return focus and horizontal overflow in both the editor and page at 320 pixels.
- Reviewed sign-in, blank and populated profiles, date validation and conflict comparison at desktop and phone widths with synthetic data.

## Visual reference review

- Tasks 7–9 keep the same profile criteria and authentication flow. The profile panel, sign-in page, typography and original alpine backdrop follow the user’s visual references.
- Inspected Chromium screenshots of sign-in, empty and populated profiles and the role editor with synthetic responses at 320, 375, 820, 1280 and 1440 pixels. At 320 pixels the mountain ridge initially interfered with the profile description. Adjusted the crop and overlay, then repeated the checks. The temporary Playwright scenario verified page width at each size, focus on the job title, return focus on Escape and no page errors.
- Repeated `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm --filter @connect2/web build` and `git diff --check`. All passed with the same five unrelated lint warnings. The visual review used stubbed session and profile responses. Live Supabase results below predate this styling pass.

## Local memory follow-up

- Tasks 1–5 failed at fixture setup with 15 Docker connection errors when Docker Desktop was off. The new local cluster ran the same migration, permissions, ownership and concurrency tests. PostgreSQL 18 returned a restriction violation (23001) on blocked removal, resulting in 503. Handling this alongside the foreign key violation restored the expected 409.
- The local API retained both connections after two simultaneous requests. The [resource checks](../../apps/api/integration/test_resources.py) verify the disposable database settings and that just one idle connection remains. All 17 checks passed with PostgreSQL 18.2. The temporary cluster and socket directory were removed.
- Task 9 gained [launcher checks](../../scripts/local-auth.test.mjs) for service lifecycle. An isolated command harness also verified startup failure, nonzero test exit, Ctrl+C and reuse of an existing stack using stand-in CLI commands. The setup hint initially recommended starting a persistent stack. A dashboard test now checks that it recommends the managed launcher directly.
- A single sample of summed descendant RSS during the web suite went from 786 MiB in 2.4 seconds to 363 MiB in 4.1 seconds with one worker. This measurement includes shared pages and excludes the Docker VM.

## Live Docker verification

- Docker Desktop restored three Supabase services left by an interrupted session. The two launcher tests for owned sessions initially failed to request a restart policy change. Docker inspection showed `unless-stopped` on every managed service. After the change the [launcher tests](../../scripts/local-auth.test.mjs) passed and live inspection showed `no` on all three. Manually started sessions keep their settings.
- With an existing stack, all three browser scenarios passed and the stack remained up. The database had zero synthetic accounts and zero profile facts afterward. After stopping that stack, `pnpm test:auth` started the project, passed all three scenarios and removed its containers.
- Started `pnpm dev:auth` with no running project services. FastAPI returned 200 from `/health` and PostgreSQL reported zero remaining synthetic accounts or facts. Sending Ctrl+C returned a nonzero exit status and released ports 3000 and 8000. Docker listed no remaining Connect2 containers.
- On a managed run, the largest summed memory reading across 27 samples from `docker stats --no-stream` was 175.9 MiB for Auth, Kong and PostgreSQL. This excludes the Docker VM overhead, browser and app servers. Sampling can miss brief spikes.

## Final checks

The original milestone ran through a temporary pre-push hook. The follow-up checks ran directly. No persistent Git hook was installed.

- [x] `pnpm install --frozen-lockfile` and `uv sync --directory apps/api --locked` passed.
- [x] `pnpm verify` passed three launcher checks, 22 API tests, 40 web tests and two Chromium connection tests. Ruff, mypy, TypeScript and the contract comparison passed. Biome reported five existing warnings in the unrelated Modernize runtime.
- [x] `pnpm test:db` passed 17 PostgreSQL tests locally. `pnpm test:db --docker` passed the same 17 against PostgreSQL 17. `pnpm --filter @connect2/web build` passed.
- [x] `pnpm test:auth` passed on local Supabase with both an existing stack and a managed stack. Two authentication scenarios and one profile scenario passed. The final database check found zero fixture accounts and zero facts. Anonymous and authenticated browser roles lacked schema access. The runtime role lacked schema creation privileges. Stopped the existing stack with `pnpm auth:stop` and verified automatic cleanup on managed sessions.
- [x] Updated [local instructions](../../README.md#career-profile) and rendered all four Mermaid diagrams as SVG in Chromium.
- [x] User reviewed the redesigned sign-in and career profile screens and approved opening the milestone PR on 2026-12-14.

The database and browser checks used synthetic entries. Lost responses were simulated after a successful write. Drafts remain in memory only. The local launcher rotates the runtime password on startup, so run only one instance at a time. Hosted deployment, document import and retention across exported versions remain outside this milestone.
