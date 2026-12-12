# ADR-005: One app — the catalogue's structure with Atlas's look

* Status: **accepted** (2026-12-11). Proposed 2026-12-10; the owner decided O-1, O-2, O-7 and O-9 on 2026-12-11 (§7); the
  rest follow the recommendation until the owner says otherwise.
* Asked by the owner (2026-12-10): one app with the catalogue's structure, Atlas's colours and look, better graph views
  than the catalogue's, and better filtering than the catalogue's lists.
* Builds on: ADR-002 (architecture), ADR-003 (editing), ADR-004 (test deployment), catalogue D-22 (no findings).

## Context

There are two apps in this repository today **[verified by reading]**:

| | **Atlas** (`src/`, `ui/`, `editors/`) | **Catalogue** (`catalogue/`) |
|---|---|---|
| Source of truth | `.atlas` files in a git repository (ADR-001); YAML of the prototype is read | an event store; every change is a command with actor and time |
| Model | zones, hosts, VMs, elements, interfaces, connections, firewall rules, systems, business processes, roles, profiles, VPN, aspects, vendors, risks | systems, components, interfaces, links, frameworks and majors, accounts, certificates, vendors (`catalogue/docs/model.md`) |
| Code | hand-written: parser, resolver, analysis engine (a port of the prototype), server, CLI, viewer | generated from the Tarol model (`model/*.tarol`) into Tarol-Net and Tarol-Svelte; a small hand-written host and app |
| Checks | ~80 finding codes, risk register, impact analysis (`docs/language/findings.md`) | none since D-22; guards refuse invalid changes |
| Editing | edit sessions on a git branch, pull requests (ADR-003), a CodeMirror editor, a VS Code extension (`editors/vscode`) | the model's command forms, history per item |
| UI | one canvas (ELK in a web worker), panels, sidebar, keyboard, dense look | tarol-components' ScreenApp: menu, lists, generated details, a system map and a per-system connections diagram |
| Test site | `atlas.lorat.eu` | `catalogue.atlas.lorat.eu` |

