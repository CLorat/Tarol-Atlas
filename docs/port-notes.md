# Port notes: prototype → Tarol Atlas

The prototype (`CLorat/Infra-Viewer`, TypeScript) is the functional reference. The analysis engine
(`src/Tarol.Atlas.Analysis`) is a statement-by-statement port of its `resolve.ts`, `check.ts`, `cia.ts`, `risk.ts`,
`access.ts` and `views.ts`; finding codes, messages, order, ratings and risk handling are the same. This page lists every
deliberate difference.

## How parity is checked

* `PrototypeParityTests` loads the example (`examples/webshop-fra1`, which has grown since the port: vendors, a SaaS
  system, one file per app and server) and the prototype's original YAML (`tests/fixtures/prototype-yaml/`) and compares
  the findings, risks and exposure with the prototype's output, frozen in
  `tests/fixtures/prototype-findings.json` (`check --now 2026-12-04` on the prototype: 31 findings, 0 errors, 16 warnings,
  8 info, 7 accepted). The codes of Atlas's own vendor checks are left out of the comparison (the prototype's files name no
  vendors, so its `psp` and `edr-cloud` give `saas-without-vendor`; the test expects exactly those two). A negative test
  removes firewall rule `c-200` and expects the findings to change. **[verified]**
* `RoundTripTests`: the prototype's YAML and its plain conversion, frozen in `tests/fixtures/prototype-atlas/`, give the
  same model file by file. **[verified]**
* `PrototypeTests` is the prototype's `tests/check.test.ts`, one C# test per vitest case (53 of 54;
  the JSON-schema case is replaced, see below). **[verified]**
* `FindingCodeTests` triggers every code the prototype's tests do not, and checks that `docs/language/findings.md` lists
  exactly the codes the tests trigger. **[verified]**
* `ui/src/lib/view/graph.test.ts` is the prototype's `tests/layout.test.ts` (layout hints, system filter, isolate), run on
  `layout.fixture.json`, which `LayoutFixtureTests` keeps equal to a fresh `atlas export` of
  `tests/fixtures/layout/model.atlas`. Breaking the hint edges in `graph.ts` makes it fail. **[verified]**
* `ui/src/lib/view/flows.test.ts`: the firewall-rule CSV is byte-equal to the prototype's
  (`tests/fixtures/prototype-flows.csv`). **[verified]**
* The viewer was compared with the prototype side by side on the example: the network layout is the same picture
  (same ELK options and graph). **[verified]** by screenshots; the e2e suite (`ui/e2e/viewer.spec.ts`, 17 tests) drives
  every feature of the brief on the real server.
* `tests/status.test.ts` belongs to the live status, which is not ported (see below).

## Differences

