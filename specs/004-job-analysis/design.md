# Milestone 004 — Job analysis design

**Draft for review · not approved** · [Spec](spec.md) · [Tasks](tasks.md) · [Architecture](../../docs/architecture.md)

## Three steps that fail separately

Saving, analyzing and comparing are separate requests. A failed analysis cannot lose a posting, and a comparison always uses the current profile.

```mermaid
flowchart TB
    Web[Next.js Jobs view]
    subgraph API[FastAPI, verified account]
        Save[Save job]
        Analyze[Analyze with local rules]
        Compare[Compare names]
    end
    subgraph DB[PostgreSQL, private career schema]
        Jobs[(jobs)]
        Analyses[(analyses)]
        Facts[(facts)]
    end
    Web -->|Posting and details| Save
    Web -->|Job ID| Analyze
    Web -->|Job ID| Compare
    Save -->|Insert once| Jobs
    Jobs -->|Posting| Analyze
    Analyze -->|Replace result| Analyses
    Analyses -->|Requirements| Compare
    Facts -->|Read only| Compare
```

Compare also reads the posting to show excerpts. Every request resolves `Depends(current_user)` and filters by that owner. No request accepts an owner, a fact ID or a requirement from the browser. No provider, queue or extra service is added.

## Storage

```mermaid
erDiagram
    JOBS ||--o| ANALYSES : "has at most one"
    JOBS {
        uuid owner_id PK
        uuid id PK
        text company
        text title
        text posting
        timestamptz created_at
    }
    ANALYSES {
        uuid owner_id PK, FK
        uuid job_id PK, FK
        uuid id "new on each replacement"
        jsonb requirements
        timestamptz created_at
    }
    FACTS {
        uuid owner_id PK
        uuid id PK
        integer version
    }
```

`facts` has no link to the other tables. Matches are computed when read and never stored.

