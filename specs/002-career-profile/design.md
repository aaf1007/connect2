# Milestone 002 — Career profile design

**Approved for implementation · 2026-12-14** · [Criteria](spec.md) · [Architecture](../../docs/architecture.md)

## Ownership and service boundaries

Reuse the [authentication flow](../001-authentication/design.md). Load facts after the dashboard verifies the account. FastAPI verifies every profile request independently through `Depends(current_user)`. A second dependency provides a SQLAlchemy session for one request. This keeps the database transaction separate from the browser’s login session and lets tests substitute an isolated database.

```mermaid
flowchart TB
    UI[Next.js profile editor] -->|Bearer token and facts| API[FastAPI profile routes]
    API --> User[current_user]
    User -->|Verify token| Auth[Supabase Auth]
    User -->|Verified owner ID| Store[Profile queries]
    API -->|Validated changes| Store
    Store -->|Owner scoped SQL| DB[(Private PostgreSQL schema)]
    User -->|Rejected or unavailable| Error[401 or 503]
```

Use the local Supabase PostgreSQL instance and a server-only database connection. The [local launcher](../../apps/api/local_db.py) applies migrations with the local database administrator and gives the running API a separate restricted login. FastAPI closes the transaction before sending the response so a failed commit cannot appear successful. Alembic creates a private schema outside the exposed Data API schemas. Grant the runtime role only the necessary table access. Deny direct reads and writes by browser roles. Filter every query by verified owner, including parent checks and conflict recovery. Reject owner and source-kind fields in write bodies. Never log profile bodies, SQL parameter values, validation inputs or credentials.

## Fact storage

The profile is the collection of facts for one account. An empty collection needs no profile row. One table keeps IDs, sources and edit rules consistent across kinds. The tradeoff is that FastAPI must validate the different JSON payloads. Use a Pydantic discriminated union keyed by `kind` to generate distinct TypeScript shapes for the editor.

```mermaid
erDiagram
    ACCOUNT ||--o{ FACT : owns
    FACT o|--o{ FACT : "role groups achievements"
    ACCOUNT {
        uuid id PK
    }
    FACT {
        uuid owner_id PK
        uuid id PK
        string kind
        uuid role_id FK
        jsonb details
        string source_kind
        string source_note
        int version
    }
```

- The account is the existing Supabase identity. Store its UUID without copying email or creating a second account table. Use a composite primary key of owner and fact ID. Two owners can safely submit the same UUID.
- Use a composite foreign key from `(owner_id, role_id)` to `(owner_id, id)` with restricted deletion. Only achievements require a parent. Check that it is a role owned by this caller. Keep kind and parent immutable. The constraint prevents a concurrent delete from orphaning a new achievement.
- Role details contain employer and title. Education contains institution and program. Both accept optional start and end months and a current flag. Achievement details contain a statement and skill details contain a name. Trim text, reject blank required fields and validate calendar months and ordering. Never invent a missing date.
- FastAPI sets `source_kind` to `manual` on creation. The optional note is user-editable. Later imports can add document references without changing existing IDs. Confirmed deletion removes the row and note. This milestone stores no history.

## HTTP contract

All paths require a bearer token and return `Cache-Control: no-store`. A fact response includes ID, kind, details, role ID when applicable, source kind, optional note and integer version. Omit owner ID. The list supplies versions for conditional writes.

| Request | Result |
| --- | --- |
| GET /profile/facts | 200 with the caller’s facts, including an empty list on first use |
| POST /profile/facts | Accept a draft UUID, kind, details, optional note and applicable role ID. Return 201 with version 1. A reused ID for this owner returns 409 without inserting another row. |
| PUT /profile/facts/{id} | Send the original kind, editable details and note. The parent and ID cannot change. Require the last seen version in a quoted `If-Match` header. Return 200 with the incremented version. |
| DELETE /profile/facts/{id} | Require the same version check. Return 204 after deletion or 409 if achievements still reference the role. |

Use 401 for missing or rejected credentials, 404 for missing or foreign targets and parents, 422 for invalid fields, 428 for a missing precondition, 412 for a stale version and 503 for unavailable dependencies. Return safe field messages without raw rejected input. Extend local CORS for PUT, DELETE and `If-Match`. Regenerate the shared OpenAPI client types and check response shapes at runtime.

## Writes and conflict recovery

