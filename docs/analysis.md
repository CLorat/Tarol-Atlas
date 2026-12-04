# Analysis: from the Infra-Viewer prototype to Tarol Atlas

Status: phase 0, written 2026-12-04. The labels follow Tarol-Svelte's philosophy: **[verified]** means reproduced by a command
(given), **[verified by reading]** means read in the named code, **[unverified]** means not tried.

## 0. The target repository

The brief says `CLorat/Tarol-Atlas` "already has content". It does not: on 2026-12-04 the repository was empty (no commits,
no branches; `gh api repos/CLorat/Tarol-Atlas/contents` answers "This repository is empty") **[verified]**. There is nothing to
build on and nothing that conflicts with the brief. `main` does not exist yet either; the work lives on
`feature/initial-product` as asked, and the owner creates `main` from it.

## 1. What the prototype does

Prototype: `CLorat/Infra-Viewer`, branch `claude/infra-landscape-viewer-9cthxy` (13 commits; TypeScript, React 19, Vite, elkjs,
`yaml`). Its 74 vitest tests pass **[verified: `npx vitest run` in a copy, 74 passed]**.

### 1.1 The model (`src/model/types.ts`, `schema/landscape.schema.json`)

All `*.yaml` files below a folder are merged into one landscape. Top-level keys:

