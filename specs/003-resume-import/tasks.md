# Milestone 003 — Task checklist

**Complete · reviewed · 2026-12-14** · [Spec](spec.md) · [Design](design.md) · [Working agreements](../../AGENTS.md)

- [x] User approved behavior, scope and limits on 2026-12-14.

## Design verification

- [x] Rendered the component, review state and confirmation sequence diagrams to SVG with Mermaid 11.17.2 in Chromium. Inspected all three for readable labels and failure paths.
- [x] Checked relative links and anchors, Markdown whitespace and coverage of R1–R9 by focused tasks in addition to the browser demonstration.

## Ordered work

For each behavior, write the smallest failing test, verify the expected failure, implement the minimum fix and rerun the related suite after refactoring. Record the observation and command in the corresponding row. The linked tests reproduce each behavior. Run these from the repository root with the commands below.

| Order | Criteria | Task | Test and expected observation | Evidence |
| --- | --- | --- | --- | --- |
| 1 | R2, R3, R7 | Establish synthetic PDF fixtures and a bounded page reader. | pytest compares actual page text and page numbers with a two-page answer key. Reject damaged, encrypted, image-only, 11-page and overlong files. Surface a skipped page in a mixed file. Verify parser timeout and cleanup. | Missing reader, then a valid worker exited on a macOS timer during teardown. Disarming the timer fixed it. [Reader tests](../../apps/api/tests/test_reader.py) passed, including timeout and slot release. |
| 2 | R2, R3 | Extract typed candidates with source excerpts. | Parameterized parser tests cover all four kinds, wrapped bullets, unassigned achievements, Present, year-only and reversed dates, contact headers and unrelated text. Assert exact metrics and no invented fields. | Missing parser. A further regression dropped Acme before bare years. The [parser tests](../../apps/api/tests/test_candidates.py) now cover plain years and ranges on the following line. |
| 3 | R1, R7, R9 | Authenticate and bound the preview endpoint. | HTTP tests reject an invalid account before parsing. Exercise empty input, wrong media type, mislabeled bytes, the 5 MiB boundary, chunked overflow and saturation. Check no-store, safe logs and zero writes. | Preview returned 404. [HTTP tests](../../apps/api/tests/test_preview.py) now cover limits and retry. A dense skills list reached the database before the new expansion guard. It now returns 422. [Import tests](../../apps/api/integration/test_import.py) verify that preview writes nothing. |
| 4 | R3, R5, R9 | Match duplicates and issue an account-bound review ticket. | Test same-document repeats, a saved role with a new achievement, punctuation in skill names, different dates and a second owner. Check tampering, expiry and absence of source text in the ticket. | Missing ticket module. A repeated unresolved range was also proposed twice. [Ticket tests](../../apps/api/tests/test_review.py) and the saved-parent integration case now pass. |
| 5 | R6, R8, R9 | Migrate source metadata and retry receipts. | Upgrade a populated PostgreSQL schema. Verify existing manual facts, invalid source and page combinations, restricted grants, unique owner-scoped receipts, expiration cleanup and guarded downgrade. | Receipt table missing. [Migration test](../../apps/api/integration/test_migration.py) and [transaction tests](../../apps/api/integration/test_import.py) passed on both PostgreSQL runners. |
| 6 | R3–R6, R9 | Validate and commit the selection in one FastAPI transaction. | Reject empty batches, unresolved fields, repeated candidates, forged origin, skipped parents and foreign IDs. Confirm edited details under new and existing roles. Verify stable provenance after ordinary edits and removal. | Confirmation returned 404. [Batch tests](../../apps/api/integration/test_import.py) now cover invalid input, owned parents, source pages and subsequent edit and delete. |
| 7 | R5, R8 | Exercise conflicts, rollback and retries. | Force a failure after the first insert and verify no receipt or new fact remains. Race two confirmations, change a parent, retry a lost success after deletion and repeat the import. Assert one committed batch and unchanged unrelated entries. | Before the lock-time expiry recheck, confirmation returned 201 instead of 410. [Import tests](../../apps/api/integration/test_import.py) pass, including 200 and 201 from concurrent submissions, zero partial rows after a conflict and replay after deletion. |
| 8 | R1, R2, R6–R9 | Regenerate the OpenAPI client as routes land and add typed request helpers. | Contract check and Vitest verify binary upload, cancellation, safe errors and mixed manual and imported facts. Reject malformed successful responses before rendering. | Client rejected imported facts and lacked import requests. [Client tests](../../apps/web/app/profile-client.test.ts) now pass with regenerated [types](../../packages/api-client/schema.ts). |
| 9 | R1–R5, R7 | Build the accessible selection and review screens. | React tests cover explicit upload, replacement, source disclosure, editing, skip, date resolution, parent choice, duplicate reporting, exact counts, blocked confirmation, manual fallback and cancellation. | The Import résumé action was absent. [Review tests](../../apps/web/app/import.test.tsx) now cover selection, date correction, parent choice, counts, cancellation and focus. File rejection and manual fallback use the reader and browser checks. |
| 10 | R6, R8, R9 | Connect save, session changes and retry recovery. | Delay responses through sign-out and account change. Verify the same submission is retried, a changed parent prompts review, a timeout preserves edits and reload clears draft data. | A lost response and expiry both left the profile loading. A pending request survived same-owner verification, a stalled save lacked a retry and refresh adopted a changed parent version. [Review tests](../../apps/web/app/import.test.tsx) now verify the 30-second timeout, retry, reload, stale roles, cancellation and account changes. |
| 11 | R1–R9 | Run the [review demonstration](spec.md#review-demonstration) with two synthetic users. | Playwright checks keyboard flow, narrow and desktop layouts, source labels after reload, duplicate import, unreadable input and account isolation. Inspect browser storage, logs and leftover fixture rows. | The [browser demonstration](../../e2e/profile.spec.ts) passed using synthetic accounts, including dropped confirmation, no additions for exact reimport and an unreadable file. Inspected desktop and mobile views and checked for overflow at 320 px. |

## Completion checks

- [x] Run the focused red and green tests for each task. Link the passing tests and record failures, skips and remaining risks.
- [x] Run `pnpm verify`, `pnpm test:db` and `pnpm --filter @connect2/web build` sequentially. Use native PostgreSQL when available.
- [x] Run `pnpm test:db --docker` for PostgreSQL 17 migration parity and `pnpm test:auth` for the live local flow. Check that managed services stop and test users, facts and receipts are removed.
- [x] Update the API contract, architecture, setup guide and diagrams. Render the final diagrams again after any design changes.
- [x] User reviewed and approved the résumé import demonstration on 2026-12-14.

## Verification results

- Ran focused API tests in `apps/api` with `uv run --locked pytest tests/test_reader.py tests/test_candidates.py tests/test_preview.py tests/test_review.py` (15 passed), plus `pnpm test:db` for writes. The initial `pnpm test:api` run passed 37 tests across the full API suite.
- Ran `pnpm --filter @connect2/web test app/import.test.tsx` through red and green. All nine review scenarios passed. The complete `pnpm test:web` run passed 51 tests including the profile client.
- A temporary pre-push hook ran `pnpm verify`, `pnpm test:db`, `pnpm --filter @connect2/web build` and `git diff --check` sequentially. Three launcher checks and two unauthenticated Playwright checks passed. Ruff, type checks, API contract generation and comparison, production build and whitespace checks passed. Biome reported five existing warnings in the unrelated Modernize hook.
- The same 23 database checks passed with native PostgreSQL 18 and PostgreSQL 17 via `pnpm test:db --docker`. The rollback test forces a duplicate on the second insert. Concurrent confirmation returned one 201 and one 200. A retry after deletion did not restore the removed achievement.
- All four `pnpm test:auth` scenarios passed. A separate run against the already-started local stack allowed inspection after fixture cleanup. Queries returned zero facts, zero receipts and zero synthetic users. The captured server output had no fixture filename, employer or achievement text. The browser test checked storage for the employer during review. The managed launcher also stopped its own services.
- Rendered the final three Mermaid diagrams in Chromium, inspected the output and verified local Markdown links, anchors, criterion coverage and all 11 task rows. The setup command generated a two-page PDF.

### Cleanup verification · 2026-12-15

- Split preview checks by expected outcome. `pnpm verify` passed 3 launcher, 45 API and 51 web tests, lint, type checks and contract comparison. The same five Modernize warnings remain. The browser step stopped because another project occupied port 3000.
- Reran Playwright with a temporary Chromium mapping from localhost port 3000 to port 33571. Both connection tests and all four local Supabase scenarios passed. The launcher stopped its services. No project port settings changed.
- `pnpm test:db` passed all 23 native PostgreSQL tests. `pnpm --filter @connect2/web build` and `git diff --check` passed.
- Compared results against the pre-cleanup code. All 3,072 combinations of date fields, explicit unknowns, selection and saved entries matched. All 250 sets of duplicate and parent assignments matched.

## Remaining limitations

No planned automated checks were skipped. Tests use synthetic English text PDFs. Layouts without recognizable headings, image scans and multicolumn documents can require manual entry. The worker is resource limited. macOS checks memory periodically and can overshoot. Deployment sandboxing and real applicant data remain outside this local demonstration. Receipt cleanup happens on a later confirmation. No background service runs for it.