| Area | Prototype | Tarol Atlas | Why |
|---|---|---|---|
| Source format | YAML | the Atlas DSL (`.atlas`); YAML in the prototype's format is still read | ADR-001: a small language with line/column diagnostics; YAML for migration |
| Finding location | `refs` only | `file`, `line`, `column` added | the editor, CLI (`file:line:col`) and the viewer can jump to the statement |
| Language diagnostics | the JSON schema (ajv) in tests, YAML errors as `invalid-file` | parser and schema diagnostics (`syntax-error`, `unknown-property`, …) become findings with the same location | one list of problems; the prototype's schema test is replaced by "the example loads with 0 errors" |
| Additional codes | – | `missing-icon`, `invalid-aspect`, `syntax-error`, `yaml-syntax`, `unknown-property`, `duplicate-property` are *not rated* like the other model codes | they are about the model, not the landscape |
| Scalar values | numbers and booleans from YAML | all values are text; numbers are parsed where a number is needed | the DSL has no types; `port 443` and `port "443"` mean the same |
| Numeric ids | rejected by the schema (ids are strings) | accepted (`id: 42` is the id `42`) | consequence of the above; the id pattern still applies |
| `meta` values | any JSON | text, lists of text and nested maps | same reason |
| Risk `until` that is not a date | `new Date(...)` → NaN, never expires | counts as expired (`risk-expired`) | an acceptance that cannot be read must not silently last forever |
| Grafana links | trailing `/` of the base URL removed once | all trailing `/` removed | robustness; same result for real URLs |
| YAML end-of-line comments | – (prototype keeps no comments) | `atlas convert` keeps full-line comments, drops end-of-line comments | the YAML library reports no positions for them |
| Live status (`status.ts`: GLPI, Prometheus, Alertmanager; codes `inventory-*`, `monitoring-*`, `alert-firing`, `target-down`, `status-stale`, `profile-count`) | built in | not ported; an extension point (`IStatusProvider`, see [extensions.md](extensions.md)). The codes stay reserved and *not rated*, so a provider can report them unchanged | the brief puts live status out of scope |
| Dates | `new Date()` in the local time zone | `DateOnly` (`--now`, `AnalyzeOptions.Now`), default today (UTC) | deterministic checks and tests |
| JSON | the analysis object as is | camelCase, `null` omitted, source-generated (`AtlasJson`) | Native AOT; same field names as the prototype |
| Views | `serverView` / `systemView` return the analysis with a `view` field | the same (`Views.ServerView`, `Views.SystemView`, `Views.RequiredFlows`, `Views.FlowsCsv`) | – |
| Vendors | – | `vendor` construct (roles `vendor`, `saas-provider`, `hosting`, `support`, `supplier`, `contractor`; contract, `dpa`), `vendor` / `support-by` on systems and elements; codes `saas-without-vendor`, `contract-notice`, `contract-expired`, `vendor-without-dpa` | the owner's request (2026-12): who the landscape depends on outside the company |
| SaaS | an element of kind `saas` | also a system with `hosting saas`; without elements of its own it is drawn and checked as one `saas` element with the system's id | the owner's request: a SaaS is an application, not only a box in the internet |
| `cia-zone` | reported for every element in a low, partner or untrusted zone | not for elements of kind `saas`: they run in the internet by nature; `vendor-without-dpa` checks what protects their data | otherwise every confidential SaaS is a finding nobody can fix |
| File layout | free; the example is one file per topic | still free; the recommended layout is one file per app, server and vendor ([language/layout.md](language/layout.md)), `atlas split` moves a landscape into it, the editor follows it; the example is split | the owner's request: someone reading only the repository finds every app and server by name |
| Unnamed connection ids | `from->to#N`, numbered in load order | the same; the impact analysis compares them as `from->to` (`from->to (2)` for the second), and the parity, CSV and API tests compare them without `#N` and the rows sorted, because splitting the example into more files changed the load order | an added file or connection must not show every later connection as changed |
| Impact of nested values | – (no impact analysis) | a changed nested value is listed per field (`contract.ends`, `cia.c`), not as JSON | readable pull request descriptions |
| Catalogue wording of `component-of-retiring-system`, `link-to-retiring` | "retiring" | "in sunset" until D-22; both codes are dropped from the catalogue since (below) | the owner calls the state Sunset (catalogue D-19) |

## Viewer differences

