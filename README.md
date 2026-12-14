# Connect2

The Next.js dashboard checks FastAPI connectivity without an account or environment file. To test email and password sign-in, run Supabase locally.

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

## Try local authentication

Start Docker and install the Supabase CLI (tested with 2.109.1). Stop the web and API servers first. The first run downloads Docker images. The [local configuration](supabase/config.toml) uses ports 55321 for Supabase and 55322 for Postgres.

```sh
pnpm auth:start
pnpm test:auth
pnpm dev:auth
```

`pnpm test:auth` starts both app servers, creates two temporary accounts, exercises sign-in and account switching in Chromium, then deletes the accounts and stops both servers. This is the reproducible demo. A fresh project has no permanent users and public registration is disabled.

`pnpm dev:auth` starts both servers for interactive development. Open [the dashboard](http://localhost:3000). The launcher reads the local URL and publishable key from the CLI and pins the API to localhost. The test runner alone uses the local service role key to manage fixtures. Keep CLI output private and never put administrative keys in browser settings. Press Ctrl+C and run `pnpm auth:stop` when finished.

The browser sends the password to Supabase and the resulting bearer token to `GET /me`. FastAPI runs [`current_user`](apps/api/auth.py) through `Depends` before the handler. The handler receives only the verified account ID and email. Missing or rejected credentials return 401. If verification is unavailable, the API returns 503 and the dashboard offers a retry. The public health check works independently.

## Verification

Stop both local servers first. Run `pnpm verify` from the repository root. Playwright starts and stops its own processes on ports 3000 and 8000.

| Command | Check |
| --- | --- |
| `pnpm test:api` | HTTP responses, identity verification, schema and browser origins |
| `pnpm test:web` | Connection states, sign-in, refresh, sign-out and recovery |
| `pnpm lint` | Ruff and Biome |
| `pnpm typecheck` | mypy and TypeScript |
| `pnpm contract:check` | Compare fresh OpenAPI types in memory with the shared definitions |
| `pnpm test:e2e` | Chromium connection and recovery against both servers |

For a production compilation check, run `pnpm --filter @connect2/web build`. Run `pnpm test:auth` separately with local Supabase running. The baseline `pnpm verify` needs no Supabase setup.

## Changing the API

FastAPI derives the OpenAPI schema from the route's Pydantic response model. After changing a contract, run `pnpm contract:generate`, review the changes to [the shared definitions](packages/api-client/schema.ts), update consumers and run `pnpm verify`. Generation imports the FastAPI app locally and needs no running server. TypeScript cannot validate network responses at runtime, so [the client](packages/api-client/index.ts) checks the actual JSON too.

See the [product requirements](docs/PRD.md), [architecture](docs/architecture.md), [foundation spec](specs/000-foundation/spec.md) and [authentication design](specs/001-authentication/design.md).
