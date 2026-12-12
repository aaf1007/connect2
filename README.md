# Connect2

The local foundation connects a Next.js dashboard to FastAPI. No account, API key or environment file is required.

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

## Verification

Stop both local servers first. Run `pnpm verify` from the repository root. Playwright starts and stops its own processes on ports 3000 and 8000.

| Command | Check |
| --- | --- |
| `pnpm test:api` | HTTP responses, schema and browser origins |
| `pnpm test:web` | Pending, connected, failure, timeout and retry states |
| `pnpm lint` | Ruff and Biome |
| `pnpm typecheck` | mypy and TypeScript |
| `pnpm contract:check` | Compare fresh OpenAPI types in memory with the shared definitions |
| `pnpm test:e2e` | Chromium connection and recovery against both servers |

For a production compilation check, run `pnpm --filter @connect2/web build`.

## Changing the API

FastAPI derives the OpenAPI schema from the route's Pydantic response model. After changing a contract, run `pnpm contract:generate`, review the changes to [the shared definitions](packages/api-client/schema.ts), update consumers and run `pnpm verify`. Generation imports the FastAPI app locally and needs no running server. TypeScript cannot validate network responses at runtime, so [the client](packages/api-client/index.ts) checks the actual JSON too.

See the [product requirements](docs/PRD.md), [architecture](docs/architecture.md) and [foundation spec](specs/000-foundation/spec.md).