| Area | Prototype | Tarol Atlas | Why |
|---|---|---|---|
| Data | Vite plugin reads the YAML and runs the analysis in the dev server | `/api/landscape` and `/api/views/{network,systems,servers}` from the server, through `@clorat/tarol-client` (ETags) | ADR-002: the server owns the analysis |
| Reload | Vite HMR on a file change | server-sent events (`/api/events`, `revision`), the viewer reloads the views and keeps zoom, selection and filters | works in production, not only in development |
| Load errors | the dev server's error overlay | an error card with "Try again"; a stale-data banner when the server cannot read the folder; syntax errors are findings with `file:line` | operators see what is wrong without a console |
| Empty start | – | an onboarding card: configure `Atlas:Source:Path`, or load the example (`POST /api/example`, only when `Atlas:ExamplePath` is set) | first run |
| Live status | status dots, GLPI / Prometheus / Alertmanager panels | not shown (no provider); an extension point (see above) | out of scope |
| Framework | React (`src/viewer/*.tsx`) | Svelte 5 (runes) on Tarol-Svelte | ADR-002; the logic files (`graph.ts`, `display.ts`, `theme.ts`) are ported nearly unchanged, the components are rewritten |
| Icons | `lucide-react` `icons`: the whole set in the main bundle | Lucide (`lucide@1.87.0`, ISC): the icons the viewer itself uses are bundled; any other `icon` name in a model loads the full set once, lazily (`lucide-all` chunk: 474 kB, 105.7 kB gzip) | the first paint does not wait for 1 600 unused icons |
| Display settings | `localStorage` key `infra-viewer.display` | `tarol-atlas.display`; the prototype's `live` option is gone | product name; no live status |
| Deep links | `view`, `focus` | `view`, `focus`, `select`, `aspect`, `q`, `exposure` | a link reproduces what one sees |
| Keyboard | `Esc`, `f`, `/` | `/`, `Esc`, `f`, `+`/`-`, `1`/`2`/`3` (views), `a` (attack surface), `c` (checks), `r` (risks), `?` (help), arrows (pan); every box is a focusable button with `aria-label` and `aria-expanded`; panels are labelled regions | accessibility (phase 6) |
| Collapse | double-click | double-click or the `−`/`+` button, which is keyboard-reachable | accessibility |
| Box markup | a box's `<g>` contains its children | a box is a wrapper with a *face* button (its own rectangle and texts) and, next to it, its toggles and children | nested buttons are not accessible (axe `nested-interactive`) |
| Status colours as text | the palette colour | `readable()`: darkened to 4.5:1 where it is text; strokes and fills unchanged | WCAG AA contrast |
| Large diagrams | the same ELK settings at any size, on the main thread (37 s for 500 elements / 2000 connections, the page frozen) | above 600 edges ELK's fast settings and no space for edge labels; ELK in a web worker | the performance target (< 3 s) |
| ELK failure | an error | one retry without port constraints (works around an elkjs 0.12.2 crash in vertical layouts of large graphs), and a note | the picture is more useful than an error |

## The catalogue reports no findings (catalogue D-22, 2026-12-10)

The owner doesn't want findings in the catalogue (`catalogue/`). Its 26 codes are dropped there; the Atlas analysis engine
(`src/Tarol.Atlas.Analysis`) and `atlas check` keep every code of [language/findings.md](language/findings.md) unchanged.
What the catalogue shows instead is in `catalogue/docs/model.md`, D-22.

| Code (catalogue) | Severity there | In the prototype and the Atlas engine | What the catalogue shows instead |
|---|---|---|---|
| `contract-expired` | warning | yes, same code and meaning | the contract's end in the Vendors list |
| `contract-notice` | warning | yes (`NoticeDays` 90, calendar months) | "Give notice by" in the Vendors list |
| `vendor-without-dpa` | warning | yes | the DPA column and filter of the Vendors list |
| `saas-without-vendor` | warning | yes | an external component's vendor (Components) and its system's vendors (Systems) |
| `component-of-retired-system`, `component-of-retiring-system`, `link-to-retired`, `link-to-retiring`, `link-of-decommissioned`, `link-to-removed-interface` | warning / info | no: the catalogue's own, from its lifecycles; the prototype has no lifecycle | the states in the lists, the Sunset tab; D-21 refuses retiring a system with active components |
| `major-out-of-support`, `major-support-ending`, `unknown-major` | warning / info / error | no (the prototype has no frameworks) | the frameworks-by-major list's Support column, filter and sort |
| `unused-database`, `unused-share`, `database-without-engine`, `interface-unused` | warning / info | no | the "needed by" columns and related lists |
| `account-rotation-overdue`, `account-unused`, `shared-account`, `link-with-disabled-account`, `account-kind-mismatch` | warning / info | no (the prototype has no accounts) | the Accounts list: rotation due, used by, state |
| `certificate-expired`, `certificate-expiring`, `certificate-unused` | error / warning / info | no (the prototype has no certificates) | the Certificates list's expiry, coloured, and its "In use" tab |
| `vendor-former` | warning | no | the vendor's state in the Vendors list |

