# Connect2 working agreements

## Authorship

The user is the sole author of every file, commit and pull request. Never add AI authorship, contributor credit, co-author trailers or generation notices to any artifact.

## Before changing behavior

1. For product scope, priorities or milestone order, read [the PRD](docs/PRD.md). For service boundaries, data handling or tool choices, read [the architecture](docs/architecture.md).
2. Open the relevant directory under `specs/`. For a new milestone, create `NNN-short-name/spec.md` with user stories, scope, exclusions, failure cases and numbered, observable acceptance criteria. Write `design.md` for contracts, data changes, tradeoffs and test strategy. Map each criterion to an ordered task and a check in `tasks.md`.
3. Include Mermaid diagrams in every milestone `design.md`. Choose the views that explain the design, such as a component diagram for boundaries, a sequence diagram for requests, a state diagram for transitions or an entity relationship diagram for data. Place each beside the relevant decision, cover important failure paths and check that the diagrams render. Update them when the design changes.
4. Present the spec for user review. Record approval only when given. Wait for approval before implementing the milestone. If the approved behavior changes, update the affected criteria and confirm the change before implementing it. Preserve prior approvals for unchanged scope.

## Keep sessions and pull requests small

- From milestone 004 onward, use a GitHub tracking issue for the milestone. Start with a spec and design PR. Split implementation into issues that each cover one independently testable behavior and fit one focused PR.
- Give each issue enough context to start from a fresh session. Include the user outcome, relevant files and approved criteria, dependencies, exclusions, failure cases and verification steps. Reconcile proposed issues with the approved spec before coding.
- Work on one issue per session unless the user asks otherwise. If the change grows, split it before continuing. Link the PR to its issue and leave a handoff with checks, open decisions and the next unblocked issue. Keep the tracker open through the final demonstration.

## Implement one behavior at a time

- **Red** — Add the smallest test that demonstrates the missing behavior. For a bug, reproduce it first. Run the test and check that it fails for the expected reason. Fix unrelated setup failures before proceeding.
- **Green** — Make the smallest change that satisfies the test. Run it again and run the related suite.
- **Refactor** — Improve names, boundaries or duplication with the tests passing. Run the suite again. Record the failing observation and passing check against the task.
- For setup or documentation without executable behavior, use an explicit verification step. Never report a test result that was not observed.
- Keep product rules in FastAPI. Regenerate shared types when its contract changes. Explain new FastAPI concepts in the context of the behavior being built.

## Finish a milestone

In `tasks.md`, map each acceptance criterion to its verification result. Record commands, failures, skipped checks and remaining risks. Run relevant regression tests, lint, type checks and an end-to-end check of the delivered flow. Update affected docs and record significant design decisions with their rationale.

Mark the milestone ready for review only after all criteria pass. Review the result with the user before marking it complete and starting the next milestone.
