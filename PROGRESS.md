# Progress

How the work on Tarol Atlas stands. Updated at the end of every phase; if a session is interrupted, continue from here.

| Phase | Deliverable | Status |
|---|---|---|
| 0 | `docs/analysis.md`, ADR-001 (syntax), ADR-002 (architecture) | done |
| 1 | Skeleton on Tarol-Net + Tarol-Svelte, CI, README quick start | done (CI green) |
| 2 | Language: parser, resolver, diagnostics, YAML converter, reference | done; the resolver (references, ids) is ported with phase 3 |
| 3 | Analysis engine: checks and views ported | done (parity with the prototype) |
| 4 | Server and CLI | next |
| 5 | Viewer | – |
| 6 | Product polish | – |
| 7 | Documentation | – |

## Next

Phase 4: CLI `check` / `rules` / `export` on the engine (stubs in `src/Tarol.Atlas.Cli/Analysis.Commands.cs`), then the
server: git source (path or URL), re-analysis on change (file watcher, webhook), REST (model, findings, views, flows + CSV,
search), static UI, container and service deployment, integration tests against a temporary git repository.

## Phase 3: analysis engine [verified]

* `Tarol.Atlas.Analysis`: `Resolver` (resolve.ts), `Checker` (check.ts), `CiaRules` (cia.ts), `RiskRules` (risk.ts),
  `AccessRules` (access.ts), `Views` (views.ts: required flows, servers view, systems view, flows CSV), `Net`, `LandscapeIndex`,
  the model (`Model/`) and its source-generated JSON (`AtlasJson`, camelCase like the prototype).
* Parity: the example in DSL and in the prototype's YAML gives exactly the prototype's findings, risks and exposure
  (`PrototypeParityTests`, fixture `tests/fixtures/prototype-findings.json`); a broken firewall rule changes them.
* The prototype's 54 check tests ported (`PrototypeTests`; the JSON-schema case is replaced by the language checks); every
  other code triggered by `FindingCodeTests`, which also keeps `docs/language/findings.md` in step with the tests. A renamed
  code makes its test fail (checked by breaking `empty-system`).
* Docs: `docs/language/findings.md` (every finding code), `docs/port-notes.md` (every deliberate difference).
* Not ported: live status (`status.ts`) – an extension point, see `docs/port-notes.md`.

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
