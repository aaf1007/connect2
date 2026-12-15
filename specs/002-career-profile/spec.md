# Milestone 002 — Career profile

**Approved for implementation · 2026-12-14** · [Design](design.md) · [Tasks](tasks.md)

## User stories

- As a job seeker, I want to save my experience once and correct individual facts without rewriting my résumé.
- I want to see where each claim came from so I can check it before using it in an application.
- On a shared computer, I want my saved work and unfinished edits to stay private.

This covers profile ownership in P1 and manual correction in P2 of the [product requirements](../../docs/PRD.md). Import review follows in Milestone 003.

## Scope

Add a **Career profile** section to the signed-in dashboard. Each role, achievement, skill or education entry is one fact with its own stable ID. A role groups its achievements. Each fact shows **Added manually** and an optional source note, such as “Q2 project retrospective”. Saving confirms the user's statement. The app makes no independent claim about its accuracy.

| Entry | Required | Optional dates |
| --- | --- | --- |
| Role | Employer and title | Start month, plus an optional end month or Present |
| Achievement | A saved role and one statement | — |
| Skill | Skill name | — |
| Education | Institution and program | Start month, plus an optional end month or Present |

All four kinds accept a source note. Dates use month precision. Leaving the end blank means unknown unless the user selects Present.

## Acceptance criteria

| ID | Scenario | Observable result |
| --- | --- | --- |
| C1 | Open a profile | Signed-out visitors see no profile. A new signed-in account sees an empty state with an add action. A failed load offers Retry and never appears as an empty profile. |
| C2 | Save each kind of fact | Save a role, an achievement under it, a skill and an education entry. After signing out and back in, each appears once with its source and any supplied dates. Repeated clicks during a save create one entry. |
| C3 | Correct an entry or cancel | Editing a title, date, statement or note preserves the fact ID, its original source and unrelated facts. Cancel leaves stored values unchanged. Changes survive reload. |
| C4 | Enter invalid data | Blank required text, impossible months, an end before the start, Present with an end month, and a missing role for an achievement produce actionable errors. Keep the draft and leave saved facts unchanged. |
| C5 | Remove one fact | Canceling confirmation keeps the fact. Confirming removes only that fact, including its note, across reloads. A role with achievements cannot be removed until those achievements are removed. Explain which entries block removal. |
| C6 | Switch accounts or supply another user's ID | Bob cannot list, change, delete or attach an achievement to Alice's facts. Missing and foreign IDs look identical. Switching accounts clears the prior list and draft immediately. A delayed response cannot restore either. |
| C7 | Lose a response or edit in two tabs | A failed save keeps the draft while the session remains active. Retrying an uncertain create never duplicates it. A stale edit or delete cannot overwrite a newer save. Show the current value alongside the draft and require an explicit decision before replacing it. |

## Review demonstration

Alice saves a role at Northwind and an achievement with a source note. She corrects the role’s dates, then tries to remove the role. The dashboard explains why the achievement must be removed first. In a second tab she corrects the achievement. A stale save in the first tab leaves the newer text intact. Bob signs in on the same browser and sees his own empty profile. Alice signs back in, removes the achievement and reloads to confirm the role remains.

## Outside this milestone

PDF uploads, parsing, AI suggestions, contact details, job matching, draft exports, revision history and account deletion are deferred. Use synthetic data for development and review.