Earlier catalogue docs called all of these "the prototype's codes"; only the first four are. The prototype's live reload
had no counterpart to drop: the catalogue's push existed only for its findings (`landscape.findings-changed`).

## The catalogue's landscape map (ADR-005 M4, 2026-12-11)

The catalogue's map (`catalogue/ui/src/lib/map/`) is its own diagram (O-7 b), built on the prototype viewer's way of drawing
(ELK layered in a web worker, orthogonal routes, wheel zoom and drag pan, SVG export), not a port of it:

| Prototype / Atlas viewer | Catalogue map | Why |
|---|---|---|
| zones, hosts and nested elements as containers | systems as containers with their active components | the catalogue's model has no zones or hosts yet (O-5) |
| an edge ends at an interface (a port) | on the landscape map an arrow ends at the component, the arrows as a list name the links; on a system's page (V2, M5) every link ends at its interface's port | one arrow per pair of boxes keeps the landscape readable; the system context has room for ports |
| impact: what depends on an element | isolate a box with what it needs or what needs it, 1–3 links or all, from the map or a system's page (V3, M5) | the catalogue asks it per component: "what breaks if `erp-db` is down" |
| colour by kind or C, I or A | colour by lifecycle, kind, C, I or A, as a stripe with a legend | the catalogue has lifecycles; a stripe keeps the text readable |
| large-graph switch at 600 edges | at 150 arrows (`LARGE_ARROWS`) | measured in Chromium on nested systems: network simplex 113 ms at 121 arrows, 496 ms at 277, 2.9 s at 429; the fast settings 237 ms at 429 (`docs/adr/005/layout-chromium.txt`) |
| findings and risks on the boxes | none | catalogue D-22 |
| several systems at once: the Systems panel toggles systems into `SystemFilter.only` | a list's filters take several values each (M3): System, Kind, C/I/A …, OR within a filter, AND across; "Show on map" lights the systems of exactly the rows the list shows (tarol-components' `listRows`) | one way to choose for every list, and the map follows the list instead of a filter of its own |

## The catalogue's network (ADR-006 §2.5, 2026-12-12)

The prototype models the network as zones (nested, with trust, VLAN and CIDRs), firewall rules, policies and VPNs; it has no
sites. The catalogue builds it step by step from the questions people ask (P-9), without a rule base, routing or IPAM.

