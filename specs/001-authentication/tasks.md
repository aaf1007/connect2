# Milestone 001 — Task checklist

**Draft · no implementation started**

Follow the [working agreements](../../AGENTS.md), [spec](spec.md) and [design](design.md). For each task, record the failing test and its observed failure before implementing the smallest change. Re-run the related suite after refactoring.

- [ ] Record user approval of the spec.
- [ ] **A1** — Document local Supabase setup and isolate synthetic user fixtures. Verify the existing dashboard and health flow without Auth configuration.
- [ ] **A4** — Test missing and rejected credentials. Add FastAPI's authentication dependency, the verified account response, preflight handling and contract generation. Verify no account data is cached.
- [ ] **A1, A2, A3** — Test signed-out, submitting, verified and invalid-credential states. Add sign-in and reload behavior. Check that repeated clicks cannot start duplicate sign-ins.
- [ ] **A5** — Test sign-out, failure recovery, reload and browser history with a second independent session.
- [ ] **A6** — Test account switching, mismatched identity inputs and late responses. Exercise two local Supabase accounts through the real API.
- [ ] **A7** — Test an unavailable provider, successful retry, expiry, a single refresh and terminal rejection.
- [ ] Run the baseline suite and build, then the local integration suite. Document commands, results, risks and skipped checks below.
- [ ] Review the demonstration with the user before marking the milestone complete.

## Validation record

| Criterion | Required evidence | Result |
| --- | --- | --- |
| A1 | No-config startup and public health recovery | Pending |
| A2 | Sign-in and reload in a real browser with local Supabase | Pending |
| A3 | Identical errors for invalid credentials and a successful subsequent attempt | Pending |
| A4 | HTTP status, challenge, schema, preflight and response header tests | Pending |
| A5 | Browser sign-out, history and second-session isolation | Pending |
| A6 | Two-account check plus a controlled delayed response | Pending |
| A7 | Provider outage, recovery and bounded refresh tests | Pending |