![The systems view of Atlas (left) and the catalogue's system map (right)](005/map-side-by-side.png)

![Vendors: Atlas's panel over the network view (left), the catalogue's list (right)](005/vendors-side-by-side.png)

![Atlas's network view (left), the catalogue's system page (right)](005/detail-side-by-side.png)

## Decision (proposed)

### 1. The one app is the catalogue

The one app is built on the catalogue: the Tarol model is the structure, the code is generated, and every change is an
event. It keeps the name **Tarol Atlas**.

**What moves over from Atlas**
* The look: colours and typography as tokens (§2), and the palettes for kinds and protection needs.
* What the viewer does with a graph (§3): zoom and pan, levels of detail, collapsing, showing one system only, isolating a
  selection, colouring by C/I/A, search that dims the rest, SVG export, the keyboard. The diagrams are rebuilt on the
  catalogue's data; the logic that ports nearly unchanged is `graph.ts`'s layout preparation, `display.ts`, `contrast.ts`
  and the ELK engine seam (`elk-engine.ts`).
* Vendors and SaaS already exist in the catalogue (D-17); the viewer's vendors panel is not needed.

**What is dropped**
* The viewer's findings, checks and risk panels (D-22: no findings).
* Git as the store, edit sessions and pull requests (ADR-003). The catalogue records every change as an event, with its
  history; a change is a command, not a commit.
* The Atlas server as an app (it stays only if §7 O-1 or O-3 keep a part of it).

**What is open for the owner (§7):** the `.atlas` language and git as an import, the CLI, the analysis engine, the editor
extension, and the parts of the landscape the catalogue doesn't model yet (zones, hosts, firewall rules, access, VPN).

### 2. The look: Atlas's tokens on top of tarol-design

No fork of tarol-design or tarol-components. The app sets tokens on its `ThemeRoot`, in one stylesheet
(`catalogue/ui/src/atlas-theme.css`), plus app palettes for what tarol-design has no token for. Contrast against white
was computed with the WCAG formula **[verified]**:

| tarol-design token | tarol-design today | Atlas value | Contrast | Note |
|---|---|---|---|---|
| `--t-color-fg` | `#16181d` | `#0f172a` (slate 900) | 17.9:1 | |
| `--t-color-fg-muted` | `#4f5563` | `#5b6577` | 5.9:1 (5.6:1 on `#f8fafc`) | |
| `--t-color-bg` | `#ffffff` | `#ffffff` (panels) | | unchanged |
| `--t-color-bg-subtle` | `#f6f7f9` | `#f8fafc` (canvas, page) | | |
| `--t-color-bg-muted` | `#eceef2` | `#f1f5f9` (hover, code) | | |
| `--t-color-border` | `#d4d8e0` | `#e2e8f0` | | decorative lines only |
| `--t-color-border-strong` | `#7b8291` | **kept** | 3.9:1 | Atlas's `#cbd5e1` is 1.5:1, below WCAG 1.4.11's 3:1 for input borders |
| `--t-color-accent`, `--t-color-focus` | `#2753d6` | `#1d4ed8` | 6.7:1 | |
| `--t-color-accent-hover` | `#1f43b0` | `#1e40af` | | |
| `--t-color-danger` | `#c0272d` | `#dc2626` | 4.8:1 | |
| `--t-color-warning` | `#8a5a00` | `#b45309` (amber 700) | 5.0:1 | Atlas's amber `#d97706` is 3.2:1: a fill, not text |
| `--t-color-success` | `#17733a` | `#15803d` | 5.0:1 | |
| `--t-font-sans` | system stack | the same | | Atlas already uses tarol-design's |
| `--t-text-md` | `1rem` | `0.875rem` | | Atlas is denser (13 px on the canvas, 14 px in panels) |
| `--t-text-sm` | `0.875rem` | `0.8125rem` | | |
| `--t-text-lg`, `--t-text-xl` | `1.125rem`, `1.375rem` | `1rem`, `1.25rem` | | headings scaled with the body |
| density | `1` | `data-density="compact"` (0.75) | | |
| `--t-radius-3` | `0.5rem` | `0.5rem` | | unchanged (Atlas's 8 px groups) |
| theme | auto (light and dark) | `light` | | Atlas forces light; dark values are open (O-6) |

App palettes, not tarol-design tokens, because they are the landscape's vocabulary:
* `--atlas-cia-normal: #15803d`, `--atlas-cia-high: #b45309`, `--atlas-cia-very-high: #dc2626`: the C/I/A chip fills
  (built in M1). Atlas's `#16a34a` and `#d97706` carry white letters at only 3.3:1 and 3.2:1, so the chips take the 700
  shades (5.0:1); "+" and "++" mark high and very high, so the level reads without colour too.
* `KIND_COLOR`, `CONNECTION_COLORS`/`CONNECTION_DASH` and `TRUST_STYLE` from `ui/src/lib/view/theme.ts`, mapped to the
  catalogue's component kinds and link kinds.

A component that tarol-components draws differently from Atlas (the segmented button groups of Atlas's toolbar, for
example) is not restyled in the app. It goes into `docs/upstream-suggestions.md` as a variant request.

### 3. Graph views

**What the catalogue's views lack compared with Atlas's viewer [verified by reading the code and screenshots]:**

| | Atlas viewer | Catalogue map (`SystemMap`, tarol-components `Graph`) | Catalogue connections (`ConnectionsDiagram`, `connections.ts`) |
|---|---|---|---|
| Layout | ELK layered, nested containers (zones, hosts, systems), ports, orthogonal routes, in a web worker | own layered layout of flat boxes, one per system; no containers, no ports | fixed columns (callers, system, callees), own lanes |
| Zoom and pan | wheel, drag, `+`/`-`, fit, arrows | buttons (zoom out, zoom in, fit) and scrolling | none |
| System filter | "only" and hide per system | none | one system by construction |
| Isolate | a selection shows only it and its neighbours | none | none |
| Levels of detail | zones / hosts / all; overview / all; collapse a box (`+9`) | systems only | components of one system |
| Colour by | kind, or C, I or A | lifecycle only | kind |
| Search on the graph | matches marked, the rest dimmed | header search opens a page | none |
| Export | SVG | none | none |
| Accessibility | every box a button, panels labelled, axe clean | boxes are links, arrows as a list | arrows as a list per component |

**Proposed views:**
* **V1 Landscape map** (replaces `#/map`): systems as containers with their components inside, collapsible. A collapsed
  system shows its count and merges its arrows. Controls: show only or hide systems, colour by lifecycle, kind, C, I or A,
  isolate the selection (and n hops), search that dims, zoom and pan, fit, SVG export, the arrows as a list.
* **V2 System context** (replaces `ConnectionsDiagram`): one system, its components and interfaces (ports), and the
  components of other systems that reach it or that it reaches, on the same engine as V1.
* **V3 Dependencies of a component**: what it needs and what needs it, transitively, with a hop limit. This is the
  impact question ("what breaks if `crm-db` is down?"), and it uses the same inheritance paths as D-11.
* Later, once the model has them (O-5): a network view (zones, hosts) and a servers view (firewall rules).

**Layout engine, measured.** Node 22 (V8, the engine Chromium uses), minimum of 7 runs after 2 warm-ups, on the seed
(8 systems, 29 components, 28 links) and on a generated landscape (40 systems, 300 components, 442 links, 70 % inside a
system, fixed seed). Script: [005/layout-bench.mjs](005/layout-bench.mjs); it reads `catalogue/seed/example-landscape.json` and generates the rest
**[verified]**:

| Engine | Size (gzip / brotli) | Seed | 300 components | Containers and ports |
|---|---|---|---|---|
| tarol-components `graphLayout`, systems only (today's map) | 3.9 / 3.5 kB (+3.8 / 3.3 kB `Graph.svelte`) | 0.1 ms | 1.8 ms | no |
| `graphLayout`, components flat | the same | 0.3 ms | 14.8 ms, 2086 crossings | no |
| **elkjs 0.12.2** layered, nested, network simplex (Atlas's default) | worker 465.2 / 345.7 kB, api 2.9 / 2.5 kB | 34.0 ms | 6481 ms | yes |
| **elkjs** layered, nested, fast settings (Atlas above 600 edges) | the same | 25.9 ms | **257 ms** | yes |
| dagre 1.1.5, compound | 28.2 / 24.5 kB | 33.6 ms | 5296 ms | containers, no ports |

**Proposal: ELK in a web worker**, loaded only on the graph routes (the lists don't pay for it), with Atlas's switch to
the fast settings above a size threshold. The threshold has to be lower than Atlas's 600 edges, because nested systems cost
more than Atlas's zones: about 150 edges, to be measured in Chromium in step M4. ELK is the only measured engine that does
containers *and* ports, and Atlas's port of it is already tested against the prototype (`LayoutFixtureTests`). The
worker's 346 kB brotli is the price; it is cached and lazy. The own layout stays for small graphs that need no containers
(a related list's mini-map).

*Measured in M4, in Chromium* (the app's `toElk` on generated landscapes, `elk.bundled` in the page, minimum of 5 runs;
[005/layout-chromium.txt](005/layout-chromium.txt), `BENCH=1 pnpm e2e layout-bench` in `catalogue/ui`) **[verified]**:
network simplex 42 ms at 39 arrows, 114 ms at 121, 496 ms at 277, 2893 ms at 429; the fast settings 32, 67, 139 and 237 ms.
The threshold stays at **150 arrows**. The seed's first layout in the app's worker, cold, is 323 ms.

**Where it belongs.** tarol-components' `Graph` draws flat boxes and has its own layout (upstream suggestion Svelte 12:
"Graph nodes have no ports"). The app needs compound nodes, ports, a pluggable layout engine (`layout: (graph) =>
Promise<placed>`), wheel zoom and drag pan, dim/highlight and SVG export. Two options (O-7):
* **(a) Recommended: extend `Graph` in Tarol-Svelte** (compound nodes, ports, an engine seam, the interaction), and keep
  ELK out of Tarol-Svelte's dependencies: the app passes the engine. The app builds V1–V3 on it.
* (b) Port Atlas's `Canvas.svelte` into the app as its own diagram component. This is faster, but it forks a framework
  component, which the rules forbid unless the owner decides that the landscape diagram is domain UI rather than a
  framework gap.

### 4. Filtering

**What is wrong today [verified by reading the code and the screenshots]:**
* A filter is one value or "All" (`ListFilter`): "Database *or* File share" is impossible.
* The filters are a block of dropdowns: Components has 10 of them in two rows above the table. They show no counts, so a
  choice can empty the list without warning.
* The active filters aren't summarised: you have to scan every box to see what is chosen.
* The state is not in the URL (`LandscapeList` binds no `chosen`): it is lost on navigation and reload, and it can't be
  shared as a link.
* There are two searches: the list's text search and the header's Find.
* Tabs are fixed in the model (sunset, firewall rules, in use); a person can't save their own.
* The map has no filters, and nothing carries over from a list to the map.

**Proposal:**
1. **Facet chips with counts**: one chip per facet ("Kind", "C", "System" …). Its popover lists the values with their
   counts under the other active filters, and several values can be chosen (OR within a facet, AND across facets). The
   active values are a row of removable chips with "Clear all".
2. **One query bar**: `kind:database,share c:very-high system:ERP "nightly"`. It completes facet keys and values, and it
   syncs both ways with the chips. Free text searches the row's columns as today.
3. **The state in the URL**: `#/components?kind=Database,FileShare&c=VeryHigh&q=nightly&sort=name`, so a view is a link.
   (Built in M2 before the hash, `?list=components&kind=Database#/components`; M3 writes several values as repeated keys,
   `kind=Database&kind=Share`, not a comma list: an owner's or a system's name may hold a comma.)
   *Built in M2 before the hash instead* (`?list=components&kind=Database&q=nightly#/components`): ScreenApp's router reads
   the whole hash as the route's path, so a query there matches no route [verified by reading] (Tarol-Svelte suggestion 24).
4. **Saved views**: a name for a query, sort and tab. At first per browser (`localStorage`); shared views are a
   `SavedView` aggregate in the model (owner, a person's or the team's), so they get history and roles like everything
   else (O-8).
5. **Carry-over to the map**: "Show on map" opens V1 with the same query. Matching components are highlighted, the rest
   dimmed, and "only matching" hides the rest. The map's filter panel uses the same facets.

**What tarol-components can do today:** `ListScreen` with single-value filters, tabs, a text search, sort and CSV, rows
in memory or a server list; `chosen`, `search`, `sort` and `tab` are bindable, so the app can put them in the URL itself
(item 3) without a framework change. **What needs Tarol-Svelte** (written into `docs/upstream-suggestions.md` when step M2
starts, never worked around in the app): multi-value filters (`chosen: string[]`, and a server list sending repeated keys,
which Tarol-Svelte 03 already does for array queries), counts per value, the chip and popover UI, a query-bar component with
completion, and a URL-state helper for `ScreenApp` routes. Saved views per browser are the app's; shared ones are the model.

### 5. Migration in small steps

Each step is one PR. CI and the test site deploy after every merge, and every step leaves a working app.

| Step | What | Depends on | Test site, URLs, images |
|---|---|---|---|
| M1 | Atlas's tokens and palettes in the catalogue (§2); screenshots retaken | – | `catalogue.atlas.lorat.eu` looks like Atlas; nothing else changes |
| M2 | List state in the URL; "Show on map" highlights a list's rows on today's map; upstream suggestions for §4 and §3 written | – | new hash query parameters; old links still work |
| M3 | Facet chips with counts, the query bar, multi-value filters (**done**, on tarol-svelte 0.1.0-preview.25) | Tarol-Svelte release with §4's items | – |
| M4 | V1 landscape map on ELK in a worker (systems as containers), isolate, show only, colour by: the app's own diagram component (O-7 b) | – | `#/map` changes; the worker chunk is added; the Chromium layout time is measured on the seed and on 300 components |
| M5 | V2 system context and V3 dependencies on the same engine; `connections.ts` deleted | M4 | – |
| M6 | Saved views per browser; shared views as a model aggregate if O-8 says so (**done**: per browser, in localStorage) | M3 | – |
| M7 | One site: `atlas.lorat.eu` serves the catalogue image; `catalogue.atlas.lorat.eu` redirects there (Caddy `redir`, permanent); the Atlas server moves to `legacy.atlas.lorat.eu` or is stopped (O-1) | M1–M5; a DNS record for `legacy.atlas.lorat.eu` (owner) | `deploy/staging/compose.yml` and `Caddyfile` change, the deploy health check follows the new names; the image is renamed (`ghcr.io/clorat/tarol-atlas` for the catalogue, the old one as `tarol-atlas-legacy`) or kept (O-10) |
| M8 | **Dropped** (O-2). Was: optional, if O-2 says so: import `.atlas` (a folder or git) into the catalogue as commands: `atlas export` → the seed's JSON format → `LandscapeSeed`'s commands, one way | O-2 | – |
| M9 | **Not planned** (O-1: legacy kept). Was: optional, if O-1 says so: delete `src/`, `ui/`, `editors/`, the root `Dockerfile` and their CI jobs | M7, M8 | the `container` and `e2e` jobs go; `publish` pushes one image |

The catalogue stays in `catalogue/` until M9. Moving it to the root is a pure rename PR afterwards, if wanted.

## 6. Consequences

* One structure (the model) and one way to change the landscape (commands with history); the visible product is Atlas's
  look on it.
* The test site keeps working throughout. Until O-9 is decided, it still starts from the seed on every deploy (ADR-004).
* Two framework releases come before the full result (Tarol-Svelte for filtering and the graph). M1, M2 and M7 don't wait
  for them.
* Until O-5, the landscape loses the network, servers, access and attack-surface views that Atlas has, unless the Atlas
  server stays as legacy.

## 7. Decisions

Decided by the owner (2026-12-11):
* **O-1: keep Atlas as legacy.** The Atlas server and viewer stay, at `legacy.atlas.lorat.eu` from M7 on.
* **O-2: drop** the `.atlas` import: M8 is not built. The language, the CLI (O-3), the analysis engine (O-4) and the VS Code
  extension (O-11) stay only inside the legacy app, unchanged; nothing of them moves to the catalogue.
* **O-7: (b), the app's own diagram component**: "it is custom to this app". The landscape diagram is domain UI, not a
  framework gap; tarol-components' `Graph` stays as it is and keeps serving small graphs. No upstream request for §3.
* **O-9: in memory** for now: "we are only prototyping". M7 does not wait for persistence.

Following the recommendation until the owner says otherwise: O-5 networks as a later model milestone, O-6 light only, O-8
saved views per browser, O-10 the image renamed at M7. M9 (deleting `src/`, `ui/`) is not planned while Atlas is the legacy
app.

The options as proposed:

| # | Question | Options | Recommendation |
|---|---|---|---|
| O-1 | The Atlas app (server, viewer) | keep as `legacy.atlas.lorat.eu` until O-5 is done / stop at M7 / keep it for good | keep it as legacy until the catalogue models networks, then delete (M9) |
| O-2 | The `.atlas` language and git as a source | one-way import into the catalogue (M8) / drop / keep it as the store (against §1) | one-way import, so existing landscapes come over; no write-back |
| O-3 | The CLI (`atlas check`, `split`, `convert`, `export`) | keep it for the import / drop | keep `export` (and `convert` for prototype YAML) as long as O-2's import exists; drop `check` and `split` |
| O-4 | The analysis engine, now that findings are gone | drop / keep parts as views (required firewall rules, attack surface, CIA inheritance, impact) / keep it whole for the CLI | drop it as a checker; port the firewall-rule derivation and the attack surface into the model as lists when O-5 adds networks |
| O-5 | Zones, hosts, VMs, firewall rules, access, VPN in the catalogue | the next model milestone / not needed | the next model milestone after M5, one aggregate family per PR, like D-15 … D-18 |
| O-6 | Dark mode | light only like Atlas / Atlas's colours for dark as well | light only at first |
| O-7 | Where the graph is built | (a) extend tarol-components' `Graph` / (b) the app's own canvas | (a) |
| O-8 | Saved views | per browser only / shared, as a `SavedView` aggregate | per browser first, shared later |
| O-9 | Persistence before it is the one app | in memory (as now) / PostgreSQL (Tarol's Npgsql store) on the VM | PostgreSQL before M7; a site whose data vanishes on every deploy can't replace Atlas |
| O-10 | Image and repository names | rename the catalogue image to `tarol-atlas` / keep both names | rename at M7 |
| O-11 | The VS Code extension (`editors/vscode`, `.atlas` syntax) | drop with the language / keep while O-2's import exists | drop at M9 |