| Prototype | Catalogue | Why |
|---|---|---|
| no site; a site-to-site `vpn` names its gateways and the networks behind them (`site <gateway> { zones; networks }`) | a site (data centre, office, cloud region) and a site connection between two sites (VPN, MPLS, leased line, cloud interconnect) with provider, bandwidth, redundancy and contract; a host is at a site (catalogue D-24) | the operator's and manager's questions ("the VPN is down: what is affected?", "which provider?") are about places and lines; tunnel selectors and crypto (`vpn-not-covered`, `vpn-weak-crypto` …) are firewall configuration, not catalogue |
| a host's place is its zone (`element … { zone dc }`) | a host's site; its segment follows (E-21) | the site answers where; the segment answers trust |
| `zone` with `trust untrusted, partner, low, medium, high, restricted`, `vlan`, `cidrs`, nesting, `microsegmented` | a segment with trust untrusted, DMZ, internal or restricted, VLAN, CIDRs and a site; flat, no microsegmentation (catalogue D-25) | the owner's four levels. Mapping: untrusted → untrusted; partner → a client network (E-21a); low → DMZ; medium, high → internal; restricted → restricted. Nesting and microsegmentation serve the firewall check, which the catalogue doesn't do |
| an element is in one zone (inherited from its parent) | a host sits in one segment; a component's segment is its host's | ADR-006 says "one or more"; the owner's brief says one. One keeps the crossing of a link unambiguous |
| `connection-not-allowed`, `cia-zone`, `encryption-unknown`: findings on a connection crossing zones | the column "Crosses" on Links (into higher trust, lower, same level, inside), a count per segment, a dashed arrow with a badge in the network view | D-22: shown, not reported |
| `vpn … { type point-to-site; gateway; auth; pool <profile> { cidr; zone } }`, `profile` (client devices), `role` (access) | a client network: pool, gateway (site and segment), MFA, trust, the segments and systems it may reach (catalogue D-26) | the owner's "point to site, with grouped client networks": one item per group, no device profiles or roles; what it may reach replaces the roles' `access` |
| `vpn-no-mfa`, `vpn-pool-overlap`: findings | the Remote access list's MFA column and the highest need reached; pools are not compared | D-22: shown, not reported; overlap checks are IPAM, which ADR-006 leaves out |
| an interface's `exposure` (zones it may be reached from); `over-exposed`, `exposure-violation`, `public-not-reachable`, `public-in-trusted-zone` | an interface is reachable from the internet, partners or only inside (catalogue D-27); the Exposed page lists the first two with where they sit | the owner's three levels; no rule base to check them against, and D-22 |
| `Views.RequiredFlows`: flows between endpoints (an element up its `runs-on` chain), zones, addresses (IPs or zone CIDRs), status allowed / missing / denied / unfiltered against the rule base, CSV | the Required openings page: openings between hosts (a component on no host is its own endpoint), segments, the segments' ranges, "through a firewall" yes / no / not known, the trust crossing, the links or the client network as the reason, CSV (catalogue D-28) | no rule base and no IP addresses (ADR-006); the client networks' openings are new (E-21a) |

## The catalogue's continuity (ADR-006 §2.6 E-26, 2026-12-12)

The prototype gives a business `process` an `rto` and an `rpo` (free durations: `4h`, `1d`), and a system takes the
strictest of the processes it serves (`CiaRules`, with its CIA); nothing passes them on to elements, and no finding reads
them. The catalogue has no business processes yet (E-30), so:

| Prototype | Catalogue | Why |
|---|---|---|
| `rto`, `rpo` on a process; a system the strictest of its processes | `recoveryTime`, `recoveryPoint` and a reason on the system itself, set with SetSystemRecoveryObjectives (catalogue D-30) | the system is the catalogue's business item until processes come; then a process's objectives can raise a system's as they do in the prototype |
| a duration as text (`4h`, `90m`) | one of seven steps, 15 min … 1 week | the lists sort, filter and compare them without parsing; an organisation agrees on a few tiers |
| not passed to elements | a component inherits the strictest RTO and RPO of every system that uses it along the links, and a host shows the strictest RTO on it | the owner's question: "a shared database used by a 1-hour system needs 1 hour" (as protection needs, D-11) |
| no finding | none, columns only | catalogue D-22 |
| no maintenance or patch window | a patch window (frequency, weekday, week of the month, days after, start, hours, time zone) and a host's window; what goes down in it, the next coming, one window for all of a system's hosts (catalogue D-32) | the owner's second continuity step; the prototype has no operations data (E-27) |

## The catalogue's identity (ADR-006 §2.6, 2026-12-12)