Use one transaction per write. Include owner, ID and expected version in the update or delete itself. A prior read alone cannot prevent two tabs from overwriting one another.

```mermaid
sequenceDiagram
    participant Web as Editor
    participant API as FastAPI
    participant DB as PostgreSQL
    Web->>API: Save changes with version 2
    API->>DB: Update matching owner, ID and version
    alt One row updated
        DB-->>API: Committed version 3
        API-->>Web: 200 with saved fact
    else No matching row
        API->>DB: Look up ID for this owner
        alt Newer version exists
            API-->>Web: 412 stale version
            Web->>API: Reload latest facts
            Web->>Web: Compare saved text with retained draft
        else Missing or owned by another account
            API-->>Web: 404 unavailable
        end
    else Database unavailable
        API-->>Web: 503 retry later
        Web->>Web: Keep unsaved draft
    end
```

Generate a UUID once per new draft. If the response is lost, retry with that same ID. On duplicate, reload the caller’s facts. Accept an identical saved fact as success. If it differs, show both versions. After a stale edit, let the user discard the draft or explicitly resubmit against the displayed version. A stale deletion requires a fresh confirmation. Never automatically replay a write after switching accounts.

## Editor and session lifecycle

On desktop, the profile groups achievements under each role and keeps skills and education in a second column. On narrow screens the sections stack in reading order. A single white panel separates profile entries from the panoramic background. Fine dividers group related entries. A lighter overlay keeps the phone heading legible as the mountains move behind the text. Sign-in uses the same panorama and fades to charcoal behind the connection status. Instrument Serif is reserved for page titles. Geist and Lucide keep form labels, dates and actions compact. Both fonts and the original WebP image ship with the app.

Use a native modal dialog for edits, removal and conflict review. This keeps the saved profile visible and lets the browser isolate keyboard focus. Focus the first field on open and the first invalid field after validation. Close the dialog during React layout cleanup while it is still attached so Escape returns focus to the opening control. While saving, keep the dialog open until the write resolves.

```mermaid
stateDiagram-v2
    [*] --> Hidden
    Hidden --> Loading : Verified account
    Loading --> Ready : Loaded list or empty state
    Loading --> Unavailable : Load failed
    Unavailable --> Loading : Retry
    Ready --> Editing : Add or edit
    Editing --> Ready : Cancel
    Editing --> Saving : Save
    Saving --> Ready : Confirmed
    Saving --> Editing : Invalid or unavailable
    Saving --> Comparing : Conflict
    Comparing --> Editing : Keep draft and review
    Comparing --> Ready : Use saved value
    Ready --> Confirming : Remove
    Confirming --> Ready : Cancel or deletion confirmed
    Confirming --> Ready : Blocked, explain dependencies
    Confirming --> Loading : Stale, reload before confirming again
```

From **every state**, sign-out or account change hides the panel, clears drafts and cancels outstanding work. Ignore late responses using the account and request identity. Keep drafts in memory only. During a same-account token refresh, hide private content until verification succeeds and preserve the draft only for that account. Disable duplicate submissions. Show errors beside the relevant fields and keep the public connection indicator independent.

For a same-account refresh the editor keeps the draft in memory and reloads saved facts after verification. React keys the editor by verified owner ID, so changing users discards the old editor. Schedule the initial read in a microtask to let React Strict Mode cancel the first mount before a request goes out.

## Test strategy

Start with failing API and editor tests for each behavior in the [task checklist](tasks.md). Keep baseline checks independent of service credentials. Run Alembic and concurrency checks on a disposable PostgreSQL cluster. Prefer a private Unix socket with local tools to avoid running the Docker VM. Retain PostgreSQL 17 via Testcontainers for version parity. Both test backends use 16 MB of shared buffers, 1 MB of work memory per operation and a 20-connection limit.

The local Supabase launcher identifies the project by the Supabase CLI’s Docker label. If any project service is running, the launcher leaves the stack and its restart policy alone. Otherwise, after successful startup it disables Docker restarts on that project’s containers and stops them on exit. This keeps a session interrupted by Docker shutdown from returning at the next boot. The local API keeps one idle connection and allows four additional connections for concurrent requests. Extra connections close on return to the SQLAlchemy pool. Production pool settings stay unchanged.

Use two disposable local Supabase accounts in Playwright for the complete browser flow. Inspect the database after cleanup and remove only the test accounts and their facts. No hosted service, model or file storage is needed.
