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
| 7 | Documentation | done |

## Milestone 2: editing (ADR-003) – done

Roles (viewer, editor) with Zitadel locally and Entra ID in QA/prod; every edit auto-committed to the editor's draft branch;
"Save / PR" opens a pull request (Azure DevOps or GitHub) with reason, impact analysis (change risk) and rollback; editing in
the graph and in a CodeMirror code editor with server-side completion. Design: [docs/adr/003-editing.md](docs/adr/003-editing.md).

| WP | Work package | Depends on | Status |
|---|---|---|---|
| 1 | **Edit operations** in `Tarol.Atlas.Language`: set / add / remove / move on the node tree, file placement, printer round trip for every construct | – | done: `Editing/LandscapeEditor` (item paths `element:web/interface:https`, field conflicts via expected values, all-or-nothing, YAML and id renames refused); tests in `EditorTests`, every construct covered by the formatter tests (example + `tests/fixtures/constructs`) **[verified]** |
| 2 | **Edit sessions** in the server: opened with title and reason (branch + worktree + first commit), several editors per session (serialised edits, field conflicts, three-way file merge), live updates (SSE behind an interface until Tarol has application events: [prompt](docs/upstream/tarol-app-events.md), requested in parallel), batched auto-commit and push, rebase on `main`, `?draft=`, SSE | 1 | done: `Drafts/DraftStore` (a full clone with one worktree per draft, edits serialised per draft, quick edits of one person batched into one commit, push after the batch window, rebase when main moves, `drafts.json`), `/api/drafts…`, `?draft=` on every read endpoint, live updates and presence over SSE behind `IDraftNotifier`; tests in `DraftTests` **[verified]** |
| 3 | **Impact analysis** in `Tarol.Atlas.Analysis`: model diff, findings diff, security delta (exposure, flows, CIA), affected systems/processes, change risk | – | done: `Impact.Compare` and `Impact.ToMarkdown`; criticality high/critical or a very high need makes a system critical; tests in `ImpactTests` **[verified]** |
| 4 | **Auth and roles**: `Atlas:Auth` (none / zitadel / entra), role mapping, read-only without IdP, login in the UI | – | done: JwtBearer for both providers (issuer and audience checked, Zitadel's project roles and Entra's app roles), the name from userinfo when the token has none (`Auth/UserInfo`), the login gate and "No access" card in the UI (`@clorat/tarol-oidc` loaded only with a provider: main chunk 72.3 kB gzip, login 9.0 kB on demand); tests in `AuthTests` with signed JWTs **[verified]**; `eng/AppHost` (Aspire 13.6.5: Zitadel, its setup, a seeded repository, Atlas) and `eng/apphost.sh` (API checks with Zitadel tokens, browser logins as editor, viewer and a user without a role: 9/9) **[verified]**; the Entra registration documented in `docs/operating.md` **[unverified]** (no tenant here) |
| 5 | **Pull requests**: `IPullRequestHost` for Azure DevOps and GitHub (and `none`), the description (reason, impact, rollback), status shown read-only with a link, fakes for tests | 2, 3 | done: `PullRequests/` (GitHub REST 2022-11-28, Azure DevOps REST 7.1, `none`; repository from the source URL; an existing request for the branch is updated), `POST /api/drafts/{id}/pull-request[/preview]`, the description (reason with ticket links, impact, raised risk, rollback with the flows to close, editors), `risk:<level>` labels, a status monitor (merged closes, abandoned reopens, later edits rewrite the description); tests in `PullRequestTests` against fake host APIs **[verified]**; real GitHub / Azure DevOps **[unverified]** (no credentials here) |
| 6 | **Editing in the viewer**: draft bar, editable sidebar fields, add / delete, connections by drag, impact panel, Save / PR dialog | 2, 3, 4, 5 | done: `ui/src/lib/edit/` – the *Edit* rail panel (open sessions, a new one with title and reason), the session bar (changes, who is in it, PR status with link, Code, Impact, Save / PR, Discard, Leave; `?draft=` deep link), the sidebar form (`GET /api/drafts/{id}/item`: the values as written, allowed values, references; each field saved with the value it started from, a conflict shows the new value), add element / zone / interface / connection and delete, the impact panel, the Save / PR dialog (rollback, raise the risk, preview); live updates over the session's events. Connections are added with a form, **not by drag** (a deviation: drag needs ports on the canvas; later). The impact lists changed interfaces one by one. Driven in a browser against the AppHost as jane (session, field, interface, code with completion, impact, discard) **[verified]**; the main chunk grew 72.5 → 83.1 kB gzip |
| 7 | **Code editor**: CodeMirror 6 chunk (size measured), `.atlas` highlighting, file tree, completion / diagnostics / hover / definition from the server | 2 | done: `Analysis/CodeEditor/LanguageService` + `POST /api/drafts/{id}/language/*` (tests in `CodeEditorTests`); `ui/src/lib/code/` – a stream language for highlighting, server completion, lint, hover and F12 / Ctrl-click definition, the session's files (`GET /api/drafts/{id}/files`), auto-save 2 s after typing or Ctrl/Cmd+S with three-way merge, conflicts with both versions. CodeMirror is its own chunk, loaded when the panel opens: 353 kB raw, 112.8 kB gzip, 97.0 kB brotli (all CodeMirror; measured from the source map) **[verified]** |
| 8 | **Docs, skill, e2e**: operating (auth, git host), viewer (editing), language skill, e2e with Zitadel and a fake host, screenshots | all | done: `docs/viewer.md` *Editing* with three screenshots, the session API in `docs/operating.md`, rule 11 of the language skill (and its checklist row), README. The browser checks run in `eng/apphost.sh` against Zitadel (`eng/apphost-edit.cjs`: two people in one session, live update, completion, auto-save, no shortcut while typing, impact, discard; 21 checks pass, and a broken guard makes one fail) **[verified]**. The pull request hosts are tested against fake APIs in `PullRequestTests`, not in the browser: the AppHost has no host configured. The Playwright suite in `ui/e2e` runs without a provider, so it cannot edit (25 passed, 9 skipped, unchanged) |

