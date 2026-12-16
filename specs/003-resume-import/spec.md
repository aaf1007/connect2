# Milestone 003 — Résumé import and review

**Complete · reviewed · 2026-12-14** · [Design](design.md) · [Tasks](tasks.md) · [Product requirements P1 and P2](../../docs/PRD.md)

## User stories

- As a job seeker, I want to start from my existing résumé so I can avoid retyping my career history.
- When the parser is unsure, I want to see the original wording, correct the interpretation and decide what belongs in my profile.
- If I already have a profile, I want to add missing details without losing work or creating duplicates.
- On a shared computer, I want my résumé and unfinished review to disappear when I sign out.

## Review flow

Choose **Import résumé** on the signed-in career profile. Select one text-based PDF, see its size and choose **Review PDF** to send it for parsing. Explain before upload that the review lasts up to 30 minutes, disappears on reload and saves only confirmed entries.

Review proposed roles, achievements, skills and education beside the relevant page text. On a phone, expand the source beside each entry. Edit fields, skip suggestions or attach an achievement to the correct role. A summary shows what will be added, what needs attention and what will be skipped. **Add N entries** is the only action that writes to the profile. Cancel returns to the original profile.

## Scope and limits

- Start with English, single-column résumés with selectable text and recognizable section headings. File limits are 5 MiB and 10 pages per PDF. Use synthetic examples during development.
- Use local text extraction and explicit parsing rules. Preserve names, wording, dates and metrics. Unsupported layouts can require manual entry.
- Add to the [existing profile](../002-career-profile/spec.md). Changes to saved entries still go through the profile editor.
- Defer OCR, DOCX, bulk imports, contact fields, storing or reopening original files, cross-device review drafts, model calls, job matching and PDF export.

## Acceptance criteria

| ID | Scenario | Observable result |
| --- | --- | --- |
| R1 | Choose a file | Only signed-in users can start an import. Choosing or replacing a file sends nothing until **Review PDF**. The file picker works by keyboard. The size and page limits and retention message are visible before submission. |
| R2 | Read a supported résumé | A two-page fixture produces at least one entry of each supported kind. Every suggestion has a page number and matching excerpt. The expected employer, title, program, institution, month ranges, skill names and achievement wording match the fixture. No new facts exist yet. |
| R3 | Encounter ambiguity | Year-only dates stay unresolved, never becoming January. Conflicting dates, missing required fields and unassigned achievements are flagged. Show unclassified career text for manual follow-up. Resolve each flagged suggestion by correcting it, explicitly leaving an optional value unknown, or skipping it. No inferred metrics, tools or job titles appear. |
| R4 | Review and cancel | Edit a proposal, exclude a skill and change an achievement’s parent. A skipped role cannot leave an included achievement without a parent. The count reflects only included entries. A blocking error or zero additions disables confirmation. Cancel discards the review without changing saved facts. |
| R5 | Import into a populated profile | Flag exact matches within the document and against the saved profile. Exclude repeats by default. A new achievement can use an existing owned role. A similar title with different dates stays distinct for review. Import never edits or deletes a saved entry. Reimporting the unchanged, unedited fixture offers zero duplicate additions. |
| R6 | Confirm and reload | Save all selected entries together. After reload each appears once with **Reviewed import**, its page and any user note. Skipped suggestions are absent. The existing editor can change or remove imported entries with the same validation and role protections. Editing retains the source. Manual entries keep their original labels, IDs and versions. |
| R7 | A file cannot be read | Reject empty, oversized, non-PDF, encrypted, damaged, image-only and over-limit files with an actionable reason. A timeout or exhausted parser capacity offers retry. A partly readable file identifies skipped pages. If nothing usable is found, offer manual entry. All these outcomes leave the profile intact. |
| R8 | A save fails or races another request | One invalid item, a missing parent or a database failure rolls back the batch. A recoverable failure keeps the review. A second click, two concurrent submissions or retrying after a lost response cannot add the same batch twice. If a selected saved role changes during review, require a fresh choice. Warn before expiry. On expiry, reload the profile and offer to start again. |
| R9 | Keep the review private | Another account cannot confirm a review or reference a foreign role. Sign-out, account change and reload clear the draft. Late responses cannot repopulate it. No uploaded file, filename, extracted page text or rejected suggestion is retained in application storage, logs or analytics. Only the confirmed entries and minimal retry metadata persist. |

## Review demonstration

Alice has a saved Python skill. Her two-page PDF lists Python, a role dated “2021–2023”, the achievement “Reduced report time by 24%” and a degree. Show the source for the achievement, correct the dates, skip the duplicate skill and confirm three entries. Reload, verify the labels and unchanged Python entry, then try an unreadable PDF. Switch to Bob and verify that neither the review nor Alice’s entries are visible.
