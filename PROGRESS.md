# Progress

How the work on Tarol Atlas stands. Updated at the end of every phase; if a session is interrupted, continue from here.

| Phase | Deliverable | Status |
|---|---|---|
| 0 | `docs/analysis.md`, ADR-001 (syntax), ADR-002 (architecture) | done |
| 1 | Skeleton on Tarol-Net + Tarol-Svelte, CI, README quick start | done (CI green) |
| 2 | Language: parser, resolver, diagnostics, YAML converter, reference | done; the resolver (references, ids) is ported with phase 3 |
| 3 | Analysis engine: checks and views ported | done (parity with the prototype) |
| 4 | Server and CLI | done |
| 5 | Viewer | done |
| 6 | Product polish | done |
| 7 | Documentation | next |

## Next

Phase 7: README, language reference, operating guide and extension points brought up to date with phases 5 and 6.

## Phase 6: polish [verified]

Checklist (each item checked as stated):

- [x] **Onboarding**: with no source configured the viewer explains `Atlas__Source__Path` / `Atlas__Source__Repository` and
  offers "Open the example landscape" (`POST /api/example`). [verified] by running the server without a source and
  clicking it (the example loads); the container CI job checks the API side.
- [x] **Error states**: a load error shows an error card with "Try again"; a folder that cannot be read again shows a
  banner and keeps the last picture; syntax errors are findings with `file:line` (e2e *reloads when a landscape file
  changes*); a failed layout says so instead of a blank canvas. [verified] (e2e) for the syntax error and live reload.
- [x] **Shortcuts**: `/`, `Esc`, `f`, `+`/`-`, `1`/`2`/`3`, `a`, `c`, `r`, `?`, arrows; help dialog. [verified] (e2e
  *keyboard*).
- [x] **Accessibility**: axe-core (WCAG 2.1 A/AA) on five states: network with the systems panel, details sidebar, checks
  (with infos and accepted findings) and risks, servers view with the display menu, systems view with the help dialog —
  0 violations. [verified] (`e2e/a11y.spec.ts`). Fixed on the way: boxes nested inside boxes were nested buttons (each box
  now has a *face* button with its own content; children and toggles are its siblings), names that did not contain the
  visible text (names now come from an SVG `<title>` or the content), the diagram was `role="img"` around interactive
  content (now a labelled group), status colours as text below 4.5:1 (`readable()` darkens them just enough, only for
  text), accepted rows faded with opacity (now a background tint).
- [x] **Performance**: 500 elements and 2000 connections laid out in < 3 s. [verified] (`e2e/perf.spec.ts`, synthetic
  landscape from `e2e/perf-landscape.ts`): layouts 3277, 3111, 2330, 2643, 2306 ms, minimum 2306 ms (Chromium, this
  container, no GPU); first paint 4.2 s from navigation; select 248 ms, search 80 ms, zoom 707 ms (repaint of 2000 paths).
  How: above 600 edges the layout uses ELK's fast settings and reserves no space for edge labels (37 s → 3 s in Node,
  measured option by option); ELK runs in a web worker, so the page stays usable and a superseded layout is aborted.
- [x] **Robustness**: elkjs 0.12.2 crashes on that landscape laid out DOWN or UP with fixed interface ports, with any of
  the option sets tried (also the prototype's). The layout then retries once without port constraints and the viewer says
  so. [verified] (the perf test lays out DOWN twice).
- [x] **Bundle**: main chunk 1 665 kB → 202 kB (gzip 70 kB), because ELK moved to the worker (1 635 kB, gzip 474 kB,
  loaded when the first layout starts); `lucide-all` 474 kB (gzip 104 kB) only for unknown icon names. Measured with
  `gzip -9`; brotli was not measured (no brotli tool in this container) — [unverified] for brotli.
- New dev dependency: `@axe-core/playwright` 4.14.1 (MPL-2.0, test only, not shipped).

## Phase 5: viewer [verified]

* `ui/`: Svelte 5 on Tarol-Svelte (`ThemeRoot`, tokens) and elkjs; a port of the prototype's viewer (`graph.ts`,
  `display.ts`, `theme.ts`, the canvas and the panels) on the server's API. Network, systems (C4-like drill-in with a
  breadcrumb) and servers views; zoom, pan, fit, collapse, levels, search (names, tags, tech, IPs), sidebar, findings,
  risk register, attack surface with hop counts, CIA colouring, display presets, isolate, system filter, cross-cutting
  aspects, access panel, legend, needed firewall rules with CSV, SVG export, deep links, live reload over SSE.
* The prototype's ELK lessons are kept as code and tests: the same layout options, hint edges for `layout` hints,
  `graph.test.ts` ported from `tests/layout.test.ts`.
* Tests: vitest (10), Playwright e2e on the real server and a copy of the example (17 in `ui/e2e/viewer.spec.ts`; the
  live-reload test edits a file and writes a broken one). `pnpm e2e`; in CI the job *viewer end-to-end*. **[verified]**
  locally: 17 passed.
* Screenshots in `docs/screenshots/` (`SCREENSHOTS=1 pnpm e2e screenshots`, device scale 2).
* New runtime dependency: `lucide` 1.87.0 (ISC), see `docs/port-notes.md` (icons) for the sizes. Bundle: main chunk
  1 665 kB / 523 kB gzip, mostly elkjs; `lucide-all` 474 kB / 105.7 kB gzip, loaded only for unknown icon names.
* Differences from the prototype: `docs/port-notes.md`, *Viewer differences*.

## Phase 4: server and CLI [verified]

* CLI `atlas check | rules | export` on the engine: text, GNU (`file:line:col`) and JSON output; exit 0 / 1 (errors, or
  warnings with `--strict`, or flows not allowed) / 2 (usage). `rules --csv` is byte-identical to the prototype's
  (`tests/fixtures/prototype-flows.csv`); the table matches except the header's column width (the prototype's ✔ glyph).
* Server (`src/Tarol.Atlas.Server`): folder source (watched, debounced) or git source (shallow clone, fetch + reset; poll and
  webhook with GitHub signature / GitLab token / bearer secret); immutable snapshots, last good one kept on a load error;
  REST: landscape, model, findings (filters), views, flows + CSV, search (ids, names, tags, IPs in CIDRs), sources,
  server-sent events; ETag/304 on every landscape GET; RFC 9457 problems with `code` and `traceId`; OpenAPI; health
  live/ready; static web app with SPA fallback; path base and forwarded headers; systemd and Windows service hosting;
  onboarding with the bundled example.
* Integration tests (`tests/Tarol.Atlas.Server.Tests`, 26) on the real composition: a watched temporary folder, a temporary
  git repository updated by a signed webhook, wrong secrets refused (checked by disabling the signature check: the test
  fails), credentials never shown.
* Packaging: `Dockerfile` (multi-stage, non-root, git, health check), `deploy/` (compose, systemd unit + env example,
  Windows service script), `eng/publish.sh <rid>`; CI job builds the image and checks health.
  * **[verified]** `publish` for linux-x64 and win-x64; the published Linux server started from another folder (example,
    deep links); the runtime image built from the published files, run as `app` against a mounted git repository, webhook
    pull, health check `healthy`. Found and fixed on the way: git's "dubious ownership" for mounted repositories, the health
    check needing bash.
  * **[unverified]** the full multi-stage `docker build` (Docker Hub rate limit for `node:22` here; runs in CI); the systemd
    unit (systemd is not PID 1 here); the Windows service script (no Windows here).
* Docs: `docs/operating.md`, `docs/extensions.md`, `docs/upstream-suggestions.md`.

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
