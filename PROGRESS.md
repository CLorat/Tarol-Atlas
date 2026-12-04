# Progress

How the work on Tarol Atlas stands. Updated at the end of every phase; if a session is interrupted, continue from here.

| Phase | Deliverable | Status |
|---|---|---|
| 0 | `docs/analysis.md`, ADR-001 (syntax), ADR-002 (architecture) | done |
| 1 | Skeleton on Tarol-Net + Tarol-Svelte, CI, README quick start | done (CI green) |
| 2 | Language: parser, resolver, diagnostics, YAML converter, reference | done; the resolver (references, ids) is ported with phase 3 |
| 3 | Analysis engine: checks and views ported | next |
| 4 | Server and CLI | – |
| 5 | Viewer | – |
| 6 | Product polish | – |
| 7 | Documentation | – |

## Next

Phase 3: port `resolve.ts`, `check.ts`, `cia.ts`, `risk.ts`, `access.ts`, `views.ts` into `Tarol.Atlas.Analysis`; compare the
findings on `examples/webshop-fra1` with the prototype's (`check --now 2026-12-04`: 31 findings, 0 errors, 16 warnings,
8 info, 7 accepted).

## Phase 2: language [verified]

* `Tarol.Atlas.Language`: lexer, parser (error recovery per line), binder (schema-driven), YAML reader, printer
  (`atlas format`, `atlas convert`), loader (file order as in the prototype, image icons inlined).
* `examples/webshop-fra1/`: the prototype's example converted to `.atlas` (comments kept); the original YAML is the fixture
  `tests/fixtures/prototype-yaml/`. Both give the same model for every file (`RoundTripTests`).
* Tests: every construct (`DslTests`), every diagnostic (`DiagnosticTests`), YAML shapes (`YamlTests`), formatter
  idempotence, the examples in the docs and the skill (`DocsTests`), CLI `format`/`convert` exit codes.
* Docs: `docs/language/reference.md`, `diagnostics.md`, `yaml.md`; skill `skills/tarol-atlas-language/SKILL.md`; editor
  support `editors/` (TextMate grammar; highlighting **[unverified]**, see `editors/README.md`).
* Known gaps: comments at the end of a YAML line, and comments inside a comma-continued list, are not kept.

### Skill evaluation checklist (tarol-atlas-language)

| Task | Expected | Mistakes to avoid |
|---|---|---|
| Add a VM in the app zone running on esx-01 with an https interface | `element … { kind vm; zone app; runs-on esx-01; interface https { port 443; app https } }` | `parent esx-01`; unquoted name with spaces |
| Allow the new VM to reach the database | `-> orders-db:postgres { encrypted }` plus a `rule` | `a->b` without spaces; forgetting the firewall rule |
| Accept a finding as a risk | `risk <id> "<title>" { covers { code …; refs … }; status accepted; accepted-by; until }` | missing `until`; `covers` with a wrong code |
| Fix `unknown-property` | use the suggested name | renaming in YAML style (`ciaReason`) |

## Open decisions (for the owner)

* **Licence.** The repository has no licence yet. Tarol-Net and Tarol-Svelte are AGPL-3.0-only with a commercial licence,
  Tarol-Language is `UNLICENSED`. Atlas follows Tarol-Language (`UNLICENSED`, no licence file) until the owner decides.
* **`main`.** The repository was empty; `main` does not exist. Create it from `feature/initial-product` (or merge a PR).