- **Jobs are write-once.** The runtime role gets SELECT and INSERT on `career.jobs`. The snapshot cannot be updated, even by a bug.
- **An analysis is one row.** It is either complete or absent, so partial results cannot exist. No row means not analyzed. An empty list means no requirements were recognized. The runtime role gets SELECT, INSERT and UPDATE on `career.analyses`.
- **Requirements store positions.** Each has a number, skill names, a preferred flag and its source lines. A source line stores start and end positions in the posting, the names found there and whether other words remain. FastAPI slices the excerpt from the saved posting when responding, so stored wording cannot drift from the source. The API returns the text because Python and JavaScript count some characters differently.
- **References.** A requirement is identified by its analysis ID and number. A replacement gets a new analysis ID, so an old reference cannot point at a different requirement. Milestone 005 copies the evidence it uses into a draft ([#14](https://github.com/aaf1007/connect2/issues/14)).
- **Ownership in the database.** The analysis has a composite foreign key on owner and job with `ON DELETE CASCADE`. Browser roles get no access. Each migration refuses to downgrade while its table has rows.

A separate requirements table would allow foreign keys from later drafts. It also adds partial-write and replacement handling now. Use one row until 005 shows it needs the keys.

### Why matches are not stored

Facts are edited in place and deleted. A stored match would need stale and deleted states, and a foreign key to `facts` would change how profile deletion works. Reading current facts avoids both. The cost is that a comparison can change between visits, which J6 asks for. Freezing evidence belongs to the approved draft in 005.

## Finding requirements

Rules live in one module that takes the posting and returns requirements. It has no access to the profile or the network.

1. Split the posting into lines and sentences. Strip bullet marks. Keep each piece’s position.
2. Track known headings, alone on a line or followed by a colon and text. Lines under headings such as Requirements, Qualifications or Must have are requirement lines. Nice to have and Preferred qualifications also mark them preferred. Headings such as Responsibilities and Benefits end the section.
3. Outside those sections, use a sentence only if it has both a recognized skill and a cue such as “required”, “must have” or “experience with”.
4. Find skill names from a list in the repository with aliases such as K8s. Match whole names, so Java does not match JavaScript and C does not match C++.
5. Treat names that are also ordinary words or letters, such as Go, R, C and Excel, strictly. Require exact case and a following separator, “and”, “or” or line end. “Go above and beyond” is then a line to check. Some real mentions, such as “Strong Go experience”, also become lines to check.
6. Emit one requirement per skill. Skills in a list joined by “or” become one requirement that any of them supports. A slash or comma alone does not group. “AWS/GCP” gives two, so a missing skill is never hidden.
7. Emit a line to check when a requirement line has no recognized name or contains a negation. When a line has recognized names, remove them along with joining words and the cue and optional phrases. If any words remain, mark the line as partly compared. This covers “5+ years of Python” and “Python and Snowflake”, so an unlisted name is never hidden behind a match.
8. Merge repeats of the same skill set, or of the same line after collapsing spaces and case. Keep every distinct source position. Mark the result preferred only if all its mentions are.

Before saving, validate the whole result. Numbers run from 1, positions fall inside the posting and each excerpt contains the claimed name or one of its aliases. Allow at most 200 requirements. Reject a larger result with a clear message. Never cut it short silently.

A throwaway script of these rules produced the [worked example](spec.md#worked-example). Seven repetitive inputs of about 30,000 characters each took under 0.4 seconds with a list of 168 names. The implementation keeps such inputs as tests, because a slow pattern would block an API worker.

### Known misses

An unknown heading inside a requirements section keeps the section open, so extra lines to check can appear. Lines under an unknown opening heading such as “Who you are” are skipped unless they contain a cue. A saved achievement such as “Built Go services” does not count as Go under the strict rule, so Go can show as a gap. Requirements written as prose without a cue are not found. “R and D” can be read as R. The gap wording says the name was not found, never that the user lacks the skill. The visible posting lets the user catch the rest.

## Comparing with the profile

Run the same skill finder over skill names, achievement statements, role titles and education programs. Exclude employers, institutions and source notes, which can name a product without showing experience. A skill entry whose whole name equals a listed name or alias matches in any case, so a saved “go” supports Go.

| Requirement | Result |
| --- | --- |
| Any of its names is found in a saved entry | Evidence found, with every supporting entry. Skills come first. |
| None is found | Gap |
| Line to check | Check yourself. No comparison is made. |

Evidence reuses the existing `Fact` response, so it carries the ID, version, source kind, page and note. A related tool is never evidence. Docker does not support Kubernetes.

## HTTP contract

All routes need the bearer token and return `Cache-Control: no-store`.

| Request | Contract |
| --- | --- |
| `POST /jobs` | Client-generated ID, company, title and posting. Returns 201 with the job. Repeating the same ID and content returns 200 with the saved job. The same ID with different content returns 409. |
| `GET /jobs` | The owner’s jobs, newest first, with ID, company, title and creation time. No posting text and no paging yet. |
| `GET /jobs/{id}` | The job with its exact posting. |
| `POST /jobs/{id}/analysis` | No body. Runs the rules, saves or replaces the analysis and returns 200 with its requirements and excerpts. |
| `GET /jobs/{id}/comparison` | `not_analyzed`, or `complete` with each requirement, its outcome and evidence. A list with no items means none were recognized. |
| `DELETE /jobs/{id}` | 204. Pending decision 4 in the spec. |

Use 401 for authentication, 404 for a missing or foreign job, 409 for a reused ID, 413 for an oversized body, 422 for invalid fields or too many requirements and 503 for a failed analysis or unavailable service.

### Details the existing code does not cover

These come from reading the current modules and probing the installed packages with a temporary PostgreSQL 18 server.

- FastAPI reads and parses a declared JSON body before it runs dependencies. For `POST /jobs`, use a dependency that resolves the account first, then reads at most 256 KiB from the stream and validates it. This follows the résumé upload. Raise the validation failure as `RequestValidationError` so the safe handler formats it. Document the body from the model’s JSON schema in `openapi_extra` so the generated client stays typed.
- The default 422 response repeats the submitted input. The safe handler in `main.py` covers only `/profile/`. Extend it to `/jobs` before accepting a posting.
- The shared `Fields` model strips outer spaces. Use it for company and role, never for the posting.
- PostgreSQL rejects NUL characters, which `database()` would report as an unavailable profile. Reject them with 422.
- Pydantic errors include the input when logged. Set `hide_input_in_errors` on job and analysis models.
- `SELECT … FOR KEY SHARE` needs UPDATE permission, which jobs do not grant. If a job is removed during analysis, catch the foreign key violation and return 404, as `remove_fact` does for roles.

## Analysis, failure and retry

```mermaid
sequenceDiagram
    participant UI as Jobs view
    participant API as FastAPI
    participant DB as PostgreSQL
    UI->>API: POST analysis for a job ID
    API->>API: Verify identity
    API->>DB: Read the owned job
    alt Missing or another owner
        API-->>UI: 404 Job unavailable
    else Job found
        API->>API: Run rules and validate the result
        alt Rules fail or the result is invalid
            API-->>UI: 503, nothing written
            UI->>UI: Show Analysis failed and Retry
        else Too many requirements
            API-->>UI: 422 with the reason, nothing written
        else Valid result, including none recognized
            API->>DB: Insert or replace one row
            alt Commit fails
                API-->>UI: 503, earlier row intact
            else Committed
                API-->>UI: 200 Requirements
                UI->>API: GET comparison
                API->>DB: Read analysis and current facts
                API-->>UI: Evidence, gaps and lines to check
            end
        end
    end
```

Catch any exception from the rules at the route, log only its type and return “Analysis failed. Your job is saved.” Failures are not stored. After a reload the job shows **Not analyzed**, which is accurate. A retry helps with connection and database failures. A fault in the rules repeats until the code is fixed, and the posting stays readable.

Tests replace the rules with a function that raises an error containing posting text. The browser test returns 503 for the first analysis request and lets the retry reach the API.

## Jobs view

Adding a job:

```mermaid
stateDiagram-v2
    direction LR
    [*] --> List
    List --> Draft : Add job
    Draft --> List : Cancel
    Draft --> Saving : Save job
    Saving --> Draft : Rejected
    Saving --> Uncertain : Response lost
    Uncertain --> Saving : Retry same job
    Uncertain --> List : Cancel and reload
    Saving --> OpenJob : Saved, start analysis
    List --> OpenJob : Open
```

Inside an open job:

```mermaid
stateDiagram-v2
    [*] --> Loading : Opened from list
    [*] --> Analyzing : Just saved
    Loading --> NotAnalyzed : No analysis
    Loading --> Results : Complete
    Loading --> Unavailable : Request failed
    Unavailable --> Loading : Retry
    NotAnalyzed --> Analyzing : Analyze
    Analyzing --> Loading : Result saved
    Analyzing --> Failed : Request failed
    Analyzing --> TooMany : Over 200 requirements
    Failed --> Analyzing : Retry
    Results --> Analyzing : Analyze again
```

- Add **Profile** and **Jobs** to the signed-in header. Keep both views mounted and hide the inactive one, so switching does not lose a job draft or an open résumé review. Reload the comparison whenever the job is shown again.
- Results is also the state for an empty list, with its own message. If **Analyze again** fails, show the error above the earlier results.
- Follow the profile’s session handling. Key the view by account, abort requests on sign-out or account change, ignore late responses and hide content during verification. Keep nothing in browser storage. Use a 30-second request limit.
- After a lost save response, lock the draft and retry with the same ID and content. This matches the résumé review and prevents a second job.
- Render the posting as text with its line breaks. Do not turn addresses into links. State each outcome in words as well as color.

## Verification strategy

Test the rules as plain functions with synthetic postings, including lists, prose, repeats, negation, “or”, unlisted names, inline headings, look-alike names, an unrelated role and slow-pattern inputs. Test ownership, exact text, replacement and permissions on disposable PostgreSQL. Test view states with controlled responses, then run the demonstration in Playwright with two local accounts. Extend `clean_fixtures` in `local_db.py` so test jobs are removed. See the [ordered tasks](tasks.md).
