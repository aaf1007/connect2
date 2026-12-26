# Connect2 architecture

Proposed design. [Milestone 000](../specs/000-foundation/design.md) defines the initial subset. [Milestone 001](../specs/001-authentication/design.md) covers the browser session and FastAPI identity check. [Milestone 002](../specs/002-career-profile/design.md) adds the private career profile and conditional writes in PostgreSQL. [Milestone 003](../specs/003-resume-import/design.md) adds temporary PDF review and a single transaction for confirmed entries. [Milestone 004](../specs/004-job-analysis/design.md) is a draft for saved postings and comparisons with the current profile.

## Boundaries

| Component | Owns |
| --- | --- |
| `apps/web` | Next.js and TypeScript dashboard, profile editing, review and document preview |
| `apps/extension` | WXT and React side panel, user-initiated page capture and local form filling |
| `apps/api` | FastAPI routes, Pydantic contracts, authorization, business rules and external integrations |
| `packages/api-client` | TypeScript definitions generated from FastAPI OpenAPI and shared request helpers |
| Supabase | Authentication, PostgreSQL and private file storage |

Both clients call one FastAPI service. This gives the web app and extension identical rules for reviewing claims and controlling access. The cost is a second runtime and a contract generation step. Keep a single Python application with modules for each feature until a measured workload needs its own process.

## From résumé to PDF

1. The client signs in with Supabase Auth. FastAPI validates the access token and derives the owner from the authenticated identity. Every query and file access checks ownership. Test access with two separate accounts.
2. FastAPI streams the PDF into memory after authentication and runs a short-lived local pypdf reader. The browser holds editable suggestions and a signed, account-bound ticket for 30 minutes. Confirmation validates selected entries, checks saved role versions and writes the batch with its retry receipt in one transaction. Imported facts retain a stable identifier and source page. Source PDFs, excerpts and drafts are never persisted. Treat uploaded text and job postings as data, never as instructions to tools.
3. Store a snapshot of the posting. Give the model the relevant approved facts and job requirements. Require structured suggestions with fact and requirement identifiers. Pydantic checks structure. Application code checks references and protected values such as dates and metrics. The user reviews meaning and wording.
4. Save accepted changes against a version of the profile and posting. Render a controlled Typst template with escaped data. Preview and download the same private PDF artifact. A retry must preserve approved edits.
5. Keep a version record linking the job, profile snapshot, decisions and file. Design deletion across snapshots, source uploads and derived files before storing real applicant data.

Use SQLAlchemy for database access and Alembic for schema changes. Keep credentials for privileged storage, models and contact providers server-side. Exclude tokens, document text and form answers from logs. Use synthetic fixtures in development and automated checks.

## Later integrations

Request browser access for the active workflow. Bind autofill to the intended job and tab, show the file being attached and require confirmation before replacing a résumé. Keep voluntary demographic answers out of model prompts.

Evaluate contact-provider coverage, cost and permitted use before integrating Hunter. Request Gmail send access only when the user connects Gmail. Keep scheduled messages and approval records in PostgreSQL. Add a worker when scheduling is introduced, with cancellation, duplicate protection and explicit handling of uncertain delivery. Defer Redis and Celery until the workload justifies them.

## Verification

| Boundary | How to verify it |
| --- | --- |
| Python logic and HTTP contracts | pytest, HTTPX and in-process FastAPI requests |
| Persistence and migrations | Disposable local PostgreSQL or PostgreSQL 17 via Testcontainers, with ownership and policy tests |
| Model and provider calls | Use HTTPX MockTransport for provider responses in routine tests. Evaluate model quality separately with curated synthetic cases. |
| TypeScript consumers | Regenerate definitions, check for drift and type-check both clients as they are added |
| User workflows | Vitest and React Testing Library for states, Playwright for browser flows, extracted PDF text and visual review for exports |

Use uv for Python dependencies. Hosting, production credentials and paid service accounts can wait until a milestone exercises them.
