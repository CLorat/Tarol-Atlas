# AGENTS.md

Instructions for coding agents working in **Tarol-Atlas**. `CLAUDE.md` points here.

Tarol Atlas describes an on-premise IT and application landscape as code, checks it and shows it as diagrams. Read
`PROGRESS.md` (where the work stands), `docs/analysis.md`, `docs/adr/` and `docs/language/` first.

## Rules

* Follow Tarol-Net's conventions for .NET (`docs/architecture/conventions.md` there) and Tarol-Svelte's for the UI.
  What they lack goes into `docs/upstream-suggestions.md`.
* Warnings are errors. Never `NoWarn`; configure a rule in `.editorconfig` with a reason or suppress at the narrowest scope
  with a `Justification`.
* The prototype (`CLorat/Infra-Viewer`) is the functional reference: keep its finding codes and semantics. Every deliberate
  difference goes into `docs/port-notes.md`.
* Language changes: update `docs/language/`, the skill `skills/tarol-atlas-language/SKILL.md`, the example and the tests together.
  Every diagnostic has a test that triggers it.
* Verify, don't assume: run the tests, run the app, look at screenshots. Label claims **[verified]** / **[verified by reading]**
  / **[unverified]**.
* No secrets in git. Do not add licence headers or change licensing (open decision, see `PROGRESS.md`).
* Commits small, imperative subject, the body explains why.
