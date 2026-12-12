# Milestone 000 — Design

See the [acceptance criteria](spec.md) and [system boundaries](../../docs/architecture.md).

## Local setup

Use a pnpm workspace for `apps/web` and `packages/api-client`, and an independent uv project for `apps/api`. Pin working tool versions and commit dependency lockfiles during implementation. Document commands in the root README. Run Next.js on localhost port 3000 and FastAPI on localhost port 8000 by default.

## HTTP contract

Declare the response as a Pydantic model with one literal status value of `ok`. Attach it to the FastAPI route so the runtime response and generated OpenAPI share one definition. The endpoint has no dependencies on storage, identity or third parties.

Export the schema directly from the FastAPI application in a local command. Generate TypeScript definitions with openapi-typescript. The contract check regenerates in memory and compares the result with the committed definitions without changing the working tree. Report the regeneration command on mismatch.

## Dashboard behavior

The browser calls FastAPI directly using a configurable public API base URL. Allow the local web origins on localhost and 127.0.0.1 at port 3000 through FastAPI CORS. This exercises the same network boundary a browser client will encounter later.

The connection indicator starts pending. Validate the HTTP status and JSON at runtime because generated types only check code during development. Abort stalled requests after four seconds to leave time to display the failure. Provide a single Retry action, disable it while pending and ignore obsolete responses. Announce state changes through an accessible status region.

## Verification strategy

Use pytest and HTTPX for the API and OpenAPI assertions. Use Vitest and React Testing Library with controlled responses and fake timers for the pending, success, failure and recovery states. Use Playwright against both local processes to verify the real browser connection. Simulate an outage by aborting the browser's health request, then remove the interception before Retry so the recovery hits FastAPI.

There are no migrations or secrets in this milestone.

## Implementation decisions

- Keep the canonical generated definitions in [the shared client](../../packages/api-client/schema.ts). Comparing in memory avoids temporary file cleanup and leaves stale definitions untouched until the developer requests regeneration.
- Use Pydantic's extra-field rejection and check the returned JSON shape in the browser. This keeps an unexpected response such as a success label accompanied by an error from appearing healthy.
- Use HTTPX's ASGI transport to exercise the FastAPI app directly in pytest. Playwright covers the separate behavior of an actual browser enforcing CORS between two ports.