## Catalogue on Tarol (2026-12): apps first

A new product in `catalogue/`: the landscape as an event-sourced model in the Tarol language, generated into Tarol-Net and
Tarol-Svelte; no git storage. The prototype above stays as the functional reference. Design: `catalogue/docs/model.md`.

| Step | Work | Status |
|---|---|---|
| 1 | Domain model (SoftwareSystem, Component, Framework, Link: its own aggregate keyed by source, target and kind) and the example landscape | done; Link decided by the owner; `tarol check` passes **[verified]** |
| 2 | Generate, build and test backend and client; upstream requests | done: built against Tarol-Net 0.1.0-preview.10 (warnings as errors), 13 model tests pass, client generated `--strict`, every screen operation in it **[verified]**. Request Tarol-Language 01 implemented (owner's choice) and merged (CLorat/Tarol-Language#1); CLorat/Tarol-Atlas#2 merged; requests 02–05 and Tarol-Net 01 written, open (`catalogue/docs/model.md`) |
| 3 | Lists (systems, components, frameworks by major, databases and shares with their users), CSV | done. Host (`Landscape.Host`: in-memory store, development sign-in) and seeder: the example loads through the generated commands, 8 systems, 29 components, 10 frameworks, 28 links **[verified]**. The seed first crashed: the generated JSON context wrote value objects as `{"value":…}` and read them as bare values; fixed in the Tarol-Language generator (D-31, CLorat/Tarol-Language#4), `EventJsonTests` fail without it, [Tarol-Net 02](catalogue/docs/upstream/tarol-net-02-json-fast-path.md) for hand-written contexts. `catalogue/ui`: four lists with filters, search, sort and CSV on tarol-components' `DataTable`, rows derived in the browser (Tarol-Language 04 open). 11 unit tests and 4 Playwright tests on the seeded host; filter and CSV-formula checks fail when broken **[verified]**. Stop-gaps listed in [Tarol-Svelte 01](catalogue/docs/upstream/tarol-svelte-01-list-screen.md). Bundle 104 kB (37.4 kB gzip; brotli not measured). Screenshots in `catalogue/docs/screenshots` |
| 3a | Systems classified by protection needs (CIA) instead of criticality (owner's decision, D-8) | done: `ClassifySystem`, three columns and filters per dimension, stores show their system's confidentiality and integrity; 16 model tests (two fail when `ClassifySystem`'s skip rule is weakened), 12 unit and 4 Playwright tests pass **[verified]**. Lock reset (nothing stored durably yet) |
| 3b | Databases and shares inherit the highest protection needs of the systems they serve, overridable by their own assessment (owner's decision, D-9) | done: `AssessComponent` (a reason required, tested); the stores list shows C, I, A, the systems served and the assessment; 19 model, 14 unit and 5 Playwright tests pass, the inheritance tests fail when users' systems are ignored **[verified]**. Generator fix: an optional enum input compared with null didn't compile (Tarol-Language session branch, test fails without it) |
| 3c | Every component inherits protection needs like a store (owner's decision, D-10) | done: one computation for all components (`componentRows`); the components list shows and filters C, I, A; tests fail when users' systems are ignored **[verified]** |
| 4 | System map, then system detail with neighbours, findings and history | done. The map: systems in layers (who needs left of what it needs), one arrow per pair of systems, findings per system, the arrows also as a list (`graph.ts`, `SystemMap.svelte`). A system's page: facts and protection needs (generated `SystemDetails` read through tarol-components' `DetailLayout`), its components with inherited or own needs and the systems they serve, neighbours, findings, history. Findings (`findings.ts`, every rule unit-tested) give on the seed exactly the counts `docs/model.md` predicted **[verified]**. History: Tarol.Audit in the host, `GET /api/history` (policy `history`); lifecycle steps are missing (memberless events write no row, [Tarol-Net 04](catalogue/docs/upstream/tarol-net-04-history.md)) **[verified]**. 29 unit tests, 8 Playwright tests (the detail test fails when an own need is shown as inherited) **[verified]**. Bundle 135.6 kB, 46.2 kB gzip, 41.3 kB brotli (from 106.4 / 37.5 / 33.8 kB). Arrows that skip a layer can run under a box ([Tarol-Svelte 02](catalogue/docs/upstream/tarol-svelte-02-graph.md)). Screenshots `map.png`, `system-*.png` |
| 4a | Inheritance along every chain of links (D-11); no new component in a retired system (D-12); owner's decisions | done. D-11: a component inherits the effective needs of everything that uses it, own assessments pass on; on the seed `crm-db` availability and `broker` integrity rise **[verified]**; the chain tests fail with the one-link rule. D-12: `AddComponent` and `MoveComponent` refuse a retired system (`Component.SystemRetired`, Tarol-Language request 02); the seeder adds components before lifecycle steps; both model tests fail without the guard **[verified]**. It exposed a Tarol-Language scope bug (a plain error name went to the first aggregate declaring it, so the system's guards raised the component's code): fixed with a test in CLorat/Tarol-Language#4 (D-32). 24 .NET, 32 unit and 8 Playwright tests pass **[verified]**. Sessions started for Tarol-Net 04 (history) and Tarol-Svelte 02 (graph) |
| 4b | Tarol-Net 0.1.0-preview.13; unique names (D-13); a link's port, transport and authentication (D-14, owner's request) | done. Built against preview.13 (a local pack of the tag) with warnings as errors. Tarol-Language gained `unique` (D-33), copied columns `system.name` (D-34), set filters (N-19) and a test-generator fix, on its branch. D-13: systems, components (per system, released when decommissioned) and frameworks unique, case ignored; `duplicate-name` finding removed; 409 `SoftwareSystem.NameTaken` in the running host **[verified]**. D-14: `port`, `transport` (TCP/UDP), `authentication` (API account, service account, user delegation, anonymous), `account`; the seed's 28 links have them; a Links list with the server's copied names (rename re-copies, **[verified]**). The history shows lifecycle steps and reads up to 100 targets in one request through the generated `AuditRow`. New requests: Tarol-Svelte 03 (array query values), Tarol-Net 05 (OpenAPI details). 30 .NET, 33 unit and 9 Playwright tests pass **[verified]** |
| 4c | Tarol-Svelte 0.1.0-preview.13 | done. The lists run on tarol-components' `ListScreen` (`LandscapeList.svelte` adds the link and status cells; numeric columns sort descending first), the map on `Graph` (layout, zoom, the arrows as a list); the stop-gaps of Tarol-Svelte 01 and 02 are removed. A box's border no longer shows its worst finding: the count is coloured. `e2e/screenshots.spec.ts` writes the screenshots (`SCREENSHOTS=1 pnpm e2e screenshots`), now with `links.png`. 27 unit and 9 Playwright tests, `pnpm verify` pass **[verified]**. Bundle 149.0 kB, 50.4 kB gzip, 44.9 kB brotli (4: 135.6 / 46.2 / 41.3 kB; 4b not measured) |
| 4d | Accounts, certificates and vendors as their own items (D-15 … D-17, owner's request) | done. Three aggregates with lists, screens, roles and model tests; a link names an `Account`, a system its vendor and supporting vendors, a component its vendor, a certificate its components. The seed has 15 accounts, 6 certificates, 6 vendors. 13 new findings (`parties.ts`, `parties.test.ts`), on the seed 13 more findings **[verified in the running app]**; all findings are one list. New lists Accounts, Certificates, Vendors, Findings; a system's page shows its vendors, accounts and certificates, and the history names them instead of showing ids. Upstream: Tarol-Language gained list values in tests, the enum-shadowing fix and a refusal of `reads` at an optional input (pushed on its branch); Tarol-Net's OpenAPI list-of-ids items fixed on its branch, unreleased ([Net 05](catalogue/docs/upstream/tarol-net-05-openapi-details.md)); new [Net 06 / N-21](catalogue/docs/upstream/tarol-net-06-read-optional.md) (optional references aren't checked to exist); [Svelte 03](catalogue/docs/upstream/tarol-svelte-03-array-query.md) now also blocks array filters on the server lists. 37 .NET, 38 unit and 13 Playwright tests, `pnpm verify` pass; the history test fails when accounts are shown by id **[verified]**. Bundle 174.4 kB, 55.9 kB gzip, 49.4 kB brotli (4c: 149.0 / 50.4 / 44.9). Screenshots `accounts.png`, `certificates.png`, `vendors.png`, `findings.png` |
| 4e | Optional references checked (N-21); release 0.1.0-preview.14 of Tarol-Net and Tarol-Svelte (owner's request) | done. Released and published: Tarol-Net and Tarol-Svelte 0.1.0-preview.14 (tags from the Tag workflows, release CI green). Tarol-Net: `[Read] Option<Id<X>>` and the OpenAPI items of id lists, ship commit, CLorat/Tarol-Net#160 (2065 tests without Docker **[verified]**, CI build/integration/AOT green). Tarol-Svelte: array query values (Svelte 03), ship commit, CLorat/Tarol-Svelte#77 (`pnpm verify` **[verified]**). Tarol-Language: `reads` at an optional input generates the option (pushed). Here: the catalogue reads a link's account, an account's system and certificate, a system's and a component's vendor; an unknown one is 422 `X.NotFound` in the running host **[verified against a local pack of #160]**; the seeder names its arguments (reads come first in a generated change). The catalogue builds against the published packages (37 .NET, 38 unit, 13 Playwright tests **[verified]**); the server lists filter by sets again (vendor roles, supporting vendors, a certificate's components; `?roles=Support&roles=Hosting` gives Archivium and Rhein IT Services **[verified]**). The history query stays hand-written until Tarol-Net 05 item 1 |
| 4f | Release 0.1.0-preview.15 of Tarol-Net, Tarol-Svelte and Tarol-Language (owner's request) | done. Released and published (Tag workflows, release CI green): Tarol-Net (findings, rollup columns, the audit's target array and bounds), Tarol-Svelte (ChangeHistory, ScreenApp), and the first `@clorat/tarol`. The catalogue installs `@clorat/tarol` from its lockfile; regenerating changes no C# and adds the history texts, state enums and the ScreenApp manifest to the UI files; built against the published packages from an empty cache (warnings as errors, 38 tests), `pnpm verify` (38 tests) and e2e (13 passed) **[verified]**; main chunk +0.4 kB gzip. CI has a `catalogue` job: `model:verify` (fails on a hand-edited generated file **[verified]**), the .NET build and tests, `pnpm verify`. The viewer moves from preview.12 without code changes: 518 .NET, 18 unit and 26 e2e tests **[verified]**. The catalogue still uses its own `history.ts`, findings and routes; replacing them with `ChangeHistory`, generated findings and `ScreenApp` is next |
| 4g | Framework parts instead of hand-written code (owner: "change history, screens and findings"); release 0.1.0-preview.16 | done. **Change history** done: tarol-components' `ChangeHistory` replaces `history.ts` (−217 lines, +2.9 kB gzip; e2e checks it fails without labels **[verified]**). **Findings**: the language lacked what 15 of the 23 needed (upstream 08); fixed in Tarol-Language#15 and released with Tarol-Net and Tarol-Svelte as 0.1.0-preview.16 (owner's request; Net and Svelte the same code as preview.15, for lockstep). 10 findings are now in `model/findings.tarol`, served at `GET /api/findings` and tested in 5 model tests (43 .NET tests); the UI shows them beside the 13 it still computes, each with its reason in `catalogue/docs/model.md`. The seed's counts are unchanged in e2e (13 passed; 3 fail without the server's findings) **[verified]**. The viewer moves to preview.16 without code changes (518 .NET, 18 unit tests **[verified]**). **ScreenApp** done (owner: "shell + forms"): `App.svelte` is tarol-components' `ScreenApp` over the model's screens (225 → 153 lines; the hand-written router and navigation are gone). The computed lists stay as its `pages` (with the model's create buttons), map, stores, findings and the system page as its `routes`; the other aggregates get the generated detail pages with their change forms (list rows link to them), so the catalogue can be edited: about 50 commands; every form opens with no field refused, except three generated ones that hit a framework bug in preview.16 (Svelte 9) **[verified in the running app]**. Missing parts: `ScreenCommands.svelte` (116 lines, upstream Svelte 8); that bug, fixed in tarol-svelte 0.1.0-preview.17 (Svelte 9; released with Tarol-Net and `@clorat/tarol` preview.17 at the owner's request, the catalogue moved to it: 43 .NET, 33 unit, 14 e2e tests, and the three forms open **[verified]**); names inside records (Svelte 10, a `values` override here); a picker's display (Svelte 11). Routes `#/links` → `#/components/links`, `#/majors` → `#/frameworks`. `pnpm verify` (33 tests) and e2e (14 passed; the new form test fails without the change menu **[verified]**). Bundle 274.1 kB, 79.4 kB gzip, 68.5 kB brotli (from 189.1 / 59.9 / 52.9 kB: forms, dialogs, pickers). New screenshots `component-shop-db.png`, `form-assess-component.png`. `lists.ts` stays until rollups (N-23) |
| 4h | Connections on a system's page; a link attaches to an interface of its target (D-18, owner's request) | done. New aggregate `Interface` (a component's connection point: name, protocol, port, transport); a link names the interface it reaches instead of its own protocol, port and transport, so the Links list gives one firewall rule per active link (source, target, protocol, port, transport). The model refuses an interface of another component (`Link.InterfaceOfOtherComponent`, its test fails without the guard **[verified]**). Link's lock entries reset (owner's choice). Seed: 17 interfaces. New findings `link-to-removed-interface` (model) and `interface-unused` (UI; none on the seed). A system's page shows a connections diagram (components, their interfaces as points, each link a line to the interface it attaches to) and the same per component as a list, each other end linked; the Add link form names interfaces by component and what they offer and shows the target as the interface's component. 47 .NET, 40 unit and 15 Playwright tests, `pnpm verify` pass **[verified]**. Bundle 290.6 kB, 83.9 kB gzip, 72.1 kB brotli (before: 276.7 / 79.9 / 68.9). Upstream: Svelte 12–14. Screenshots `system-webshop.png`, `link-add.png`, and `system-erp.png`, `system-document-archive.png`, `links.png` updated |
| 4i | Release 0.1.0-preview.19 of Tarol-Net, Tarol-Svelte and Tarol-Language (owner's request); the catalogue moves to it, with icons in its menu | done. Released and published (Tag workflows, release CI green); Tarol-Svelte's preview.18 was tagged on an unreviewed commit and never published, so the three skip to preview.19 together (owner's choice). The catalogue pins preview.19 (`Directory.Build.props`, `package.json`s); `model:generate` adds the labels of record members (`field.FrameworkUse.major` …) and ScreenApp's `may`; the released codegen writes record names and read options into `api.ts` (OpenAPI unchanged). Menu icons through ScreenApp's `icons` (one 24×24 outline per screen in `NavIcon.svelte`, also before the map, findings and stores) and AppShell's new navigation look. The component detail names a framework inside `frameworks` itself (upstream 10 done), so the `values` override is gone; upstream 14 is released. 47 .NET, 40 unit and 15 Playwright tests, `pnpm verify` pass; the viewer moves without code changes (518 .NET tests with integration, 18 unit tests, `pnpm verify`) **[verified]**. Bundle 306.5 kB, 88.6 kB gzip, 76.0 kB brotli; the icons are 1.5 / 0.7 / 0.6 kB of it (measured with and without). All screenshots updated |
| 4j | Put Tarol 0.1.0-preview.19 to use: replace hand-written catalogue code where the frameworks now fit (owner's request) | done. **Adopted, in the model**: related lists on the generated details (a component's interfaces, needs and certificates; who reaches an interface; an account's links; a certificate's accounts; what a vendor makes or provides; a framework's users through a derived `usesFrameworks` column), tabs (Retiring systems, the firewall rules = active links, certificates in use), navigation groups (Landscape, Operations, Parties), row commands (DropFramework on a component's frameworks, SetEndOfSupport and RemoveMajor on a framework's majors), AddLink's target taken from its interface (`target <- Interface.component`: the `target` input override and InterfacePicker's target mode are gone, `Link.InterfaceOfOtherComponent` can't happen any more), a framework's majors as a column of its row (10 detail reads per reload gone). Lock: Components list version 4, Frameworks list version 2; no stored event changes. **Not adopted, and why**: ScreenApp's findings page shows only the server's 10 findings, not the 13 the UI computes (Svelte 18); `ScreenCommands` stays (no action part exported, Svelte 8); the system page stays the catalogue's own, so the related lists and row commands don't reach it; the tabs need ~40 lines in `LandscapeList` because the three lists are computed and ListScreen takes no tabs (Svelte 16); the components' own needs can't be list columns (an optional enum in a row makes the enum nullable everywhere, Net 7), so their details are still read one by one; `readAfter`/`signal` remove nothing; no UI finding can move into the model (`tarol check` refuses all four tried **[verified]**); `lists.ts` stays until rollups are generated (request [Language 10](catalogue/docs/upstream/tarol-language-10-rollups.md)). Hand-written UI code −89 / +109 lines (InterfacePicker −18 net, the tabs +41). New upstream: Language 09, 10; Net 7; Svelte 15 (two related lists of one list break a page: found here, kept to one), 16–19; upstream 7, 8, 11, 13 rechecked: still open, 13 no longer needed here. 47 .NET, 40 unit and 20 Playwright tests (5 new, each failing on purpose once), `pnpm verify` pass **[verified]**. Bundle 308.5 kB, 89.0 kB gzip, 76.3 kB brotli (4i measured the same way: 306.3 / 88.5 / 75.9; the manifest's tabs, related lists and row commands). Screenshots updated, new `framework-postgresql.png`, `links-firewall.png` |
| 4k | Tarol 0.1.0-preview.20: use what it adds in place of the catalogue's own code (owner's request) | done. Pins, `@clorat/tarol`, the UI packages and their lockfiles on preview.20; the OpenAPI document drops `null` from `Authentication`, `Credential`, `Transport` (Net 7). **Adopted**: a component's needed-by and a vendor's supported systems as related lists (Language 09 / D-49, Svelte 15); the own protection needs as Components list columns (Net 7), so the browser reads no component details (29 requests per reload gone); rollup columns (Language 10 / D-50) for a system's active components, a certificate's active accounts, what a vendor makes or provides and supports; `ScreenActions` instead of `ScreenCommands.svelte` (−114 lines, Svelte 8); ListScreen's tabs instead of LandscapeList's (Svelte 16); `navGroups` puts the databases and shares into Landscape (Svelte 17); `TarolFindingsRow` instead of `ReportedFinding` (Svelte 7); the pickers' fixes checked in e2e (Svelte 11, 13). Lock: lists Components 6, Systems 3, Accounts 2, Certificates 2, Vendors 2; no stored event changes. **Not adopted, and why**: a component's needs and needed-by, a store's users and an account's links (a link counts while both its components are active: a rollup's condition can't read a copy), a system's frameworks and a major's users (no collect of records), the six reverse-question findings (each would report a different set: the source's state, the state of `installedOn`'s components, distinct systems; `tarol check` refuses three of four tried **[verified]**); the findings page (`Findings` with `extra` has no filters, system column or CSV and keys a finding by its item: Svelte 20); InterfacePicker (the default picker names an interface by its bare name). New upstream: Net 8 (rollups optional in the row schema, condition columns public), Svelte 20, 21; Language 10's left-over in its status. 47 .NET, 40 unit and 21 Playwright tests (1 new; the navigation, tabs, related-list and rollup tests each failed once on purpose), `pnpm verify`, `model:verify` pass **[verified]**. Bundle 308.6 kB, 89.0 kB gzip, 76.3 kB brotli (4j: 308.5 / 89.0 / 76.3; preview.20's packages alone 310.3 / 89.8 / 76.7). Hand-written UI code −255 / +79 lines (tests and fixtures −29 / +61). Screenshots updated |
| 4l | Tarol 0.1.0-preview.21: build on it and use what it adds (owner's request) | done. Pins, `@clorat/tarol`, the UI packages and their lockfiles on preview.21; the model's C#, the OpenAPI document and the client unchanged by the move, `messages.ts` gains `field.<Aggregate>.state` (D-51). The store schema version 6 doesn't apply: the catalogue's host is in memory, and the Aspire AppHosts' PostgreSQL serves Zitadel only. The viewer moves too, without code changes: `eng/tarol-feed.sh` packs Tarol.Queries, which Tarol.Messaging.SignalR references now (518 .NET, 18 unit tests, `pnpm verify`). **Adopted**: state labels ("Lifecycle" for systems, "State" elsewhere; the own lists read them instead of `col.state`/`col.lifecycle`); `title` on six views (a certificate by its subject; the headings were the picker's guess before); `navigation order "Landscape", "Operations", "Parties"`; global search (`searchable` on seven aggregates, `AddSearch`, the in-memory index, `GET /api/search`, SearchBox in the header, `search.png`); findings pushed (`AddUiEvents(…, e => e.FindingsChanged())`, the hub at `/tarol/messages`; the catalogue's own findings page reloads its snapshot on `topics.findingsChanged` and after a reconnect); dates on the generated pages as yyyy-mm-dd like the lists (`locale` en-CA, a 24-hour `notation`; they read "1/20/2027" on preview.21's default); a menu that closes to its icons (`navClosed`, `menu-closed.png`). **Not adopted, and why**: `navHead`/`navFoot` (the header names the app, no sign-in to show), `FindingsPage.icon` and `live` (the findings page is the catalogue's own, Svelte 20), user names (no `User` field; history actors are "dev" and "Seed" without an identity provider), fan-out D-55 (the catalogue reports retired systems' components, removed interfaces' and decommissioned components' links instead of cascading: the owner's decision), `title` on LinkDetails (`title interface` passes but names a link by its interface). Upstream rechecked, still open: Net 8, Svelte 20, 21, Language 10's leftovers (each checked: OpenAPI rows, `Findings.svelte`, the screenshot, `tarol check` on a copy). New: Svelte 22 (no search in ScreenApp, no prefix while typing), Svelte 23 (ChangeHistory takes no notation). 47 .NET, 40 unit and 26 Playwright tests (5 new; each new test and the changed navigation test failed once on purpose: label, title, order, search, push, dates, menu), `pnpm verify`, `model:verify` pass; `eng/CatalogueAppHost` starts (API, UI, search and the hub through the dev proxy) **[verified]**. Bundle 320.2 kB, 93.1 kB gzip, 79.8 kB brotli (4k: 308.6 / 89.0 / 76.3; preview.21's packages alone 312.8 / 90.4 / 77.6; the rest is the push client, SearchBox and the menu). Hand-written UI code +123 / −24 lines (lists.ts mostly re-wrapped by Prettier), host +17, e2e +98. Screenshots updated |

## Vendors, SaaS and one file per app (2026-12)

The owner's request: every app, service and server in its own file, so the repository is easy to navigate; SaaS as an
application; vendors and suppliers.

| Work | Status |
|---|---|
| `vendor` construct (roles incl. supplier and contractor, contract, `dpa`), `vendor` / `support-by` on systems and elements; findings `saas-without-vendor`, `contract-notice`, `contract-expired`, `vendor-without-dpa` | done; tests in `VendorTests`, `FindingCodeTests`; impact names the systems a changed vendor affects **[verified]** |
| SaaS as a system (`hosting saas`); without elements it is drawn and checked as one `saas` element | done **[verified]** |
| Layout: `apps/`, `saas/`, `servers/` (VMs always), `services/`, `network/`, `external/`, `devices/`, `vendors/` ([docs/language/layout.md](docs/language/layout.md)); `atlas split [--check]`; the editor places new items by it | done; `LayoutTests`, `SplitCommandTests`; the example is split into 48 files and keeps the prototype's 31 findings **[verified]** |
| Viewer: vendors panel (`v`), vendor / support rows in the sidebar, SaaS systems | done: `VendorsPanel`, `vendors.ts`, focus key `vendor:<id>`; unit tests and an e2e test (both fail without the vendor focus), screenshots in `docs/viewer.md`; e2e 26 passed. Main chunk 83.1 → 84.8 kB gzip (72.4 kB brotli) **[verified]**. The vendor findings now carry the vendor's id as first ref, so a risk can cover one vendor's contract **[verified]** |
| Edit-session live updates over Tarol's `AddUiEvents` (SignalR) instead of Atlas's own SSE | done: Tarol 0.1.0-preview.12 (`eng/tarol-feed.sh` packs SignalR and its Tarol dependencies), `atlas.session-changed` keyed by session with presence `atlas.session-presence`, `SessionAccess` (viewer or editor, open session); the UI uses `@clorat/tarol-client/push`. `GET /api/drafts/{id}/events` and `DraftInfo.present` are gone (the sessions panel subscribes to presence). Tests: `DraftTests` with `MessagePushClient` (a refusal test fails when the key check allows everything) **[verified]**; `eng/apphost.sh` with Zitadel: both present, the edit live, 21/21 **[verified]**; e2e 26 passed. Main chunk 84.8 → 86.4 kB gzip (the push client). The landscape reload stays SSE: the hub needs a login (upstream §5) |

## Test deployment (ADR-004, 2026-12)

After every merge to `main` that passes CI, both apps run on one Hetzner Cloud VM behind Caddy (TLS, basic auth):
`https://atlas.lorat.eu` (the Atlas server on its example) and `https://catalogue.atlas.lorat.eu` (the catalogue as
`Staging`, one fixed test user). Decided by the owner (2026-12-10): Hetzner, basic auth for now, `atlas.lorat.eu`.
Design: [docs/adr/004-test-deployment.md](docs/adr/004-test-deployment.md); setup, rollback, tear down:
[deploy/README.md](deploy/README.md). **The catalogue keeps nothing: every deploy and restart starts from the seed.**

| Part | Status |
|---|---|
| Catalogue host: `Staging` signs in `Catalogue:TestUser`, ignores `X-Dev-Roles`, refuses to start without the user; serves `wwwroot` | done: `CatalogueSignIn.cs`, `SignInTests.cs` (5 tests; letting Staging honour the header fails the Staging test) **[verified]** |
| `catalogue/Dockerfile`: host + built app + seed, `packages_token` build secret for npm and NuGet | done: built locally and in CI; Staging answers `/api/me` as `test`, the seed is in, the app is served; Production does not sign in **[verified]** |
| `deploy/staging`: `compose.yml`, `Caddyfile`, `deploy.sh`, OpenTofu (`hcloud`) and cloud-init | the stack ran locally with both images and Caddy on `*.localhost`: 401 without or with a wrong password, 200 with it, both apps in Chromium without console errors, the catalogue's hub WebSocket connected **[verified]**; `deploy.sh` with a docker shim for GHCR: catalogue recreated, Atlas untouched, the token only on stdin, logout on exit **[verified]**; `tofu fmt` passes, `tofu validate` not run (registry.opentofu.org blocked here) and cloud-init only parsed as YAML **[unverified]** |
| CI: `catalogue image` job, `publish` (needs every check, pushes the tested images as `sha-<commit>` and `main`), `deploy.yml` (SSH, health check with and without the password, rollback by hand) | actionlint 1.7.12 with shellcheck 0.11.0: clean **[verified]**; the publish and deploy jobs have not run (they need `main` and the `staging` secrets) **[unverified]** |
| Restore broken by a new advisory (Microsoft.Bcl.Cryptography 10.0.2 via JwtBearer, NU1903): `main` was red | pinned to 11.0.1 centrally; restore, Release build, 518 tests, format pass **[verified]** |

Not done: a preview per pull request; a real login on the test site (ADR-003's providers would do for the Atlas server, the
catalogue has none yet, upstream suggestion Tarol-Net 9).

## Known gaps

* **Not built (by the brief, designed as extension points in `docs/extensions.md`):** live status (GLPI, Prometheus,
  Alertmanager), per-user visibility, more finding sources. Login and editing are milestone 2 (above).
* **Catalogue in Production** answers 500, not 401, on a protected endpoint: no authentication scheme is registered
  there (upstream suggestion Tarol-Net 9). The test site runs as Staging and is not affected.
* **Milestone 2, not done:** connections drawn by drag in the diagram (added with a form instead); marking the file or
  element someone else is editing (the bar shows who is in the session, not where); simultaneous typing in one file
  (saves are merged three-way instead, as ADR-003 says). Real GitHub, Azure DevOps and Entra ID **[unverified]**: no
  credentials here; Zitadel is verified under Aspire.
* **Onboarding has no automated test**: it needs a second server without a source; checked by hand (phase 6).
* **Large diagrams** are within the target, but close to it (2.3–3.3 s per layout for 500 / 2000 in this container; the
  test asserts the minimum of five). Port labels on lines are reserved no space above 600 edges. elkjs 0.12.2 crashes on
  vertical layouts of such graphs with fixed ports; the viewer falls back to free ports and says so.
* **Not verified here:** the systemd unit (systemd is not PID 1 in this container), the Windows service script (no
  Windows), brotli sizes (no brotli tool). The full `docker build` runs in CI only (green since 6c21b17).
* **Search** is a text match; a network (CIDR) does not find the addresses in it. (The catalogue's global search, step 4l, finds names only.)
* The prototype's live-status UI (status dots, panels) is not ported (see `docs/port-notes.md`).

## Next steps (suggested)

1. Decide the licence and create `main` (open decisions below).
2. An `IStatusProvider` for GLPI and Prometheus (the prototype's `status.ts` is the reference; codes are reserved).
3. Run the layout of large landscapes once on the server and cache it per revision (`LayoutEngine` is the seam), so
   every browser does not repeat it.
4. Network-aware search (an address finds its zone and the rules that cover it).
5. The upstream suggestions for Tarol-Net and Tarol-Svelte (`docs/upstream-suggestions.md`).

## Phase 7: documentation [verified by reading]

* `README.md`: what Atlas is, a screenshot, an excerpt of the language, what it checks and shows, trying it with Docker,
  CI use, the documentation map, development, status. The language excerpt parses (`atlas check`: only references to
  elements outside the excerpt); the example is offered in the image without extra settings (the server's project
  copies it to `example/`).
* `docs/viewer.md` (new): views, finding things, panels, display, links, keyboard, large landscapes, browser support.
* `docs/extensions.md`: section 6, what the viewer offers today (icons, colours, the layout engine seam, theme, presets).
* `docs/language/reference.md`, `docs/operating.md`: still current (checked against the code: `diagram`, `layout`, every
  setting, every endpoint).
* `docs/upstream-suggestions.md`: `ThemeRoot` height, text variants of status colours.
* Fixed on the way: the container build failed since phase 4 (CS1591; `.editorconfig` was not copied into the build
  stage) – CI job *container image* green again at 6c21b17.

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
  In CI (GitHub runner, 6c21b17): 2898, 2775, 2034, 2649, 2167 ms, minimum 2034 ms. [verified]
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
  * **[unverified]** the full multi-stage `docker build` here (Docker Hub rate limit for `node:22`); in CI it failed from
    this phase until 6c21b17 (see phase 7) and is green since; the systemd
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
| Change a file of an open edit session | change it on `atlas/edit/<user>/<title>`, formatted with `atlas format` | editing `main` while the pull request is open; leaving it unformatted (Atlas reformats it on its next edit) |

## Open decisions (for the owner)

* **Licence.** The repository has no licence yet. Tarol-Net, Tarol-Svelte and (since 2026-12-06, its D-37) Tarol-Language
  are AGPL-3.0-only with a commercial licence. Atlas has no licence file until the owner decides.
* **`main`.** The repository was empty; `main` does not exist. Create it from `feature/initial-product` (or merge a PR).
