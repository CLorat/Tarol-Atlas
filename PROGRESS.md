# Progress

How the work on Tarol Atlas stands. Updated at the end of every phase; if a session is interrupted, continue from here.

| Phase | Deliverable | Status |
|---|---|---|
| 0 | `docs/analysis.md`, ADR-001 (syntax), ADR-002 (architecture) | done |
| 1 | Skeleton on Tarol-Net + Tarol-Svelte, CI, README quick start | next |
| 2 | Language: parser, resolver, diagnostics, YAML converter, reference | – |
| 3 | Analysis engine: checks and views ported | – |
| 4 | Server and CLI | – |
| 5 | Viewer | – |
| 6 | Product polish | – |
| 7 | Documentation | – |

## Next

Phase 1: solution skeleton, `ui/` app, CI workflow.

## Open decisions (for the owner)

* **Licence.** The repository has no licence yet. Tarol-Net and Tarol-Svelte are AGPL-3.0-only with a commercial licence,
  Tarol-Language is `UNLICENSED`. Atlas follows Tarol-Language (`UNLICENSED`, no licence file) until the owner decides.
* **`main`.** The repository was empty; `main` does not exist. Create it from `feature/initial-product` (or merge a PR).
