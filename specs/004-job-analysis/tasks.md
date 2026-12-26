# Milestone 004 — Task checklist

**Draft for review · not approved** · [Spec](spec.md) · [Design](design.md) · [Working agreements](../../AGENTS.md) · [Tracker #12](https://github.com/aaf1007/connect2/issues/12)

- [ ] User approved behavior, scope, limits and the four [decisions](spec.md#decisions-for-review).

No implementation starts before this box is checked.

## Design verification

- [x] Rendered the component, storage, analysis sequence and two view state diagrams with Mermaid 11.17.2 in Chromium. Inspected all five for readable labels and failure paths.
- [x] Checked relative links and anchors, Markdown whitespace and coverage of J1–J9 by the tasks below.
- [x] Ran a throwaway script of the extraction rules on the worked example. It produced the six requirements in the spec. No application code or tests were added.

## Ordered work

One issue is one session and one focused PR. For each, write the smallest failing test, check that it fails for the expected reason, make the smallest fix and rerun the related suite. Record both observations under Evidence.

| Order | Issue | Criteria | Depends on | Task | Test and expected observation | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [#7](https://github.com/aaf1007/connect2/issues/7) | J2, J8 | Approval | Migrate `career.jobs`. Add create, list and read. Bound the body, extend the safe 422 handler and extend fixture cleanup. | `POST /jobs` returns 404 first. Then an exact round trip with outer spaces and line breaks, newest-first listing, 200 for an identical repeat and 409 for a changed one. Reject blank, NUL, over-limit and chunked oversized input without echoing it. Bob gets 404 and an empty list. The runtime role cannot update a job. Populated facts survive the upgrade. Downgrade refuses while jobs exist. | Pending |
| 2 | [#8](https://github.com/aaf1007/connect2/issues/8) | J1, J2, J8 | #7 | Add the Jobs view with paste, correction, save, list and open. | No Jobs control exists first. Then no request before **Save job**, field errors, a kept draft after rejection, one job after a lost response, and a cleared draft on sign-out or account change. Switching views keeps a draft and a résumé review. Playwright checks reload, keyboard use and 320 px. | Pending |
| 3 | [#9](https://github.com/aaf1007/connect2/issues/9) | J3, J4, J7, J8 | #7 | Add the rules, the skill list, `career.analyses` and the analysis route. | The rules module is missing first. Then the [worked example](spec.md#worked-example), look-alike names, unlisted names beside listed ones, a heading and text on one line, negation, repeats, prose, an unrelated posting, over 200 requirements and slow-pattern inputs. A raised error returns 503, writes nothing and keeps posting text out of the response and logs. A repeat leaves one row. A failed repeat keeps the earlier row. | Pending |
| 4 | [#10](https://github.com/aaf1007/connect2/issues/10) | J5, J6, J7, J8 | #9 | Add the comparison route over current facts. | The route returns 404 first. Then Python evidence with its ID, version and source, a Kubernetes gap with only Docker saved, and either skill supporting “C++ or Go”. Edits and removals change the next read. An unanalyzed job is `not_analyzed`. Bob’s identical skill never appears for Alice. All fact rows are equal before and after. | Pending |
| 5 | New issue, 004g | J8, J9 | #8, #9 | Grant DELETE on jobs. Add removal with confirmation. Only if decision 4 is approved. | `DELETE` returns 405 first. Then the job and its analysis are gone, facts remain, Bob gets 404 and a failed removal keeps the job listed. Removal during analysis returns 404 from the analysis. | Pending |
| 6 | [#11](https://github.com/aaf1007/connect2/issues/11) | J3–J8 | #8, #10 | Show results, states and retry. Start analysis after a save. Run the [review demonstration](spec.md#review-demonstration). | Results are absent first. Then three outcomes with source wording and partly compared notes, six distinct messages with no gaps, retry without a second job and no late response from another job or account. Playwright runs the full demonstration with two accounts, keyboard and 320 px, and inspects storage, logs and leftover rows. | Pending |

#8 and #9 can run in either order after #7.

## Issue wording to reconcile

Update these issues once the spec is approved. They are unchanged until then.

| Issue | Current wording | Proposed change |
| --- | --- | --- |
| #7 | “typed create/read contract” | Add an owner-scoped list. Without it a job cannot be found after reload. |
| #9 | “failed provider request” | No provider exists. Use a failure raised inside the rules. |
| #10 | “Reject foreign or missing fact IDs and unrelated requirement IDs” | No request accepts these IDs. Verify with two owners that evidence only comes from the signed-in account. |
| #10 | “approved rules for profile versions and stale results” | Matches are read from current facts, so there is no stale state. Each result carries the fact’s version. |
| #10 | Evidence or “an explicit gap” | Add **Check yourself** for lines the rules cannot judge and a note for lines compared only in part. |
| #12 | Six issues | Add 004g for removal if approved. |

## Completion checks

- [ ] Record the failing and passing observation for every task above.
- [ ] Run `pnpm verify`, `pnpm test:db` and `pnpm --filter @connect2/web build` sequentially.
- [ ] Run `pnpm test:db --docker` and `pnpm test:auth`. Check that services stop and test users, facts and jobs are removed.
- [ ] Update the API contract, architecture, README and diagrams. Render changed diagrams again.
- [ ] User reviewed the full demonstration. Keep #12 open until then.