| Key | Concept | Notes |
|---|---|---|
| `title` | landscape title | last one wins |
| `diagram` | `direction` (right/down), `spacing` (compact/normal/wide), `detail` (simple/detailed) | defaults for the viewer |
| `zones` | network segments / VLANs, nestable | `trust` (untrusted…restricted, default medium), `cidrs`, `vlan` 1–4094, `microsegmented`, `parent`, `layout` |
| `elements` | anything that runs or is used | 36 `kind`s (default `service`), `zone` (inherited from the parent), `parent` / nested `children` ("runs on"), `ip`, `interfaces`, inline `connections`, `systems`, `aspects` opt-in/out, `cia` + `ciaReason`, `redundancy`, `layout`, `links`, `meta`, `tags`, `tech`, `owner`, plus live-status hints `hostname`, `inventory`, `monitor` |
| `interfaces` | ports of an element | `port` (number, list, range, "80, 443"), `protocol` (tcp default), `app`, `exposure` (public/partner/internal default/private), `endpoint` |
| `connections` | `from` → `to` (`element` or `element:interface`) | `type` (9 types, default sync), `encrypted` (true/false/**unknown**), `auth`, `access`, `data`, `port` override |
| `firewall` | ordered rules, first match wins | `from`/`to`: zone, element, CIDR or `any` (lists allowed); `ports` (empty = any); `action` allow (default)/deny; `device`, `ticket`, `comment` |
| `policies` | `deny {from,to,ports}` or `requireEncryption {from,to}` | `severity` default error |
| `aspects` | cross-cutting concerns (SIEM, EDR, AD, monitoring, backup) | selector `members` / `expect` (ids, kinds, zones, tags, systems, runsOn, exclude), `target` element:interface, `direction` push/pull, pull adds an `interface` to every member, generated connections |
| `systems` | business systems, own id namespace | membership declared on elements, inherited by children; `cia` override; `layout.hidden` |
| `processes` | business processes with CIA needs, `rto`/`rpo`, `systems` | needs flow down by the maximum principle |
| `risks` | risk register | `covers` (code, refs, from, to, message), `status` open/mitigating/accepted/closed, acceptance needs owner + reason + until |
| `roles`, `profiles`, `vpns`, `baselines` | people, device profiles, VPNs, control baselines per CIA level | profiles and VPN pools become elements and zones; role access becomes connections |
| `integrations` | GLPI / Prometheus / Alertmanager / Grafana URLs | live status (out of scope now, see §4) |

### 1.2 Resolution (`src/model/resolve.ts`, 885 lines)

Two passes over all files: (1) zones, elements, systems, processes; (2) profiles → client elements, point-to-site VPNs →
pool zones and one element per profile and pool; references (parents with cycle detection, zones inherited, systems inherited
only from parents that are in a system); aspects → members, gaps, generated connections; roles → connections
`role:<role>:<device>-><target>`; connections (interface resolution: explicit, the only non-aspect interface, or
`ambiguous-interface`); firewall rules and policies (endpoint validation); risks; layout reference checks; Grafana links; CIA
(`cia.ts`). Structural problems are findings, never exceptions, so the viewer shows whatever is valid.

Ids: `^[A-Za-z0-9][A-Za-z0-9_.-]*$`. Zones and elements share one namespace; systems, processes, aspects, risks, roles and
VPNs each have their own.

### 1.3 Checks (`check.ts`, `cia.ts`, `risk.ts`, `access.ts`)

Severity `error | warning | info`; every finding has `code`, `message`, `refs` (ids), `file`, `key` = `code:refs`, a `rating`
(likelihood × impact → low/medium/high/critical), and `risk`/`accepted` when a risk covers it. The codes, grouped as the brief
groups them:

* **References / integrity:** `invalid-id`, `duplicate-id`, `unknown-ref`, `cycle`, `invalid-value`, `invalid-port`,
  `invalid-cidr`, `invalid-ip`, `invalid-file`, `invalid-rule`, `invalid-aspect`, `ambiguous-interface`, `no-zone`,
  `unknown-kind`, `missing-icon`, `yaml-syntax`, `empty-system`, `process-without-systems`, `system-without-process`,
  `cia-missing`, `role-without-device`, `shared-device-without-role`.
* **Firewall coverage:** `connection-not-allowed`, `connection-denied`, `connection-any-port`, `unused-rule`, `shadowed-rule`,
  `any-port-rule`, `any-any-rule`, `overbroad-rule`, `overbroad-ports`, `broad-source`, `undeclared-port`.
* **Exposure / attack surface:** `exposure-violation`, `over-exposed`, `public-not-reachable`, `public-in-trusted-zone`,
  `unencrypted-crossing`, `encryption-unknown`, `no-auth`, plus the `exposed` map (elements reachable from untrusted sources)
  and `reachability`.
* **Policies:** `policy-violation`.
* **CIA:** `cia-lowered`, `cia-encryption-unknown`, `cia-plaintext`, `cia-no-auth`, `cia-zone`, `cia-spof`,
  `redundancy-unknown`.
* **Risk acceptance:** `risk-incomplete`, `risk-expired`, `risk-expiring` (≤ 30 days), `risk-stale`, `risk-reopened`,
  `risk-open`.
* **Aspects:** `aspect-gap`.
* **Roles, devices, VPNs:** `device-baseline`, `unmanaged-device`, `role-overreach`, `privileged-shared-device`,
  `privileged-target-reachable`, `vpn-weak-crypto`, `vpn-crypto-unknown`, `vpn-no-mfa`, `vpn-pool-overlap`, `vpn-not-covered`,
  `vpn-selector-unused`, `vpn-selector-broad`.
* **Live status** (only with `status/*.json`): `target-down`, `alert-firing`, `problem-open`, `monitoring-missing`,
  `inventory-*`, `status-stale`, `profile-count`, `risk-change-done`.

Sorting: not accepted first, then severity, then rating (high first), then code.

Reference result on the example **[verified: `npx tsx src/cli/check.ts --now 2026-12-04 --json`]**: 31 findings, 0 errors,
16 warnings, 8 info, 7 accepted; internet-reachable: `reverse-proxy` (https, http via p-100, p-101). This is the baseline the
port is compared with (phase 3, `docs/port-notes.md`).

### 1.4 Views (`views.ts`)

* **Network**: the resolved model as is.
* **Systems**: zones replaced by system groups (`sys~<id>`, combinations `sys~a+b` for shared parts, `sys~outside` for direct
  neighbours); `open` puts all parts of one system into its box.
* **Servers**: every connection rolled up to its network endpoint (nearest element with an IP, else host/VM/cluster), flows
  keyed by endpoint pair + protocol + ports, status `allowed | missing | denied | unfiltered`, hosted components per server,
  synthetic interfaces, findings remapped. `flowsCsv` writes the rules list.

### 1.5 The viewer (`src/viewer/*`, ~3,600 lines of React)

`graph.ts` builds a visual tree (zones → elements → elements running on them while in the same zone), applies filters
(`visibleElements`: system only/hide, neighbours, hidden elements, isolate focus), aggregates edges onto visible
representatives of collapsed containers, and lays out with ELK `layered`:
`elk.hierarchyHandling = INCLUDE_CHILDREN`; edges against the zone declaration order are reversed for layout; layout hints
`after`/`before` become invisible edges; `column` becomes `layerConstraint FIRST/LAST`; spacing scaled by `compact/normal/wide`;
fixed-position west ports for interfaces. `App.tsx` adds zoom/pan/fit (refit after every re-layout, fit area excludes the open
panels), views, display presets (`display.ts`: simple / detailed), colour by kind/C/I/A, attack surface (hop distance from the
internet), search (`/`), details sidebar, findings panel, risks, systems panel (only / hide), access, cross-cutting, ops, legend,
SVG export.

### 1.6 What the prototype does not have

No server (static site, analysis in the browser), no positions in diagnostics (file only), YAML errors only as the first line of
the parser message, no deep links, no tests of the viewer beyond the layout helpers, no accessibility work, no i18n.

## 2. What each Tarol repository gives

### 2.1 Tarol-Net (`CLorat/Tarol-Net`, .NET 11, latest tag `v0.1.0-preview.10`)

A framework for event-sourced DDD. **[verified by reading]** its packages, `docs/architecture/conventions.md`, the Sagas sample
and Tarol-Language's Rentals host.

Usable for Atlas:

* **Conventions** (the bulk of the value): SDK pin (`global.json` 11.0.100, Microsoft.Testing.Platform), `Directory.Build.props`
  (warnings as errors, `AnalysisLevel=latest-recommended`, `AnalysisLevelSecurity=latest-all`, `EnforceCodeStyleInBuild`,
  deterministic, artifacts output, NuGet audit), central package management with transitive pinning, `.editorconfig` +
  `dotnet format --verify-no-changes`, never `NoWarn`, xUnit v3 on MTP + Shouldly, `[Trait("Category","Integration")]`,
  `WebApplication.CreateSlimBuilder` + `UseTestServer` instead of `WebApplicationFactory`, `FakeTimeProvider`, a skill per
  package, CI with SHA-pinned actions and `contents: read`.
* **Tarol.Results / Tarol.Options**: `Result<T>`, `Violation`, `Error.NotFound/...`, `ToHttpStatusCode()`. The API returns
  RFC 9457 problems in the shape of `Tarol.Changes.AspNetCore` (`type`, `status`, `title`, `code`, `detail`, `traceId`), so a
  Tarol-Svelte client reads them unchanged.
* **Patterns**: health endpoints `/health/live` and `/health/ready` (`Tarol.Operations`), opt-in OpenTelemetry when
  `OTEL_EXPORTER_OTLP_ENDPOINT` is set, `TimeProvider` instead of the clock (TKRN001), the `openapi <file>` mode of the Rentals
  host.

Not usable as is:

* `services.AddTarol(...)` and everything hanging off it (changes, queries, persistence, security, operations) needs an
  aggregate store and modules. Atlas has no aggregates: the landscape is read from files and never changed by the app.
* No hosting package: no static file / SPA serving, no `UseSystemd`/`UseWindowsService`, no Dockerfile. Atlas adds these the
  ASP.NET way and lists them in `docs/upstream-suggestions.md`.
* Packages are published only to GitHub Packages (NuGet). That feed needs a token even for public packages, and it is not
  reachable from this build environment **[verified: `curl https://nuget.pkg.github.com/CLorat/index.json` fails]**. Atlas
  therefore builds the few Tarol packages it uses from the pinned Tarol-Net tag into a local feed (`eng/tarol-feed.sh`), the
  approach Tarol-Language's `eng/verify-net.sh` uses too.

### 2.2 Tarol-Svelte (`CLorat/Tarol-Svelte`, Svelte 5, latest `0.1.0-preview.6` on GitHub Packages npm)

**[verified]** `@clorat/tarol-design` resolves from `npm.pkg.github.com` here.

* `@clorat/tarol-design`: tokens (`--t-color-*`, `--t-space-*`, `--t-radius-*`, `--t-text-*`, light/dark through
  `prefers-color-scheme` or `data-theme`, density), `ThemeRoot`, `Button`, `Dialog`, `MenuButton`, `Tabs`, `TextField`,
  `Select`, `Checkbox`, `Spinner`, `Toaster`, message catalogues (`en`, `de`, `translator`, `getMessages`).
* `@clorat/tarol-components`: `AppShell`, `QueryState`, `SearchBox`, `DataTable`, `DetailLayout`.
* `@clorat/tarol-client` / `@clorat/tarol-svelte`: `createClient` (anonymous when `tokens` is left out, ETag cache, problems as
  `Violation` values), `query()` runes.
* `@clorat/tarol-codegen` only translates operations Tarol-Net marks with `x-tarol-kind`; Atlas's endpoints are plain minimal
  APIs, so Atlas hand-writes its `ReadRequest`s and types (small, read-only API).
* Conventions: plain Vite SPA (not SvelteKit, SV-3), hash router written by hand (`apps/docs/src/router.svelte.ts`), strict
  tsconfig (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess` …), flat ESLint config with `strictTypeChecked`,
  prettier (120, single quotes), vitest, Playwright, no literal UI text in components, WCAG 2.2 AA, de and en.
* Missing for Atlas: any graph, diagram or canvas component, a router package, a toolbar/panel/tooltip primitive.

### 2.3 Tarol-Language (`CLorat/Tarol-Language`, Langium 4.4, TypeScript only)

**[verified by reading]** the grammar, `load.ts`, `build.ts`, `docs/language.md`, `docs/decisions.md`, the skill.

* The parser cannot be used from .NET (Langium/Node; no build output, no WASM). Running it on the server would mean a Node
  sidecar, which contradicts "one process, any server".
* Its diagnostics have file and line only, no column and no code.
* No LSP, formatter or TextMate grammar yet (roadmap item 6).
* Principles worth borrowing: braces and keywords, whitespace not significant (D-3), keywords usable as names where the position
  tells them apart, one plain-sentence diagnostic with the fix, deterministic sorted folder loading, AST separated from a plain
  IR the rest reads, "every check has a test that fails on a broken model", an import path from existing sources
  (`tarol import`), dated decisions, a model skill with a "common mistakes → message" table.

## 3. Gaps Atlas fills

| Gap | Where it is filled |
|---|---|
| A landscape language with precise diagnostics (file, line, column, code) | `Tarol.Atlas.Language` (ADR-001) |
| A C# parser, printer (formatter) and YAML importer | same |
| The prototype's analysis in .NET | `Tarol.Atlas.Analysis` |
| A server that serves the SPA and the API from one process, on Linux and Windows, as container or service | `Tarol.Atlas.Server` (ADR-002) |
| Git source (local path or clone/pull), watcher, webhook | `Tarol.Atlas.Server` |
| CLI for CI without the server | `Tarol.Atlas.Cli` |
| Diagram rendering with ELK in Svelte | `ui/` |
| Deep links (Tarol-Svelte has no router) | `ui/src/lib/route.svelte.ts`, after the docs app's hash router |
| Live status (GLPI, Prometheus …) | out of scope; interfaces in `docs/extensions.md` |
| Licence of this repository | open decision for the owner (`PROGRESS.md`); the package files say `UNLICENSED` like Tarol-Language until then |
