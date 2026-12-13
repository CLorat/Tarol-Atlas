# Progress

How the work on Tarol Atlas stands. Updated with every step; if a session is interrupted, continue from here.

## Cycle 2: organisation-driven (since 2026-12-13)

| Step | State |
|---|---|
| Reset: the first cycle frozen on `legacy/v1`, `main` started empty with the agent rules, the build setup and CI | done |
| ADR-007: organisation-driven landscape (context, scopes and policies first; then business processes, assets, owners, requirements), the design for this cycle with its first build steps and questions Q-1 … Q-25 ([docs/adr/007-organisation-driven-landscape.md](docs/adr/007-organisation-driven-landscape.md)) | in review: waiting for the owner's answers |

## Kept from the first cycle

* `.claude/skills/tarol-model`: the model skill. It was generated from Tarol-Language by the first cycle's
  `catalogue/` (`npm run model:generate`); the step that adds the new model brings the generator back.
* The build setup (`Directory.Build.props`, `.editorconfig`, `global.json`, `nuget.config`, `eng/tarol-feed.sh`).
* `deploy/` and `.github/workflows/deploy.yml`: the test site's stack. Deploys run from `legacy/v1` until this cycle has
  something to show; see `docs/legacy.md`.
