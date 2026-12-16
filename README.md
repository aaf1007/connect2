# Connect2

The Next.js dashboard checks FastAPI connectivity without an account or environment file. Run Supabase locally to sign in and manage a private career profile.

## Setup

From the repository root, use Node 26.15.0, pnpm 12.29.0 and uv 0.11.7. uv manages Python 3.13.13 for the API. The first install needs network access.

```sh
pnpm install --frozen-lockfile
uv sync --directory apps/api --locked
pnpm exec playwright install chromium --only-shell
```

## Run locally

Start `pnpm dev:api` in one terminal and `pnpm dev:web` in another. Open [the dashboard](http://localhost:3000) and [FastAPI's interactive documentation](http://localhost:8000/docs).

The dashboard checks [the health endpoint](http://localhost:8000/health) on page load. To try recovery, stop FastAPI, reload the dashboard, restart FastAPI and select **Retry**. The check times out after four seconds. It measures API reachability only.

Set `NEXT_PUBLIC_API_URL` before starting Next.js to point the dashboard at a different API origin. The local API accepts browser requests from localhost and 127.0.0.1 on port 3000.

### Keep local memory use low

Leave Docker off for the dashboard, `pnpm verify` and, with PostgreSQL installed, `pnpm test:db`. The database suite starts a temporary server on a private Unix socket. You do not need a running database service. Run the checks sequentially. Web tests use one worker to limit peak memory.

## Try local authentication

Start Docker and install the Supabase CLI (tested with 2.109.1). Stop the web and API servers first. The first run downloads Docker images. The [local configuration](supabase/config.toml) uses ports 55321 for Supabase and 55322 for Postgres.

```sh
pnpm test:auth  # Run the browser checks and exit
pnpm dev:auth   # Or start an interactive session
```

`pnpm test:auth` starts both app servers and creates two temporary accounts per Chromium scenario. It tests sign-in, account switching, the [profile demonstration](specs/002-career-profile/spec.md#review-demonstration) and the [résumé review](specs/003-resume-import/spec.md#review-demonstration), then removes each pair’s receipts, facts and accounts and stops both servers. This is the reproducible demo. A fresh project has no permanent users and public registration is disabled.

`pnpm dev:auth` starts both servers for interactive development. Open [the dashboard](http://localhost:3000). The launcher reads the local URL and publishable key from the CLI and pins the API to localhost. The test runner alone uses the local service role key to manage fixtures. Keep CLI output private and never put administrative keys in browser settings. Press Ctrl+C when finished.

Both commands start the local Supabase services if needed and stop them on exit, including after failed checks. Once startup succeeds, the launcher disables automatic Docker restarts for those containers so they stay off if Docker closes before cleanup. A stack already running when the command starts stays up and keeps its restart settings. To keep services warm across runs, use `pnpm auth:start` first and `pnpm auth:stop` when done. Docker Desktop stays under your control.

The browser sends the password to Supabase and the resulting bearer token to `GET /me`. FastAPI runs [`current_user`](apps/api/auth.py) through `Depends` before the handler. The handler receives only the verified account ID and email. Missing or rejected credentials return 401. If verification is unavailable, the API returns 503 and the dashboard offers a retry. The public health check works independently.

## Career profile

After signing in, add a role and use **Add achievement** under that role. Skills and education can be saved separately. Every entry shows its origin and any source note you provide. Unsaved drafts live in the current tab and disappear on reload or sign-out. Use synthetic information for local testing.

Both `pnpm dev:auth` and `pnpm test:auth` run [the local database setup](apps/api/local_db.py) before starting FastAPI. It checks the CLI’s loopback database address, applies Alembic migrations and rotates the password of the restricted `connect2_runtime` login. Use one local launcher at a time. The web app talks only to FastAPI for profile data. Stopping Supabase preserves the local database volume.

FastAPI calls `Depends(current_user)` to establish ownership and `Depends(database, scope="function")` to open a SQLAlchemy session. Each profile request commits or rolls back before FastAPI sends the response. To prevent stale changes, the editor sends the saved version in `If-Match` when updating or deleting an entry. See the [design and diagrams](specs/002-career-profile/design.md).

## Import a résumé

In a signed-in session, choose **Import résumé** and select one English, single-column PDF with selectable text. Use synthetic documents locally. From the repository root you can make the [two-page test résumé](apps/api/tests/resumes.py) in a temporary directory.

```sh
sample="$(mktemp -d)/resume.pdf"
uv run --directory apps/api --locked python -c 'import sys; from tests.resumes import pdf, EXPERIENCE, EDUCATION; sys.stdout.buffer.write(pdf(EXPERIENCE, EDUCATION))' > "$sample"
echo "$sample"
```

**Review PDF** sends the bytes to FastAPI. Files must fit within 5 MiB and 10 pages. The local reader rejects more than 100,000 extracted characters or 1,000 suggestions. It uses one short-lived process per active parse, with one slot per API worker. No additional Docker container, storage bucket or model key is needed.

Check the source page, correct dates or mark them unknown, and choose a role for each achievement. Exact repeats start unchecked. **Add N entries** saves the selection together. A lost response can be retried safely. Cancel, reload or sign out to discard a draft. Reviews expire after 30 minutes. The PDF and filename are never saved by the application. Accepted entries retain a page number and any source note you add.

A single local API process creates a temporary signing key at startup. Restarting it invalidates open reviews. For multiple API workers set the same high-entropy, server-only `CONNECT2_REVIEW_KEY` in each environment. The parser process is resource limited and lacks a security sandbox. Verify deployment isolation before accepting untrusted uploads. See the [import design](specs/003-resume-import/design.md).

## Verification

[GitHub Actions](.github/workflows/ci.yml) runs on pull requests and pushes to `main`. It runs `pnpm verify`, `pnpm test:db --docker`, `pnpm --filter @connect2/web build` and `pnpm test:auth` in order. PostgreSQL 17 and Supabase run on the runner with synthetic accounts. No repository secrets are required.

Stop both local servers first. Run `pnpm verify` from the repository root. Playwright starts and stops its own processes on ports 3000 and 8000.

| Command | Check |
| --- | --- |
| `pnpm test:api` | HTTP responses, identity verification, PDF extraction, review tickets, schema and browser origins |
| `pnpm test:web` | Connection states, sign-in, refresh, sign-out, editor behavior, import review, retry and conflicts |
| `pnpm lint` | Ruff and Biome |
| `pnpm typecheck` | mypy and TypeScript |
| `pnpm contract:check` | Compare fresh OpenAPI types in memory with the shared definitions |
| `pnpm test:e2e` | Chromium connection and recovery against both servers |

Run `pnpm test:db` for migrations, permissions, validation, ownership and concurrent writes. On macOS and Linux, the test runner looks for PostgreSQL tools on PATH and in Homebrew and Linux PostgreSQL 17/18 locations. It creates an isolated cluster, stops it and removes the temporary directory on teardown. Without local tools it falls back to Testcontainers. Use `pnpm test:db --docker` to explicitly check the same PostgreSQL 17 major version as Supabase. The first Docker run downloads PostgreSQL and the cleanup image.

For a production compilation check, run `pnpm --filter @connect2/web build`. Run `pnpm test:auth` separately with Docker running. The baseline `pnpm verify` needs no Supabase setup.

## Changing the API

FastAPI derives the OpenAPI schema from the route's Pydantic response model. After changing a contract, run `pnpm contract:generate`, review the changes to [the shared definitions](packages/api-client/schema.ts), update consumers and run `pnpm verify`. Generation imports the FastAPI app locally and needs no running server. TypeScript cannot validate network responses at runtime, so [the client](packages/api-client/index.ts) checks the actual JSON too.

See the [product requirements](docs/PRD.md), [architecture](docs/architecture.md), [foundation spec](specs/000-foundation/spec.md) and [authentication design](specs/001-authentication/design.md).
