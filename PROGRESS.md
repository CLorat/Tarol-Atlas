# Progress

How the work on Tarol Atlas stands. Updated with every step; if a session is interrupted, continue from here.

## Cycle 2: organisation-driven (since 2026-12-13)

Built like an ISMS starts (ISO/IEC 27001 clauses 4 and 5), with the business domain first (D-6), one small PR per step,
deployed nowhere yet (D-8).

| Step | What | State |
|---|---|---|
| Reset | the first cycle frozen on `legacy/v1`, `main` started with the agent rules, the build setup and CI | done |
| ADR-007 | organisation-driven landscape: context, scopes and policies first, then processes, assets, owners and requirements; first build steps and questions Q-1 … Q-25 ([docs/adr/007-organisation-driven-landscape.md](docs/adr/007-organisation-driven-landscape.md)) | in review: waiting for the owner's answers |
| 1 | **Skeleton**: the model at the root, the generated backend, the host with sign-in and seed, the web app (ScreenApp, overview, search), CI; Organisation, sites, teams, people | done (#84) |
| 2 | **Business domain (4.1)**: business areas (core / supporting / management, owner team, description), core first with their value-creating processes (D-6, D-9); internal and external issues (D-10); the process landscape | in review |
| 3 | Interested parties (4.2) and their requirements | planned |
| 4 | Scopes (4.3), chosen from business areas and sites; the printable scope statement | planned |
| 5 | Policies and roles (5.2, 5.3); policies past review in a Due list; the plan for processes and assets, requirements, risk | planned |

### Step 1, what it gives [verified]

* `npm run model:check` clean; `npm run model:verify` reports no difference.
* `dotnet test --solution net/Atlas.slnx`: 13 tests (8 from the model, 5 sign-in). The guard "a team that owns open sites
  stays" fails once on purpose when the generated check is inverted (`ATeamWithOpenSitesStays`), and passes again restored.
* `pnpm verify` in `ui/`: format, lint, typecheck, 3 unit tests, build; the main chunk is 30 kB, the framework chunk 166 kB
  (minified). The 500 kB budget fails a build when lowered on purpose (`CHUNK_BUDGET=100000 pnpm build`).
* `pnpm e2e`: 9 tests on the seeded host (overview, lists, a team page, the disband refusal, a new site with its owner, the
  search, axe on four pages).
* Screenshots: [docs/screenshots](docs/screenshots) (`SCREENSHOTS=1 pnpm e2e screenshots`).

### Step 2, what it gives [verified]

* The model: `BusinessArea`, `BusinessProcess`, `Issue` (`model/business.tarol`, `model/issue.tarol`); screens Business areas
  (tabs core / supporting / management), Processes (tab value-creating), Issues (tabs open / external / internal); team and
  site pages show their areas, processes and issues. The seed adds 8 areas, 14 processes and 6 issues.
* `dotnet test --solution net/Atlas.slnx`: 20 tests. "An area with active processes stays" fails once on purpose when the
  generated check is inverted (`AnAreaWithActiveProcessesStays`), and passes again restored.
* `pnpm verify`: 6 unit tests. The two new to-do rules (issues due for review, core areas without processes) each fail once
  on purpose when their condition is changed, and pass again restored. Main chunk 61 kB, framework 166 kB (minified).
* `pnpm e2e`: 15 tests; new: the overview's business figures and to-dos, the process landscape, the value-creating tab, the
  retire refusal, a new issue without a review date as a to-do, axe on the landscape.
* Screenshots: overview, landscape, business areas, processes, issues added.
* The audit history (`/api/history`) covers the three new aggregates.

## Kept from the first cycle

What this cycle takes over from `legacy/v1`, and why: [docs/legacy.md](docs/legacy.md). Decisions: [docs/decisions.md](docs/decisions.md).
Framework gaps: [docs/upstream-suggestions.md](docs/upstream-suggestions.md).

* `deploy/` and `.github/workflows/deploy.yml`: the test site's stack. Deploys run from `legacy/v1` until this cycle has
  something to show.