| Prototype | Catalogue | Why |
|---|---|---|
| an identity provider is an element of kind `directory`, and signing in a flow of kind `auth` ("identity provider, LDAP, OIDC") | an identity provider is its own item: kind (Active Directory, Entra ID, other IdP, an application's own user store), product, domain, site or cloud, MFA, the providers it takes users from and trusts (catalogue D-29) | the owner's P-10: how people sign in to an application, and what fails with a provider, are questions of their own; a component of kind `directory` would have no MFA, federation or kind of store |
| an `auth` flow from an element to its identity provider; no users | a system's sign-ins: provider, users (staff, customers, partners), protocol, SSO, MFA, provisioning (catalogue D-31) | the prototype's flows are machine to machine; who signs in, and whether with a second factor, is the owner's question |
| no accounts; a point-to-site VPN's `auth` lists its methods (MFA among them) and names no identity provider | an account names its identity provider (it was a directory's name as text, D-15), a client network the provider its clients sign in with (catalogue D-33) | "all service accounts in AD corp" and "what breaks if Entra is down" need a reference, not a text |

## The catalogue's environments (ADR-006 §2.6 E-28, 2026-12-12)

The prototype has no environment: a landscape file describes one landscape, and a test landscape would be another folder.

| Prototype | Catalogue | Why |
|---|---|---|
| none; another landscape per environment | a required label per system: production, QA/test, development (catalogue D-34); a test copy is a system of its own | the owner's "a label if the system is prod, qa/test, dev": one catalogue answers "only production" and shows a test system reaching into production |
| — | the environment as a column and filter on Systems, Components, Hosts and Links, and a choice on the map and the network view | "show me only production" everywhere |
| — | a link between environments is marked on Links, not reported | catalogue D-22 |

## The catalogue's data (ADR-006 §2.6 E-25, 2026-12-12)

The prototype says which data classes travel over a connection (`data` on a connection, a free list) and nothing about what
an element holds.

| Prototype | Catalogue | Why |
|---|---|---|
| `data` on a connection: free names of what travels | a system's data: a classification, special categories (an enum) and compliance regimes (catalogue D-35, D-36); what a component holds is carried along the links by their kind (what it reads, what is written to it) | the owner's questions are about what a system holds and under which regime; the link's kind already says which way data goes, so nobody keeps a second list per link in step |
| no classification, no regimes | `DataClassification` and `ComplianceRegime` items | the owner's "data sensitivity, special compliance data" |
| — | "Data suggests" where the confidentiality is lower than the data, "Personal data outside production" | shown, not reported (catalogue D-22) |
| no retention | a retention per system and data category: months or until the purpose ends, basis, deletion (catalogue D-37); the Retention page and its CSV | the owner's "special compliance data with data retention"; the record of processing activities |
| an element of kind `firewall`, `switch`, `router`, `vpn`, `gateway` (`network/<id>.atlas`), `redundancy active-passive / active-active / cluster`, `rule … device fw-core` | a network device (firewall, core or access switch) with its HA group (active/passive, active/active, cluster, stack); a firewall separates segments, and the required openings name the firewall or pair a flow passes (catalogue D-38, D-39) | the HA pair is an item of its own because openings and connections name it; no rule base, so a firewall is named by the segments it separates, not by its rules |
| `runs-on` chains (a VM on a host, a host on a switch?) and the impact walk over connections (`Impact.cs`) | a device connection between network devices and a host's switch; "what loses connectivity if a device fails" walks devices to hosts, components and systems (catalogue D-40) | the catalogue keeps network wiring apart from application links; the walk is a column per device, not a finding |
| no wireless networks | a wireless network (SSID): purpose, security (enterprise through an identity provider, a shared password, or open with a captive portal), the segment its clients drop into, the sites it is broadcast at, its controller, and what it may reach like a client network (catalogue D-41) | the owner's "add wireless like your proposal"; no access points, no RF planning; a shared password or an open network is a column, never a finding |

## "What is affected?" (catalogue D-46, ADR-006 E-1, 2026-12-13)

