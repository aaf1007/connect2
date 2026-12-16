# Milestone 003 — Résumé import design

**Complete · reviewed · 2026-12-14** · [Spec](spec.md) · [Tasks](tasks.md) · [Architecture](../../docs/architecture.md)

## Separate reading from saving

Keep **Import résumé** in the existing profile. The two steps have different failure modes. Reading a file produces temporary suggestions. Confirmation validates a complete selection and commits it in one transaction. Calling the existing create endpoint in a loop would leave a partial profile after a failed request.

```mermaid
flowchart LR
    Web[Next.js review] -->|PDF and bearer token| Preview[FastAPI preview]
    Preview -->|Bounded bytes| Parser[Local Python parser]
    Parser -->|Page text and candidates| Preview
    Preview -->|Review or safe error| Web
    Web -->|Reviewed selection and token| Confirm[FastAPI confirmation]
    Preview --> Auth[Verified account]
    Confirm --> Auth
    Preview -->|Read existing facts| DB[(PostgreSQL)]
    Confirm -->|One transaction| DB
    Confirm -->|Saved IDs or correction needed| Web
```

Use the existing Supabase identity and private PostgreSQL schema. No hosted parser, model, object store, queue or additional Docker service is required. This keeps local development light and makes extraction reproducible. Rule-based recognition will miss some layouts. Expose those gaps during review.

## Upload and extraction

Use a raw `application/pdf` body for one file. The browser keeps the filename local. FastAPI resolves `Depends(current_user)` before the route reads `Request.stream()`. Count actual bytes as they arrive, including requests with no length header. Reject an oversized declared length early. Document the binary body in OpenAPI. Do not open a database transaction while receiving bytes or parsing.

Use `pypdf` behind the page-text interface verified by [task 1](tasks.md). Run one short-lived parser process at a time per local API worker, with bounded input, output and memory, a ten-second wall clock limit and termination on timeout. Pass bytes through a pipe, keep database credentials out of the child environment and discard parser diagnostics containing document content. Linux enforces a 384 MiB address-space limit. On macOS the worker samples peak resident memory every 50 ms. This check can overshoot during native allocations. A process boundary alone does not sandbox hostile files. Use synthetic PDFs until resource isolation is verified on the deployment target.

1. Check PDF structure, encryption and page count. Extract text page by page, preserving page boundaries and original lines. Limit extraction to 100,000 characters. Stop at 1,000 suggestions to bound ticket and form expansion from dense delimited lists. Reject over-limit output instead of presenting a truncated document as complete.
2. Normalize whitespace for matching while preserving source excerpts. Recognize headings such as Experience, Skills and Education. Start with explicit role and school blocks, bullets and delimited skills. Treat links, instructions and embedded content as inert data. Never follow a link or execute content.
3. Parse explicit months and Present. Preserve uncertain date text in the excerpt and flag it. A bullet with no clear parent needs assignment. A partially recognized entry stays editable. Group unmatched lines by page for the user to check. Exclude contact headers from proposed facts.
4. Compare proposals with the owner’s facts. Use kind and normalized details, including dates and current status. Trim, collapse whitespace and case-fold for comparison only. Preserve punctuation so C and C++ stay distinct. Compare achievements within their resolved role. Ignore source notes when matching. Show the first matching entry and exclude repeats. For unresolved ranges, compare the original wording within the same file. A saved role with no dates cannot establish whether two different year ranges match. Allow correction and recheck after edits.

### Example review

Use this synthetic fixture as the first parser test. Alice already has a manual Python skill. Page one has an Experience heading and page two has Skills and Education headings.

| Source text | Proposed entry | Review action |
| --- | --- | --- |
| Page 1 · Product Designer at Northwind (2021–2023) | Role with both months unset | Mark the months unknown, or enter dates Alice confirms. |
| Page 1 · Reduced report time by 24% | Achievement under Northwind | Keep the exact metric and confirm the parent. |
| Page 2 · Python | Skill matching the saved entry | Skip the duplicate. |
| Page 2 · BSc in Computer Science, West College | Education with no dates | Accept without dates. |

The button reads **Add 3 entries** once the dates are resolved. A second upload of the same résumé after dates were corrected can produce a near match. Show the saved role for comparison and allow the user to select it as the parent without inserting a new role.

## Review lifecycle

Keep the review in an account-keyed React component. Reuse the existing field controls and month validation messages. On desktop show a list of suggestions beside the selected entry and its expanded source. On phones expose it through an inline disclosure. Render plain text and associate each issue with its field. Move focus to the first blocker, announce progress and restore focus to **Import résumé** on cancellation.

```mermaid
stateDiagram-v2
    [*] --> Profile
    Profile --> Selected : Choose PDF
    Selected --> Reading : Upload
    Reading --> Selected : Failed
    Reading --> Reviewing : Candidates and excerpts
    Reviewing --> Reviewing : Correct, skip or assign
    Reviewing --> Saving : Confirm valid selection
    Saving --> Reviewing : Invalid or stale selection
    Saving --> Uncertain : Response lost
    Uncertain --> Saving : Retry identical batch
    Saving --> Profile : Saved or already applied
    Selected --> Profile : Cancel
    Reading --> Profile : Abort
    Reviewing --> Profile : Cancel or expire
    Uncertain --> Profile : Expiry or manual reload
```

