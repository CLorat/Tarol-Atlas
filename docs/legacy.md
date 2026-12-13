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
