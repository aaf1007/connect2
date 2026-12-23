# Connect2 product requirements

Draft for review

## First release

A job seeker can take an existing résumé and a job description, identify where their experience fits, and download a tailored PDF they have checked. The original résumé stays intact. The user can finish this flow without installing an extension or connecting an inbox.

The first release covers milestones 000–005. It starts with a pasteable job description and a text-based PDF résumé. These input choices keep the first release testable with a small set of realistic documents.

## What the user should be able to do

| ID | User need | Observable result |
| --- | --- | --- |
| P1 | Keep my work private | After signing in, I can return to my work. Another account cannot read or modify my profile, files or drafts. |
| P2 | Correct my background once | I can edit imported roles, dates, achievements, skills and education before using them. A failed import leaves existing facts intact. |
| P3 | Understand the job | I can paste a posting, correct its company and role, and see each requirement alongside supporting experience or a clearly labeled gap. |
| P4 | Control the wording | I can compare each proposed change with the original, inspect the facts behind it, edit or reject it, and keep the master profile unchanged. |
| P5 | Trust the result | I can preview and download the same PDF. A failed check is visibly marked unavailable. Unsupported claims require correction or confirmation of the underlying fact before export. |
| P6 | Return to an application | Reopening a saved job shows the posting, approved changes and exact exported version, even after later profile edits. |

For example, if a posting requires Kubernetes and the profile lists Docker alone, the comparison shows Kubernetes as a gap. The draft may highlight Docker experience. Adding Kubernetes requires the user to supply supporting experience.

## Milestone order

| ID | Milestone | Demonstration |
| --- | --- | --- |
| [000](../specs/000-foundation/spec.md) | Foundation | Start the web app and FastAPI locally, observe a successful call and recover from an unavailable API. |
| [001](../specs/001-authentication/spec.md) | Authentication | Sign in, sign out and demonstrate isolation between two accounts. |
| [002](../specs/002-career-profile/spec.md) | Career profile | Save, correct and remove individual facts with their sources. |
| [003](../specs/003-resume-import/spec.md) | Résumé parsing | Import a text PDF, resolve uncertain fields and confirm the changes. |
| [004](../specs/004-job-analysis/spec.md) | Job analysis | Save a posting and inspect matching facts and gaps. |
| 005 | Résumé tailoring and PDF export | Review proposed edits, preview the result, export it and reopen the saved version. |
| 006 | Browser extension | Capture an active posting and recover with manual paste when capture fails. |
| 007 | Application autofill | Preview and fill selected fields, confirm sensitive answers and leave submission to the user. |
| 008 | Recruiter discovery | Review contact relevance and address verification independently, or enter a contact manually. |
| 009 | Email outreach | Draft without Gmail and explicitly approve each recipient, message and attachment before sending or scheduling. |
| 010 | Application tracking | Record stages, next actions, interviews and outcomes against saved jobs. |

## Release evaluation

Run the first release with synthetic profiles and representative postings. Include an unrelated role, a missing skill, an unreadable PDF, conflicting dates, a failed model request and two independent accounts. Verify P1–P6 and review exported text and layout. Any cross-account disclosure, silent loss of edits or invented claim in an approved test fixture blocks release.

During a pilot, measure time from first upload to export, completion rate, corrections per draft and reported unsupported claims. Establish a baseline before setting performance targets. Keep résumé content and contact details out of analytics.

Automated submission, inbox reading, bulk outreach, billing and interview coaching are outside the first release.