From every state, account change or sign-out clears the file, inputs, excerpts and pending requests. Ignore stale responses using the owner and request identity. Hide the review and abort in-flight requests during same-owner verification. Keep the original version of a selected saved role until the user chooses that role again. Clear it on reload. Do not use browser persistence. Disable cancellation during an in-flight commit. A disconnect cannot undo a committed transaction. Reconcile against the saved profile after an uncertain outcome.

## HTTP contract

Both routes require the existing bearer token, use `Cache-Control: no-store` and return field errors without rejected values. Reuse the current FastAPI facts validators for anything that will be persisted. Use separate preview models that allow missing fields so users can repair incomplete suggestions.

| Request | Contract |
| --- | --- |
| `POST /profile/imports/preview` | Raw PDF. Return 200 with a review ticket, expiry, page warnings, unmatched excerpts and candidates. Each candidate includes a temporary ID, kind, partial details, page, excerpt, issues, optional proposed parent and optional matching saved fact ID and version. Return no file URL. |
| `POST /profile/imports/confirm` | JSON with ticket and selected candidates only. Each selection carries its candidate ID, corrected details, optional note and, for achievements, either an included role ID or saved role ID plus version. Require an explicit decision for each unresolved optional date. Reject unknown fields, repeated IDs, empty batches and foreign references. Return 201 with saved IDs and refresh the profile. A consumed ticket returns 200 with an already-applied outcome and triggers a reload. |
| Existing `/profile/facts` routes | Extend saved responses to distinguish manual facts from reviewed imports with a page number. Keep manual create and edit inputs unchanged. Regenerate TypeScript definitions and extend runtime response validation, including source and parent checks. |

Use 401 for missing or rejected authentication, 404 for unavailable reviews or foreign parents, 409 for a changed parent or new duplicate, 410 for expired reviews, 413 for byte limits, 415 for unsupported formats, 422 for unreadable content, page limits or invalid selections, and 503 for unavailable services or exhausted parser resources. Include safe codes and candidate and field identifiers when appropriate. Update the existing profile validation handler to preserve the applicable candidate identifier without echoing arbitrary input.

### Source and replay protection

Use a short-lived signed review ticket so the API can verify the source page without storing a server-side draft. Bind a random review UUID, expiry, candidate IDs, kinds, page numbers and unresolved field codes to the verified account. Keep text, names, dates, excerpts and credentials out of the ticket. Use a dedicated server-only HMAC-SHA256 key from `CONNECT2_REVIEW_KEY`. For a single-process local run, generate one at startup. Restarting that process invalidates unfinished reviews. Multiple workers need a shared key. Use a 30-minute review window with advance notice and an explicit re-upload path.

FastAPI validates membership and derives the source metadata from the ticket. The user can correct details freely. **Reviewed import** describes the origin and human review, without asserting that the PDF proves the final wording. Only the signed-in owner can confirm. A changed selection after a successful commit cannot create a second batch with the same ticket.

## Atomic writes and data changes

```mermaid
sequenceDiagram
    participant UI as Review
    participant API as FastAPI
    participant DB as PostgreSQL
    UI->>API: Confirm selected entries
    API->>API: Verify identity, ticket and typed fields
    alt Invalid or expired
        API-->>UI: Correct selection or restart
    else Valid selection
        API->>DB: Lock owner, recheck expiry and claim review ID
        alt Claim already committed
            DB-->>API: Already applied
            API-->>UI: Reload profile
        else New claim
            API->>DB: Recheck matches and lock selected saved roles
            API->>DB: Insert independent entries then achievements
            alt All checks and writes succeed
                API->>DB: Commit entries and receipt
                API-->>UI: Saved IDs
            else Conflict or failure
                API->>DB: Roll back entries and receipt
                API-->>UI: Keep review and show problem
            end
        end
    end
```

- Add an Alembic migration extending the manual-only check on `career.facts.source_kind`. Require a positive `source_page` for `resume` and null for `manual`. Existing facts remain manual. Preserve ID, owner, version, parent and source on ordinary edits. Guard downgrade if imported facts exist so origin cannot be silently erased.
- Add a private `career.import_receipts` table keyed by owner and review UUID, containing only expiry. Grant the runtime role the minimum operations for claim and expiry cleanup. Keep anonymous and direct browser roles out. Delete expired receipts during subsequent confirmations and test fixture cleanup. Receipts carry no document content and are unnecessary once their ticket expires.
- Reuse the function-scoped SQLAlchemy dependency for confirmation. Serialize confirmations for one owner within the transaction, claim the receipt with a unique insert and recheck saved matches. Lock existing parent rows by owner and ID and compare expected versions. Insert new roles before children. Retain the composite parent foreign key. A stale choice returns a correction path, never a partial write. Manual creation keeps its existing semantics.
- On response loss or a 30-second network timeout, freeze the submitted selection and retry with the same ticket. A receipt and the associated facts commit or roll back together. A replay after someone edits or deletes a saved fact must not restore old content. If the ticket expires, reload the profile before offering a fresh import.

## Verification strategy

Use a small synthetic PDF corpus with expected per-page facts and explicit unsupported examples. Exercise the actual parser, validation, transaction rollback, concurrent requests and HTTP error handling separately. Run React tests with controlled responses and Playwright against two local Supabase accounts. Inspect logs, browser storage, database rows and fixture cleanup. Keep the routine parser suite independent of Docker. See the [ordered red, green and refactor checks](tasks.md).
