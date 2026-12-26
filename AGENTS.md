# AGENTS.md

Instructions for coding agents working in **Tarol-Atlas**. `CLAUDE.md` points here.

## What this repository is

Tarol Atlas describes an organisation as code, checks it and shows it: business areas and their processes, the assets those
processes need (roles, applications, vehicles, devices, facilities, information), who owns each, and the requirements that
apply (ISO 27001, driver qualification, vehicle inspection, …). IT is one supplier of assets among others.

This `main` is the **second product cycle**, started on 2026-12-13 from an empty tree. The first cycle (an IT landscape
catalogue) is archived in the repository **Tarol-Atlas-Legacy** ("`legacy/v1`" below, its former branch); the test site shows both (`deploy/README.md`). Read `PROGRESS.md` (where the
work stands) and `docs/adr/` first; ADR-007 (organisation-driven landscape) is the starting point.

## How the work goes

* Step by step: each step is one small PR into `main` that is usable on its own, merged when CI is green.
* `legacy/v1` is a reference, not a source to copy wholesale. Taking something over (a model part, a check, a page) is a
  deliberate choice, written in the step's PR and in `docs/legacy.md`.
* Breaking changes are fine while we prototype; events are upcast, never rewritten.

## Rules

* `.tarol` files: use the `tarol-model` skill (`.claude/skills/tarol-model`); don't read Tarol-Language's grammar. What it
  can't say is in its `reference/cannot-say.md`.
* Follow Tarol-Net's conventions for .NET (`docs/architecture/conventions.md` there) and Tarol-Svelte's for the UI. What they
  lack goes into `docs/upstream-suggestions.md` (it starts at the next free numbers after `legacy/v1`'s list); never work
  around a framework gap.
* Warnings are errors. Never `NoWarn`; configure a rule in `.editorconfig` with a reason or suppress at the narrowest scope
  with a `Justification`.
* Every check (a guard, a list, a due rule) has a test that fails once on purpose. The catalogue shows to-do lists, columns
  and badges, never "findings".
* A mistake somebody saw in the app becomes a test of the model first: do it again in `npm run lens -- live .`, correct the
  recorded test to what should have happened, save it (`model/scenarios/`), and run `npm run model:generate`. The skill comes
  with the package: `node_modules/@clorat/tarol-lens/skills/tarol-lens/SKILL.md`.
* Verify, don't assume: run the tests, run the app, look at screenshots. Label claims **[verified]** / **[verified by
  reading]** / **[unverified]**.
* Never commit a screenshot (D-142): CI keeps them as its artifact `screenshots`; `SCREENSHOTS=1 pnpm e2e screenshots` in
  `ui/` writes them to `ui/test-results/screenshots`.
* No secrets in git. Do not add licence headers or change licensing (open decision).
* Commits small, imperative subject, the body explains why.
