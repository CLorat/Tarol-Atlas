# The first cycle (`legacy/v1`)

On 2026-12-13 the owner started a new product cycle. `main` at 8d7308a, the IT landscape catalogue with network, identity,
continuity, data, devices, subsystems, teams, owners' to-dos, roadmap, reviews, activity, reports and spreadsheet import, was
moved to the branch `legacy/v1`, and `main` was started again with fresh history.

* The test site deploys from `legacy/v1`: its CI publishes the images and calls `deploy.yml` on a push to that branch.
* `legacy/v1` takes fixes only. New work goes to `main`.
* What this cycle takes over from `legacy/v1`, and why, is listed here as it happens.

## Taken over

| What | Step | Why |
|---|---|---|
| Agent rules, the tarol-model skill, the build setup, the deploy stack | reset | the conventions and tooling still hold |
| `catalogue/` layout, `tarol.json` and the model generator (`npm run model:generate`, which writes the tarol-model skill again) | 1 | the model is the truth and the code is generated; now at the repository's root (D-1) |
| `catalogue/net/Landscape.Host`: the in-memory host, `CatalogueSignIn` and `DevelopmentSignIn` (Development by header, Staging as a fixed test user, nobody elsewhere), the OpenAPI writer | 1 | renamed to `Atlas.Host`, `AtlasSignIn`, configuration `Atlas:Dev`, `Atlas:TestUser`, `Atlas:Seed`; `SignInTests` taken with them |
| `LandscapeSeed`: a JSON file loaded through the generated commands by name | 1 | `AtlasSeed` over `seed/organisation.json`, a fictional logistics company instead of the retailer |
| `team.tarol` (Team, Person; legacy/v1 D-42) | 1 | a team gets a lead, a person a job title; the login stays, the identity provider goes until identity comes back |
| `site.tarol` (Site; legacy/v1 D-24) | 1 | owner required (D-4), kinds of a logistics company, no provider or site connections |
| the UI shell: `Root.svelte`, ScreenApp with search and Reload, `NavIcon`, `atlas-theme.css`, the ESLint, Prettier, TypeScript and Vite settings, the 500 kB chunk budget, Playwright on the seeded host, the axe checks, the screenshot spec | 1 | without the computed lists, the map and the snapshot; the overview replaces My landscape (D-7) |
| the CI jobs `catalogue` and `catalogue end-to-end` | 1 | as `model and backend` and `web app`; no images, no publish, no deploy (D-8) |

The deploy stack (`deploy/`) still names the catalogue's settings (`Catalogue__TestUser__…`); the step that moves the test
site to this cycle renames them to `Atlas__TestUser__…`.