| Prototype | Catalogue | Why |
|---|---|---|
| impact on the map: isolate an element with what depends on it | a page of its own from any item (host, site, line, segment, client network, identity provider, framework major, patch window, system, component, a list's rows): every affected system with how, RTO, C/I/A and owner, the most critical first, a sentence, the chain on a small map, copy and share | the owner's "answer in a minute": the question comes from an item, and the answer goes into a ticket or a chat |

## Typed links and notes (catalogue D-47, ADR-006 E-3, E-5, 2026-12-13)

| Prototype | Catalogue | Why |
|---|---|---|
| `meta` with free keys on any element (`runbook: …`, `docs: …`) | typed links (runbook, monitoring dashboard, logs, ticket queue, repository, documentation, other) on systems and components, as buttons | a type puts the runbook first and lets the impact page offer it |
| comments in the source file | notes pinned to any item, with author and date, on its page, in lists and on the map | the catalogue has no source file; a note is for the next person who looks |

## The catalogue's teams (ADR-006 P-4, 2026-12-13)

| Prototype | Catalogue | Why |
|---|---|---|
| `owner` as text on elements, systems and vendors | an owner team on every owned item, teams with their contact and on-call, people as members (catalogue D-42, D-43) | the owner's P-4 ("teams, with people as members"); "whom do I call?" needs the team's contact, not a name |
| no owner's view; the start page is the landscape | My landscape as the start page: the signed-in person's teams, what they own, the changes by others, what comes due for their teams (the Due inbox, D-51) (catalogue D-45) | ADR-006 E-10 and P-1: owners and operations are the main users |

## The catalogue's subsystems (ADR-006 E-34, 2026-12-13)

The prototype has no layer between a system and its elements.

| Prototype | Catalogue | Why |
|---|---|---|
| none: a system's elements are one flat set | a subsystem is its own item in a system (catalogue D-66); a component belongs to at most one, or to the system's core, "(core)" (D-67) | the owner's "a bit like a bounded context, basically a layer down" |

## The catalogue's devices (ADR-006 E-33, P-13, 2026-12-13)

| Prototype | Catalogue | Why |
|---|---|---|
| an element of kind `printer`, `scanner` or `device` (`devices/<id>.atlas`), a group written into its name ("Label printers (Zebra ×12)"); client device profiles with a `count` | a device (catalogue D-62): kind (PLC, HMI, sensor or logger, drive, camera, badge reader, printer, IoT, other), a quantity (1 or a group), firmware as a framework major, system, site with floor or room, segment, patch window, owner team | the owner's "devices: a hybrid of components and hosts"; OT and IoT grouped, printers one by one |
| a connection between any two elements | a link starts or ends at a component or a device; an interface is offered by either (catalogue D-63) | the language has no reference to one of two aggregates: the ends' ids beside typed references (upstream Tarol-Language 16) |
| client device profiles (laptops, desktops, phones) with controls and baselines (`access.atlas`) | not ported: a device here is a talking machine, not a user's client | not asked for |

## The catalogue's spreadsheet import (ADR-006 E-17, 2026-12-13)

The prototype reads its landscape from YAML files and has no import.

| Prototype | Catalogue | Why |
|---|---|---|
| none: items are written in YAML | a CSV file or an Excel workbook (.xlsx) of one kind (people, teams, systems, components, hosts) is mapped, matched by name, previewed line by line and applied as the person's own edits (catalogue D-70 … D-73) | the owner's "spreadsheet import early" (ADR-006 P-7): real landscapes start in Excel |

## Backups, DR site and redundancy (catalogue D-48, ADR-006 E-26, 2026-12-13)

| Prototype | Catalogue | Why |
|---|---|---|
| no backups; a process's `rto`/`rpo` only | backups of a system or a component (what, where, how often, how long, last restore test), a system's DR site with its standby, its redundancy; gaps as columns against RTO and RPO | the rest of continuity the owner asked for; columns, not findings (D-22) |

## Operations (catalogue D-49, ADR-006 E-27, 2026-12-13)

| Prototype | Catalogue | Why |
|---|---|---|
| no operations data beyond an owner | per system: monitoring tool and link, central logging, SIEM, the team alerts go to, support hours, the teams that patch OS, middleware and application; "live, not monitored" and "RTO under 4 h, business-hours support" as columns | operations the owner asked for; columns, not findings (D-22) |
