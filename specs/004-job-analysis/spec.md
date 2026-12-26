# Milestone 004 — Job analysis

**Draft for review · not approved** · [Design](design.md) · [Tasks](tasks.md) · [Product requirements P1, P3 and P6](../../docs/PRD.md) · [Tracker #12](https://github.com/aaf1007/connect2/issues/12)

## User stories

- As a job seeker, I want to paste a posting and set the right company and role so I can come back to it later.
- Before I apply, I want to see which requirements my profile already supports, with the entry behind each one.
- When my profile does not mention something, I want to see a gap instead of a guess.
- If the analysis breaks, I want to know it broke. It must never look like a list of gaps.

## Job flow

Choose **Jobs** beside the career profile. Paste a posting, enter its company and role, correct either one and choose **Save job**. The saved job opens and its analysis starts. Each requirement appears with its wording from the posting and one of three outcomes.

| Outcome | Meaning |
| --- | --- |
| **Evidence found** | At least one saved entry names this skill. The entry, its source label and any source note are shown. |
| **Gap** | Connect2 did not find this name in the saved entries. |
| **Check yourself** | The line has no skill name Connect2 recognizes, or it says something is not needed. No claim is made either way. |

Connect2 compares names. It does not judge years, level or quality, and the page says so. When a line contains more than the names compared, a note beside it says which names were checked, for example “Only Python was compared on this line.” The full posting stays visible beside the results because the rules can miss a requirement.

## Scope and limits

- English postings pasted as plain text, up to 30,000 characters. Company and role are required, up to 200 characters each. Use synthetic postings during development.
- A saved posting, company and role cannot be edited. Correct them before saving.
- Recognized names come from a list in the repository. Start with about 150 common languages, frameworks, databases, cloud, data, testing and design tools. Other wording is marked by the note above or appears under **Check yourself**.
- Up to 200 requirements per posting.
- One analysis per job. **Analyze again** replaces it.
- Exclude résumé rewriting, PDF export, URL fetching, browser capture, model calls, match scores, application stages, search, links to a specific job and email.

## Acceptance criteria

| ID | Scenario | Observable result |
| --- | --- | --- |
| J1 | Paste and correct | Only signed-in users can start. Pasting and typing send nothing until **Save job**. A blank or over-limit posting, company or role is flagged on its field. **Cancel** saves nothing. The flow works by keyboard at desktop width and at 320 px. |
| J2 | Save and reload | After reload the job is listed with the corrected company and role, and it opens with the posting exactly as submitted, including line breaks and outer spaces. A rejected save keeps the draft. A double click, or a retry after a lost response, leaves one job. |
| J3 | Find requirements | Every requirement shows wording copied exactly from the posting. “Python and Kubernetes” gives two requirements. “C++ or Go” gives one that either skill supports. Java and JavaScript stay distinct, as do C, C++ and C#. A repeated skill appears once with each distinct source line. **Preferred** appears only where every mention is marked optional. A heading and its text on one line, such as “Requirements: Python and Kubernetes”, works the same way. |
| J4 | Handle unclear or hostile text | A line under a requirements heading with no recognized name, or with a negation such as “No C# experience needed”, appears as **Check yourself**. “Python and Snowflake”, with Snowflake missing from the list, gives a Python requirement with the note “Only Python was compared on this line.” Instructions, markup and links in the posting display as plain text. Nothing is executed or fetched. |
| J5 | Compare with the profile | A Python requirement shows the saved Python entry with its source label. Kubernetes with only Docker saved is a gap. An unrelated posting can have no evidence at all. “5+ years of Python” shows that wording and the same note beside the evidence. |
| J6 | Change the profile | Editing, adding or removing an entry changes the result the next time the job is shown. Removing the last supporting entry turns evidence into a gap. Saving, analyzing and comparing never change a profile entry. |
| J7 | Analysis is missing, empty or fails | Loading, not analyzed, analysis failed, too many requirements, comparison unavailable and no requirements recognized are six distinct messages. None of them shows a gap. Too many requirements offers no retry, because the result would be the same. **Retry** keeps the job and leaves one set of results. If **Analyze again** fails, the earlier results stay. |
| J8 | Keep jobs private | Another account cannot list, open or analyze the job, and gets the same response as for a job that does not exist. Direct browser database roles have no access. Sign-out or an account change clears the draft and open job, and late responses cannot restore them. Posting text, company and role stay out of logs, error responses and browser storage. |
| J9 | Remove a job | After a confirmation naming the company and role, the job and its analysis are deleted. A failed removal keeps the job. Profile entries stay intact. *Proposed addition, see decision 4.* |

## Worked example

Alice has saved **Python** and **Docker** skills. She pastes this posting.

```text
Requirements:
- 5+ years of Python
- Python and Kubernetes
- C++ or Go
- No C# experience needed
- Clear written communication
Nice to have
- SQL and Snowflake
```

| Requirement | Wording shown | Outcome |
| --- | --- | --- |
| Python | “5+ years of Python”, only Python compared, and “Python and Kubernetes” | Evidence found, the Python skill |
| Kubernetes | “Python and Kubernetes” | Gap |
| C++ or Go | “C++ or Go” | Gap |
| Line to check | “No C# experience needed” | Check yourself |
| Line to check | “Clear written communication” | Check yourself |
| SQL, preferred | “SQL and Snowflake”, only SQL compared | Gap |

Docker is not mentioned in the posting, so it does not appear.

## Review demonstration

Alice pastes the example, types the wrong company, corrects it and saves. Show the Python evidence and the Kubernetes gap, then reload and open the job again. Force one failed analysis on a second job, check that no gaps appear and retry. Add a Kubernetes skill to the profile, return to the job and see the evidence. Compare the untouched entries before and after. Switch to Bob and verify that he sees none of Alice’s jobs and cannot open one by its ID.

## Decisions for review

The spec is written on the recommended options. Changing one updates the criteria listed.

| # | Decision | Recommended | Alternative | Affects |
| --- | --- | --- | --- | --- |
| 1 | How to find requirements | Local rules and a skill list. Free, private and repeatable. Misses unusual wording. Names outside the list are flagged but not compared. | A hosted model reads free-form text better. It adds a key, cost, a provider that receives the posting, and failures that vary between runs. | J3, J4, J7 |
| 2 | A line the rules cannot judge | A third outcome, **Check yourself**, and a note on lines compared only in part. P3 in the PRD names only evidence or a gap. | Call every such line a gap. This would report “Clear written communication” as missing without checking. | J4, J5 |
| 3 | Company and role | The user types both before saving. | Prefill them from labels such as “Company:”. Pasted pages rarely have these, so many guesses would be blank or wrong. | J1 |
| 4 | Removing a job | Add removal in this milestone as one extra small issue. A saved posting cannot be edited, so this is the only way to undo a wrong paste. | Defer it. Saved postings stay until a later milestone. | J9 |
