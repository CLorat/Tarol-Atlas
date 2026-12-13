# Upstream suggestions

What Atlas needed from Tarol-Net and Tarol-Svelte and did not find. Each item says what Atlas did instead; none of it is worked
around inside the frameworks.

## Tarol-Net

1. **`Tarol.Results` shadows ASP.NET Core's `Results`.** Any code in a namespace below `Tarol` that references the
   `Tarol.Results` package and writes `Results.Ok()` gets CS0234/CS0118, because C# finds the namespace `Tarol.Results`
   before the class `Microsoft.AspNetCore.Http.Results`. Atlas (`Tarol.Atlas.*`) uses `TypedResults` instead. Suggestion:
   mention it in the package README and skill, or offer an analyzer code fix; renaming the namespace is a breaking change.
2. **Hosting without aggregates.** Atlas is a read-only, file-backed web app; `AddTarol` assumes an event store. Helpers that
   would be useful on their own: static files with SPA fallback, `UseSystemd`/`UseWindowsService` wiring, `/health/live` +
   `/health/ready` without `TarolBuilder` (ADR-002).
3. **Problem details for non-change endpoints.** Tarol.Changes.AspNetCore writes RFC 9457 problems with `code` and `traceId`
   only for change endpoints. Atlas writes the same shape by hand (`Api/Problem.cs`); a public `TarolProblem` result type
   would keep all Tarol apps consistent.
4. **ETag helpers for read endpoints.** Atlas computes ETags per snapshot revision and query (`AtlasApi.Cached`); a small
   helper for read models would fit next to the change endpoints' concurrency tokens.
5. **Application events to the UI without an event store** (milestone 2, ADR-003 §2). `Tarol.Messaging.SignalR` pushes only
   contracts forwarded from the outbox of an event-store commit over a transport; an app without a store cannot announce
   "edit applied in session X" to its users. Requested in parallel; the full prompt is
   [upstream/tarol-app-events.md](upstream/tarol-app-events.md) (backend-defined typed events, an injectable publisher, keyed
   topics with per-key authorization, `x-tarol-topics`, a Svelte keyed subscribe). **Delivered** in 0.1.0-preview.12
   (`AddUiEvents`, `Keyed`, `Presence`, `ITopicKeyAuthorizer`; `@clorat/tarol-client/push`): Atlas's edit sessions use it
   (`Drafts/DraftEvents.cs`, `ui/src/lib/drafts.ts`) and their own server-sent events are gone. What is still missing:
   * **Presence on the server.** The hub's presence is only a topic; the server cannot ask who is in a key
     (`UiPresenceTracker` is internal). Atlas listed it in `GET /api/drafts` (`present`); now the sessions panel subscribes to
     the presence of every listed session. A read API (`IUiPresence.Current(topic, key, tenant)`) would let a list endpoint
     answer it in one request.
   * **Anonymous subscribers.** The hub is `[Authorize]` and every rule needs an authenticated user. Atlas without an identity
     provider is read-only for everyone, and its landscape-reloaded event (`/api/events`) has to reach those anonymous
     viewers, so it stays a server-sent event stream. A rule that allows anonymous subscribers to a topic (for an app that
     configures no authentication) would let it move too.
   * **The Kernel analyzer comes with it.** Referencing Tarol.Messaging.SignalR brings Tarol.Kernel's analyzers (TKRN001 on
     `DateTime.UtcNow`) into the app; Atlas fixed its two places (a `TimeProvider`), which was right, but a README line
     saying so would avoid the surprise.
6. **Token claims for display names.** Zitadel's JWT access tokens carry `sub` and the roles but no `name`/`email`; an app
   that records who changed something must call userinfo. Atlas does it once per user with a ten-minute cache
   (`Auth/UserInfo.cs`, on `JwtBearerEvents.OnTokenValidated`). If `Tarol.Security.Zitadel` resolves the user's display
   name, Atlas would use that instead.
7. **An optional enum in a list row makes the enum nullable everywhere.** A generated list row writes an optional enum
   column as C# `T?` (`ProtectionNeed? Confidentiality`), and ASP.NET's OpenAPI adds `null` to the shared enum component
   (`ProtectionNeed: { enum: [Normal, High, VeryHigh, null] }`). tarol-codegen then types every `ProtectionNeed` as
   `… | null`, also the required ones (a system's needs), so the catalogue's `Record<ProtectionNeed, number>` and every
   lookup stop compiling [verified] (0.1.0-preview.19: the catalogue's Components list with `confidentiality` as a column).
   `Authentication`, `Credential` and `Transport` already carry the `null` the same way (the Links and Accounts rows),
   unnoticed because nothing keys a record by them. Views don't: `Option<T>` is written in place as `oneOf: [{type: null},
   {$ref: T}]` (`OpenApiEmitter.cs`, `Optional`). Suggestion: the same for a `Nullable<TEnum>` property (in place, the
   component left as it is). The catalogue reads each component's details for its own needs meanwhile (`load.ts`), instead
   of the Components list's columns. **Done** in Tarol-Net 0.1.0-preview.20: the enum components have no `null` any more
   (`Authentication`, `Credential`, `Transport` lost it in the catalogue's OpenAPI document), an optional enum column is
   `oneOf: [null, $ref]` in place; the Components list carries the own needs and the browser no longer reads 29 component
   details per reload [verified].
8. **Rollup and copied columns are optional in a row's schema; a rollup's condition column is public.** A rollup column
   (`count … as components`, `collect … as accounts`) is not in the row schema's `required`, so tarol-codegen types it
   `components?: number` and the catalogue writes `?? 0` / `?? []` for a value the server always sends (as Net 05 item 2
   for copies). The condition a rollup counts by is a generated Bool column of the counted list (`systemsComponentsWhere`
   in `ComponentsRow`), and it is a required member of that row's schema, so every hand-written row (the unit tests'
   fixtures) has to fill it [verified] (0.1.0-preview.20). Suggestion: rollups required like the row's own columns; the
   condition columns left out of the HTTP row (they serve only the projection's `Where`).
   **Still open** in 0.1.0-preview.21: `SystemsRow.components` and `CertificatesRow.accounts` are not required, and
   `ComponentsRow` still has `systemsComponentsWhere` and `vendorsMakesComponentsWhere` [verified] (`ui/openapi.json`).
9. **A sign-in for development and a locked test site.** An app generated without an identity provider needs someone
   signed in to run at all. The catalogue writes it by hand (`catalogue/net/Landscape.Host/DevelopmentSignIn.cs`,
   `CatalogueSignIn.cs`): in Development every request is a configured user whose roles a header may change; on the test
   site (ADR-004) the environment `Staging` signs in one fixed user from configuration, ignores the header and refuses to
   start without that user, behind a proxy that asks for a password. Every Tarol app without an IdP writes the same thing,
   and a copy that keeps the role header outside Development is a hole. Suggestion: a scheme in `Tarol.Security`
   (`AddFixedUser(o => …)`) with the header allowed only in Development and a start-up check in any other environment.
   Related: with `AddAuthentication()` and no scheme (the catalogue in Production), a call to a protected endpoint answers
   500 ("no authenticationScheme was specified"), not 401 [verified] (the catalogue image without an environment); a start-up
   warning or a default "refuse" scheme would say what is missing.
10. **A push when a list changes, not only when a finding does.** `AddUiEvents(…).FindingsChanged()` publishes when a
   projection that a registered finding reads has written rows of a tenant; an app without findings has no such event, and
   `Event<T>`/`Keyed<T>` need the host to publish by hand. The catalogue reloaded its lists on `landscape.findings-changed`,
   so another person's change showed without a reload; since it dropped its findings (catalogue D-22) the push is gone and
   the change shows after Reload [verified] (`catalogue/ui/e2e/lists.spec.ts` lost the test "the findings follow another
   person's change"). Suggestion: `e.ListsChanged(name, lists…)` (or `ReadModelsChanged`) on the same projection observer
   as `FindingsChanged`, throttled per tenant, carrying the position for `Tarol-Read-After` and no row data; and in
   Tarol-Svelte a `live` option on `list(...)` that re-reads on it. The catalogue does not write its own observer meanwhile.
12. **No batch of commands across aggregates, and no draft.** The catalogue's spreadsheet import (catalogue D-71) applies a
   file as one command per field that changes, one HTTP call each, in order; the first refusal stops it, and what ran
   before stays. An owner would rather apply a file as one unit, or stage it as a draft another person reviews before it is
   committed. Suggestion: `POST /batch` with a list of change requests committed in one transaction (all or none, each
   result in the answer, the first refusal named by its index), and, later, drafts: events held under a draft id, readable
   as a "what if" landscape, committed or discarded as a whole. The catalogue runs the commands one by one meanwhile.

11. **The audit query takes one actor.** The activity feed (catalogue D-58, ADR-006 E-14) filters by team: the changes of
    its members. `MapAudit`'s `actor` is one id [verified, `/api/history` in `catalogue/ui/openapi.json`], so the catalogue
    sends one request per member and lets `changeHistory` merge the pages newest first (`maxTargets: 1`, the login as the
    target its read turns into `actor`). Correct, but a team of 12 is 12 requests per page. Suggestion: `actor` repeatable
    like `target` (at most 100), with the same keyset paging.
13. **`/me` says who is signed in without a name or mail.** `MapTarolMe` answers `{ subject, actor, tenant, roles }`. The
   catalogue's My landscape (catalogue D-45) finds the person signed in by their login, then their mail, then their name;
   only the subject arrives, so a sign-in whose subject isn't a person's login (the development sign-in's `dev`, an identity
   provider whose `sub` is an opaque id) matches nobody [verified by reading] (`Tarol.Changes.AspNetCore.xml`,
   0.1.0-preview.25). Suggestion: `name` and `email` from the principal's claims (`name`/`preferred_username`, `email`), each
   `null` without one, so an app needn't read the token itself. The UI already reads both when they arrive (`me.ts`); the
   catalogue writes no endpoint of its own meanwhile. Related to 6 (Zitadel's access tokens carry neither).
14. **A view read carries no `Tarol-Position`.** A list read answers with the position it holds (`Tarol-Position`), and
    `Tarol-Read-After` makes a read wait for one. A view (an aggregate's details) answers with its `ETag` only [verified,
    `/api/persons/{id}` against `/api/people`, 0.1.0-preview.25]. The catalogue's import (catalogue D-71) reads an item's
    details just before changing it, to find one changed by someone else since its preview; it then reads the lists again,
    and they may not hold that change yet, with nothing to wait for. The catalogue lays the details' values over the list's
    for that item meanwhile. Suggestion: the stream's last position on a view read, so a client can read the lists after
    what it saw.

## Tarol-Svelte

0. **Keyed subscribe for application events** – the Svelte part of Tarol-Net item 5, same prompt.

1. **Typed clients for plain REST endpoints.** `tarol-codegen` covers Tarol-Net's `x-tarol-kind` endpoints only; Atlas's
   read API is hand-typed in the UI (ADR-002).
2. **`ThemeRoot` fills no height.** It renders `<div class="t-root">` without a height, so a full-window app inside it
   collapses to zero height and an SVG canvas with `height: 100%` is blank. Atlas adds `#app > .t-root { height: 100% }`
   (`ui/src/app.css`). Suggestion: a `fill` prop or a documented class for full-viewport apps. [verified] (blank canvas
   without the rule).
3. **Accessible colours for status text.** The status colours Atlas took from the prototype (amber `#d97706`, sky
   `#0284c7`, green `#16a34a`) are below 4.5:1 as text on white; Atlas darkens them only where they are text
   (`ui/src/lib/view/contrast.ts`). If the design tokens define status colours, a text variant of each with ≥ 4.5:1 would
   save every app this step. [unverified] whether Tarol-Svelte's tokens have the same issue – not measured.
4. **An Entra ID preset in `@clorat/tarol-oidc`** (milestone 2). The package has a Zitadel preset (scopes, roles claim);
   Microsoft Entra ID needs the API scope `api://<app>/.default` and reads app roles from `roles`. Atlas passes the scopes
   from `GET /api/auth` to the generic `createOidc` (`ui/src/lib/auth.ts`). Suggestion: `entra({ tenant, clientId,
   apiScope })` next to `zitadel()`.
5. **`restore()`'s reachability probe shows as a console error.** Before the silent `prompt=none` redirect, `restore()` sends
   a bare `HEAD` to the authorization endpoint; Zitadel answers `400`, which is "reachable" for the library but logged by the
   browser as "Failed to load resource" on every reload. [verified] in the Atlas AppHost (eng/apphost.sh). Suggestion: probe
   the discovery document (already fetched, answers `200`) or send the probe with `mode: 'no-cors'`.
6. **The Zitadel preset asks for no `profile`/`email` scope.** Zitadel's access tokens carry no name; a backend that shows
   who changed something reads it from userinfo, which answers only what the token's scopes allow. Atlas adds `profile` and
   `email` through the preset's `scopes` option. Suggestion: mention it in the preset's docs (or a `profile: true` option).
7. **A type for a list's row, findings included.** `tarol-codegen` writes `GET /findings`'s item inline in the read's
   return type (`Page<{ code: …; severity: …; aggregate: …; id: string; values: … }>`) and exports no name for it, so the
   catalogue declares a structural `ReportedFinding` of its own to keep them in its snapshot. [verified] in
   `catalogue/ui/src/lib/api.ts` (0.1.0-preview.16). Suggestion: export `<Operation>Row` for every list operation. **Still open** in 0.1.0-preview.19: the item is still
   inline in `api.ts` [verified]; tarol-components exports a `Finding` now, but with `severity: string`, so the catalogue's
   typed mapping keeps `ReportedFinding`. **Done** in
   0.1.0-preview.20: `TarolFindingsRow` (severity, code and aggregate as the model's unions) replaces `ReportedFinding`
   [verified].
8. **The model's commands on a page of one's own.** ScreenList and ScreenDetail offer the screen's creating and changing
   commands, but a page that replaces them (`pages`, `routes`) has no part for that: the catalogue keeps its computed lists
   and its system page, and wrote `ScreenCommands.svelte` (116 lines: buttons or a menu, a Dialog with CommandForm, the id
   parameter found as ScreenDetail finds it, a label from the request's words because `humanize` isn't exported).
   [verified] with 0.1.0-preview.16. Suggestion: export the action menu and the create buttons as one component
   (`ScreenActions read="…" id view`), and `humanize`/`text`. **Still open** in 0.1.0-preview.19: `index.ts` exports
   `createActions`/`changeActions` but no action part, nor `humanize` or `text` [verified by reading]; ScreenCommands
   stays (114 lines). **Done** in 0.1.0-preview.20: `ScreenActions` replaces `ScreenCommands.svelte` on the computed lists and
   the system page [verified] (e2e).
9. **A change form doesn't open when the view holds a list.** `initialInput` copied the view with `structuredClone`, which
   refuses the Svelte proxy `query` keeps its value in: on the generated details "Set certificate installations", "Change
   vendor" and "Set vendor certifications" threw `DataCloneError` and opened nothing. [verified] in the running catalogue
   (0.1.0-preview.16). **Done** in tarol-svelte 0.1.0-preview.17 (CLorat/Tarol-Svelte#83): the three forms open in the
   catalogue on preview.17, and `ScreenCommands` passes the view as it is again [verified].
10. **A reference inside a record shows as its id.** The generated component detail shows `frameworks` (a list of
    `FrameworkUse { framework, major }`) as `Framework: 01a24c57-…; Major: 6`: `formatValue` names a reference only at the
    top level. The catalogue overrides `values['componentDetails.frameworks']` with the snapshot's names. [verified]
    (0.1.0-preview.16). Suggestion: name references inside records and lists of records from the shapes. **Done** in tarol-svelte
    0.1.0-preview.19 (`RecordTable`, the codegen's record names): the detail shows the frameworks as a table, each
    framework by name and linked; the catalogue's override is gone [verified] (e2e).
11. **A pre-filled reference picker shows no name; a list's chips come before its label.** In "Set system vendors" the
    vendor picker has the system's vendor selected (`aria-selected`) but an empty text box, and the chosen supporting
    vendors are listed above the "Support by" label. [verified] in the DOM of the running catalogue (0.1.0-preview.16).
    **Still open** in 0.1.0-preview.19: the same form shows Nordwerk Software `aria-selected` with an empty text box, and
    the chips' list before the label [verified] (DOM of the running catalogue). The list of references is also marked
    "(required)" though an empty list is valid. **Done** in 0.1.0-preview.20: the form names Nordwerk Software in the box, the supporting
    vendors follow their label, and the list isn't marked required [verified] (e2e "a change form's pickers …").
12. **Graph nodes have no ports.** tarol-components' `Graph` draws a node as one box and an edge from box to box. A
    landscape's link attaches to one interface of its target (Atlas D-18), so the catalogue draws its own diagram
    (first `ConnectionsDiagram.svelte` with its own column layout; since ADR-005 M5 the system context on the map's ELK
    engine with ports, `catalogue/ui/src/lib/map/`). Suggestion: named ports on a node, an edge to a port. *Not needed by the catalogue since ADR-005 O-7 (b): its map is its own diagram.*
13. **A reference picker doesn't follow a value set by another input.** When the catalogue's `interface` input sets
    `form.values.target`, the default reference picker for `target` keeps an empty text box although the value is set and
    the command succeeds [verified] (0.1.0-preview.17, e2e). The catalogue shows `target` through its own input
    (`InterfacePicker` with `show="target"`). Suggestion: the picker shows the label of its current value, however it
    was set (related to 11). **Still open** in 0.1.0-preview.19 [verified by reading]: ReferenceField binds the value
    through the form, but the Combobox shows no text for a value it didn't choose (as in 11). **No longer needed by the
    catalogue**: AddLink takes its target from the interface (model), so the form has no `target` and `InterfacePicker`
    lost its target mode. **Done** in 0.1.0-preview.20 with 11 (Combobox follows a value set from outside) [verified by
    reading]; nothing here used it any more.
14. **A path value named by a reserved word.** `tarol-codegen` wrote `({ interface }) => …` for an aggregate named
    `Interface`, which doesn't parse. Fixed in Tarol-Svelte on `claude/inspiring-newton-c8cinr` (d52a3af, with a test that
    fails without it), in pull request #84. **Done** in tarol-svelte 0.1.0-preview.19: the catalogue's `api.ts` is
    generated by the released `@clorat/tarol-codegen` [verified].
15. **Two related lists of one list break a detail page.** ScreenDetail renders a view's related lists in
    `{#each related as r (r.request)}`; a view with two related lists of one list (`related Links by source` and `related
    Links by target`) has two entries with the same key, Svelte throws `each_key_duplicate` and the detail shows no fields at
    all [verified] in the running catalogue (0.1.0-preview.19, the page error in the browser). Suggestion: key them by
    `request` and `column`. The catalogue keeps one related list per list on a view meanwhile; the labels collide in
    Tarol-Language too (`catalogue/docs/upstream/tarol-language-09-related-by-two-columns.md`). **Done** in 0.1.0-preview.20
    (keyed by request and column; Tarol-Language D-49 names the column in the text's id): a component's page lists what it
    needs and what needs it, a vendor's what it makes and what it supports [verified] (e2e).
16. **ListScreen takes no tabs.** The model's tabs (`tab "firewall" Links where state = Active`, D-44) reach only ScreenList,
    over a server list. A page that computes its rows (the catalogue's Systems, Links and Certificates, `pages` of ScreenApp)
    renders ListScreen, which has no tabs, so `LandscapeList.svelte` reads the read's `tabs` from `app` and draws tarol-design's
    `Tabs` itself, keeping a tab's rows through the filter of the same key (about 25 lines) [verified] (e2e, fails when the
    tab's values are ignored). Suggestion: `tabs` on ListScreen (the manifest's `ListTabModel`s; over `rows` a tab keeps a
    row when the filter of that key has the value, over a `list` it goes into the query) so ScreenList and a page of one's own
    share it. **Done** in 0.1.0-preview.20 (`tabs`, `tab`, `tabText`): `LandscapeList` passes the read's tabs and its own tab
    code is gone [verified] (e2e, fails without the tabs).
17. **An app's own navigation entries can't join a group.** ScreenApp renders `nav` (the app's `<li>` entries) before the
    model's screens and their groups (`navigation group "Landscape"`). The catalogue's map and findings belong at the top,
    but its "Databases and shares" page belongs to the Landscape group beside Systems and Components, and stays above the
    groups instead [verified] (e2e, 0.1.0-preview.19). Suggestion: an entry of `routes` or `nav` names its group (e.g.
    `navGroups: { Landscape: snippet }`, rendered after the group's screens). **Done** in 0.1.0-preview.20 (`navGroups`): the
    databases and shares page is in Landscape [verified] (e2e, fails without it).
18. **The findings page shows only the server's findings.** ScreenApp's `findings` option and `Findings` read
    `requests.tarolFindings` and nothing else. The catalogue reports 10 findings from the model and 13 it computes in the
    browser because the language can't say them yet (`catalogue/docs/model.md`, "Reported": a reverse question (N-23), a
    reference in a list's element, months, one code about two aggregates). With `findings` the page and its count would
    drop those 13, among them both errors the seed has (`certificate-expired`, `unknown-major`): the count, errors by
    default, would read 0 [verified by reading] `Findings.svelte` and `ScreenApp.svelte` (0.1.0-preview.19). The
    catalogue keeps its own page (filters by severity, code and system, CSV) and its nav entry. Suggestion: `extra` on
    `Findings` and on `FindingsPage`: findings of the same shape (`code`, `severity`, `aggregate`, `id`, `values`, a
    message under `finding.<code>`) that the app computes, merged into the list in the backend's order and counted with
    the rest; or a `filter`/`code` per finding so an app can add its own. Without either the catalogue moves to it only
    when all 23 are in the model. **Built** in 0.1.0-preview.20 (`Findings.extra`, `FindingsPage.extra`), **not adopted**: see
    20. **Not needed by the catalogue since its D-22** (no findings).
19. **A related list shows every column of its list.** On a framework's page the related Components list repeats what the
    page fixes and what only serves the filter (`usesFrameworks`, "Uses frameworks: PostgreSQL" on every row), and shows a
    record column inline ("Framework: PostgreSQL; Major: 16") [verified] (screenshot `framework-postgresql.png`,
    0.1.0-preview.19). Suggestion: leave out the fixed column and derived filter columns in a related list, or let the
    model name a related list's columns (a Tarol-Language question as well). **Done** for the fixed column in
    0.1.0-preview.20: the framework's users no longer show `usesFrameworks` [verified] (screenshot); a record column stays
    inline text.
20. **The findings page has no filters, no system and no CSV, and keys a finding by its item.** `Findings` (with `extra`,
    item 18) is a list of messages. The catalogue's page filters by severity, code and system, shows the system a finding
    counts for and exports CSV (e2e "findings: …" picks `vendor-without-dpa` by code); and one certificate expiring on four
    systems is four findings with the same code, aggregate and id (one per system, so each system's page and the map count
    it), which `Findings` keys as one `{#each}` entry [verified by reading] `Findings.svelte` (0.1.0-preview.20). The
    catalogue keeps its page. Suggestion: Findings on ListScreen (severity and code filters, CSV, an app's extra column
    such as the system), and a key an app's finding may set.
    **Still open** in 0.1.0-preview.21: `Findings` gained `live` and the icon, not filters, CSV or a key (it keys by
    code, aggregate and id) [verified by reading] `Findings.svelte`. The catalogue keeps its page and listens to the push
    topic itself (step 4l). **Not needed by the catalogue since its D-22** (no findings); left for other apps.
21. **A related list links the copies of a reference.** On a component's page the "Needed by" rows link the protocol,
    port and transport (copies through `interface`), and the framework's users link "System state" (a copy through
    `system`) as links, as if each were the reference [verified] (screenshots `component-shop-db.png`,
    `framework-postgresql.png`, 0.1.0-preview.20; where each leads [unverified]). Suggestion: link only the first copied text of a reference (its name).
    **Still open** in 0.1.0-preview.21: protocol, port and transport are still links on a component's "Needed by" rows
    [verified] (screenshot `component-shop-db.png`).
22. **ScreenApp has no global search, and SearchBox never asks for a prefix.** Tarol-Language writes the manifest's
    `search` (a hit's type → its aggregate, D-54), but ScreenApp doesn't take it: the catalogue places `SearchBox` in the
    header and opens a hit with `search[hit.type]` and `detailRoute` itself (16 lines in `App.svelte`, 8 texts). And SearchBox sends
    `q` without `prefix=true`, so while typing "postg" finds nothing; only the whole word "postgresql" finds PostgreSQL
    ([verified] with `GET /api/search?q=postgres`: no hit; `&prefix=true`: PostgreSQL) (0.1.0-preview.21). Its label is
    always above the box (Field), which in a header needs CSS of the app's own (`app.css`). Suggestion: ScreenApp's
    `search` (placed in the header, routed through the manifest), SearchBox's `prefix` (default on while typing), and an
    inline label.
23. **ChangeHistory takes no notation.** ScreenApp's `locale` and `notation` (S-13) reach the generated pages; the
    catalogue's own system page uses `ChangeHistory`, which takes a `locale` and always writes `dateStyle: 'medium'`,
    `timeStyle: 'short'` ("Dec 10, 2026, 12:26 AM"), so it can't follow the app's dates (2026-12-10) [verified by
    reading] `ChangeHistory.svelte` (0.1.0-preview.21). Suggestion: `notation` on ChangeHistory, or read ScreenApp's format
    from the screen context when there is one.

The items below come from ADR-005 §4 (filtering), written at step M2. Items 24 and 25 are behind code the catalogue keeps
small and documented until they are released; 26–29 wait for a release (M3) and are not worked around.

24. **A ScreenApp route can't carry a query.** `hashPath` returns the whole hash after `#`, so `#/components?kind=Database`
    is the path `/components?kind=Database` and `matchRoute` finds no route [verified by reading] `screens.js`
    (0.1.0-preview.23). The catalogue keeps a list's state in the page's query string before the hash
    (`?list=components&kind=Database#/components`, `catalogue/ui/src/lib/url-state.ts`). Suggestion: `hashPath` ends the
    path at `?`, ScreenApp gives the route's query to its page, and a helper binds a ListScreen's `chosen`, `search`,
    `sort`, `sortDirection` and `tab` to it (repeated keys for several values, as tarol-client writes array queries).
25. **ListScreen doesn't give out the rows it shows.** Over `rows` it filters by tab, chosen values and search, and only
    its CSV sees the result. The catalogue's "Show on map" needs the same rows, so `keptRows` in `url-state.ts` repeats
    ListScreen's rule, and `e2e/map.spec.ts` checks that both agree. Suggestion: export the rule
    (`listRows(rows, filters, columns, state, tabs)`) or a bindable read-only `shown`.
    **Done in 0.1.0-preview.25** (Tarol-Svelte step 24, CLorat/Tarol-Svelte#101): `listRows(rows, columns, filters, state,
    tabs)`, which ListScreen itself uses; `keptRows` is gone, the map calls it (ADR-005 M3).
26. **A filter takes one value.** `ListFilter` is one value or "All", so "Database or File share" can't be chosen. Suggestion:
    `chosen: Record<string, string[] | null>` (OR within a filter, AND across), over a server list as repeated query keys.
    **Done in 0.1.0-preview.25** (step 24): `ListFilter.multiple` (checkboxes, "label: first +n"), `chosen` holds an array
    for it. Every catalogue filter takes several values (M3). Over a server list a scalar filter's "any of" stays a
    Tarol-Net change; the catalogue's lists are in memory.
27. **A filter's choices show no counts.** A choice can empty the list without warning. Suggestion: each choice with the
    number of rows it keeps under the other filters (over `rows` counted in the browser; over a server list a facet count
    in the list's response, a Tarol-Net change).
28. **Filters are a block of dropdowns, and the active ones aren't summarised.** Components has 10 dropdowns in two rows.
    Suggestion: a chip per filter with a popover of its values (checkboxes, counts, a search in long lists), and a row of
    removable chips for the active values with "Clear all".
    **Done in 0.1.0-preview.24** for one value per filter (Tarol-Svelte step 23, CLorat/Tarol-Svelte#99): a chip per
    filter, "label: value" when set, a menu of "All" and the values with their counts (27, over `rows`), a find field
    above 8 values, "Clear filters"; a sheet on a phone. Several values per filter (26) stay open.
29. **No query bar.** Suggestion: one input that reads and writes the filters (`kind:database,share c:very-high "nightly"`),
    completing filter keys and values from the filters' choices, and replacing the list's separate search box.
    **Done in 0.1.0-preview.25** (step 24): `ListQuery` in ListScreen's `query` snippet, bound to the same `chosen` and
    `search` as the chips; it completes names and values and names what it can't read. The catalogue's lists use it (M3).

30. **The default reference picker offers rows the command refuses, named by one column.** AssignComponentHost's `host`
    lists every host by name, the decommissioned `intranet-01` too, which the model then refuses
    (`Component.HostDecommissioned`) [verified] (0.1.0-preview.25, the running catalogue). The catalogue writes its own
    picker (`HostPicker.svelte`: active hosts only, named with kind and operating system), as it did for interfaces
    (`InterfacePicker.svelte`). Suggestion: a reference input's picker takes a row filter (from the model: the guard's
    `Host.state == Host.Active`, or `pick … where state = Active`) and a label of several columns.
    The sites (D-24) need the same: `SitePicker.svelte` offers the open sites, named with kind and location, for a host's
    site and both ends of a site connection.
31. **A command form puts the read references first.** AddSiteConnection's form asks Site, Provider, Name, Kind, Peer …
    [verified, 0.1.0-preview.25]: the generated record lists its `[Read]` parameters first, and the form follows it, not the
    model's order (Name, Kind, Site, Peer, Provider …). Suggestion: the form keeps the order of the command's inputs in the
    model (the manifest could carry it).
32. **A custom input gets a field error as its code.** In an `inputs` snippet, `form.error(path)` is the code
    (`SiteConnection.SameSite`), where the generated fields show its text [verified]. `SitePicker.svelte` translates it with
    `getMessages()`. Suggestion: `form.error` gives the text, or the snippet gets the translated error.
33. **A generated detail has no place at its top for an app's link.** "What is affected?" (catalogue D-46) belongs next to an
    item's heading and actions; ScreenApp's overrides offer `asides` (beside the fields), `values` and whole `pages`. The
    catalogue puts the link in an aside of every detail it starts from. Suggestion: an override per view for the header
    (`headers` or `actions`: a snippet next to the screen's actions, given the view).
34. **No popover in tarol-design.** The catalogue's contact cards (catalogue D-44) open from a small button next to an owner
    team, in list cells, on detail pages and in the map's selection: a native `popover` with the team's contact, on-call
    and members, placed below the button by hand on `toggle` (`TeamCard.svelte`). Suggestion: a `Popover` (trigger, anchored
    placement, light dismiss, focus return) in tarol-design, and a cell or value slot for it in ListScreen and ScreenDetail.
35. **A tab over `rows` with no filter of its key does nothing, silently.** ListScreen keeps a tab's rows through the filter
    of the same key [verified, 0.1.0-preview.25, `list-rows.js` `tabRows`]; the Wireless list's tab "WPA2 shared password"
    (`security = Wpa2Personal`) showed every SSID until the list got a `security` filter (catalogue D-41). Suggestion: a
    dev-mode warning for a tab key no filter has, or a tab compares the row's field of that name when no filter does.

35. **No timeline.** The roadmap (catalogue D-54, ADR-006 E-7) wants quarters across with dated entries; tarol-components
    has `Calendar` (days, weeks, a month) but nothing over quarters or years. The catalogue draws its own
    (`RoadmapTimeline.svelte`, domain UI as the map, ADR-005 O-7) over the rows its Roadmap list shows (`LandscapeList`'s
    `above`, with `listRows`). Suggestion: a `Timeline` of dated entries over periods (quarters, months), with "earlier" and
    "later" buckets, a marked current period and the same tone as `Calendar`'s entries.
36. **No word from ScreenActions after a change.** E-8 wants the step that usually follows right after a system goes into
    sunset ("3 systems still depend on it. Add a retirement date?"). `CommandForm` has `onsuccess`, `ScreenActions` passes
    none on, so the catalogue derives the suggestion from the system's state on its page (`lifecycle.ts`) and opens the form
    with `start(…)`. That works, but a notice right after the change (and `start` chained from it) needs
    `ScreenActions`' `onsuccess(request, created)`. Suggestion: pass it on.
37. **The change history shows a reference's value as its id.** A system's history says "Review campaign: — →
    01a26e4d-…" and "Host: — → 01a2…": `ChangeHistory`'s `label` names the *targets* (the rows' objects), not the ids in
    their values. The catalogue lives with it on a system's and a campaign's page. Suggestion: `label` (or a `values`
    callback) also for a field's before and after when the field is a reference, as the model's `x-tarol` reference types
    say which fields are.
38. **`changeHistory` reads nothing for no targets.** A landscape-wide feed (catalogue D-58, ADR-006 E-14) wants the audit
    without `target`, which `MapAudit` answers [verified]. `changeHistory` splits the targets into requests, so `[]` is no
    request and an empty history [verified by reading, 0.1.0-preview.25, `history.svelte.js` `chunkTargets`]. The catalogue
    passes one placeholder target its read leaves out (`ActivityFeed.svelte`). Suggestion: `targets` returning `'all'` (or
    `[]` with an `all: true` option) reads once without `target`; live messages then match every subject.
39. **The generated client and screens load as one block.** The catalogue's main chunk is 481 kB minified (93 kB gzip) with
    its rarely opened pages already in chunks of their own (catalogue PR #79), against a 500 kB budget the build enforces.
    By its source map [verified, 2026-12-13]: the generated `api.ts` 149 kB (`shapes`, `requests`, `rules`, `limits`,
    `errors` and the typed queries for all 40-odd aggregates), the generated `tarol/screens.ts` 62 kB, the generated
    `tarol/messages.ts` 56 kB (English only), the app's list definitions 67 kB and its texts 32 kB; the pages themselves
    are 1–3 kB each. ScreenApp takes `api={{ requests, rules, shapes }}` and `app` whole at start, so none of that can
    wait. Suggestion: tarol-codegen and Tarol-Language write the client and the screen manifest per screen (or per
    aggregate) as modules ScreenApp loads when a route first needs them (`api: () => import('./api/accounts')`), with
    the navigation's titles and icons kept in the start chunk; a dead export (`errors`, `limits` of reads never made)
    left to tree-shaking rather than gathered into objects.
40. **No print styles, no report layout.** A report (catalogue D-74, ADR-006 E-13) is a page to print or attach. `AppShell`
    prints its header and menu around it [verified, print emulation], and tarol-components has no layout for a printable
    page of facts and tables. The catalogue hides the shell in its own `@media print` (`ReportView.svelte`, by the shell's
    class names). Suggestion: `AppShell` prints only its main area, and a `Report` component (title, "as of", facts,
    tables with CSV, notes) with print styles.
41. **ListScreen has no row selection or bulk command.** The catalogue's bulk edit (catalogue D-53) adds a "Select rows"
    mode, a checkbox in each row's first cell, "Select all shown" (over `listRows`, suggestion 25) and a bar that runs one
    command per selected row and sums up what changed and what was refused (`LandscapeList.svelte`, `BulkEdit.svelte`,
    `bulk.ts`). Suggestion: `selectable` on ListScreen (the selection as a bindable set of ids, the checkbox column with
    accessible names from the row's title) and a `bulk` action of a screen's command with one input, run per row with the
    model's checks, the outcomes summed up with the refusals' messages.
42. **No edit of a cell or a detail's field in place.** A list cell or a generated detail's value can't open the command
    that changes it. The catalogue puts a compact button after the value that opens `CommandForm` in a `Dialog`, with the
    row's id and current value (`from`) filled in (`RowFix.svelte`, catalogue D-52, D-53). Suggestion: in the screen model,
    `edit <field> by <Command>` on a list column or a view field; ListScreen and ScreenDetail then show the button and the
    form.
43. **A closed Dialog's content counts in its cell's text.** The row's form lives in the cell, so the cell's text includes
    the dialog's title even while it's closed, and a test reading a cell's text gets it too (the catalogue reads the cell's
    link). Suggestion: `Dialog` renders its content only while open, or the cell slot offers a place outside the cell for
    overlays.
44. **No tree list.** ADR-007 (O-1) shows business areas, their processes and sub-processes as a tree, each row with its
    owner and counts. ListScreen shows flat rows. Suggestion: a `TreeList` (or `parent` on a ListScreen) that indents rows
    by a parent column, collapses a branch with its count ("Line haul +3"), and keeps search and filters, showing the
    ancestors of a match.
45. **No matrix view.** ADR-007 (O-5) shows a process's needed assets against the teams that own them, so "who owns each
    piece of Line haul" is one look. Suggestion: a `Matrix` over two columns of a list's rows (rows by one, columns by the
    other) with a cell slot, sticky headers and CSV, usable for any "A against B" question.

## Tarol-Language

1. **A guard can't read an optional reference's state.** `reads Host at input.host` with `host: Host?` checks that the id
   exists but leaves `Host.state` unreadable, so "set or clear the host, never a decommissioned one" can't be one command like
   `SetComponentVendor`. The catalogue has two (`AssignComponentHost` with a required host and the guard,
   `ClearComponentHost`; D-23), and a host's operating system is not checked to be a framework of the category
   OperatingSystem. Suggestion: allow `X.field` and `X.state` in a guard when the condition first asks
   `input.x == null or …`, generated as a match on the read `Option`.
2. **A read aggregate's state value needs its name, and the message doesn't say so.** In a command on Component, `Host.state
   == Active` is "compares HostState with ComponentState": `Active` resolves to the command's own aggregate. `Host.Active`
   works (the reference says so). Suggestion: the diagnostic proposes `Host.Active` when the read aggregate has that state.
3. **An aggregate named like the app's host project.** The aggregate `Host` in context `Landscape` generates the type
   `Landscape.Host`, which clashes with the hand-written project's namespace `Landscape.Host` (CS0435, an error with warnings as
   errors). Tarol-Language 05 refuses names that hide a .NET namespace, but can't know the app's projects. The catalogue moved
   its host project's namespace to `Landscape.Hosting`. Suggestion: name the clash in the skill's mistakes, or let `tarol check`
   take the solution's root namespaces into account.
4. **A command reads one aggregate of a type.** AddSiteConnection joins two sites; `reads Site at input.site` lets a guard
   ask `Site.state`, but a second `reads Site at input.peer` has no name to read it by, so only the first site is checked to be
   open (D-24). Suggestion: `reads Site at input.peer as Peer`, then `Peer.state`.
5. **A test's expected Bool is written as `Assert.Equal(true, …)`.** `then emits SiteConnection.Added { redundant <- true }`
   generates `Assert.Equal(true, e.Redundant)`, which xUnit's analyzer refuses (xUnit2004, an error with warnings as errors)
   [verified]. The catalogue's test checks the bandwidth only. Suggestion: generate `Assert.True` / `Assert.False` for Bool.
   The same for none: `then emits IdentityProvider.Registered { domain <- null }` generates `Assert.Equal(null, …)`, which
   xUnit2003 refuses [verified]; generate `Assert.Null`.
6. **A model test can't name a validation failure.** `then error "Validation.Pattern"` on an input that breaks a value's
   pattern fails: the pipeline answers `Invalid` (field errors), not an `Error` [verified]. The catalogue tests the CIDR
   pattern in hand-written C# (`CidrTests`). Suggestion: `then invalid cidrs` (the field, optionally the rule).
7. **A field's starting value doesn't reach the list's row.** `exposure: Exposure = Internal` on Interface: the aggregate starts
   at Internal (a model test sees it), but the Interfaces list's row starts at `default(Exposure)`, the enum's first member
   (Internet), because no event sets the column [verified, the running host listed every interface as Internet]. Suggestion:
   the projection's `When` for the creating event sets the column to the field's starting value.
8. **An upcast takes no enum member.** `upcast from 1 { exposure <- Internal }` is a parse error (it takes numbers, texts,
   durations, dates, `null`) [verified]. The catalogue made the field optional instead. Suggestion: enum members (and lists)
   in an upcast. The member's name as a text works (`upcast from 1 { environment <- "Production" }`, catalogue
   D-34: the generated upcaster writes `"Production"` and a stored version 1 reads back as Production [verified]), but it is
   not checked: a misspelt name passes `tarol check` and fails only when an old event is read.
9. **Two optionals can't be compared.** `skip when exposure == input.exposure` with both `Exposure?` is "compare an optional
   value with null" [verified]. Suggestion: allow `==` between two optionals of one type (equal when both are none).
10. **A guard can't name its own aggregate's id.** SetIdentityProviderFederation should refuse a provider that takes users
   from or trusts itself: `not any(input.trusts, p => p == this)` is "unknown name this" [verified]; `this` exists only in a
   guard over a list (`any(L where c == this)`, D-58). The catalogue doesn't check it (D-29). Suggestion: `this` (the
   aggregate's id) in every guard of a command `on A`.
11. **No recurring schedule, no time zone.** A patch window (catalogue D-32) recurs: every Tuesday 22:00 for 4 h, or the
    Saturday after the second Tuesday of a month, in `Europe/Berlin`. The model holds it as plain fields (frequency, weekday,
    week of the month, days after, start as a `HH:MM` text, hours, an IANA zone as a pattern-checked text), and the browser
    computes the next coming on the zone's wall clock (`catalogue/ui/src/lib/windows.ts`): a list can't carry it, nor sort or
    filter by it on the server, and a time zone isn't checked to exist. `cannot-say.md` lists per-tenant time zones only.
    Suggestion: a `Recurrence` type (or a rule with its examples) whose next occurrence after `now` a list may derive
    (`derived next: DateTime = next(schedule, now)`), and a `TimeZone` value checked against the IANA database.
12. **A test without a required input passes `tarol check` and crashes `tarol generate`.** After `environment: EnvironmentKind`
    was added to PlanSystem, every `given PlanSystem { … }` without it was clean in `tarol check`; `tarol generate` stopped
    with a stack trace, `Error: SystemLifecycle: PlanSystem needs environment` [verified, 0.1.0-preview.25]. Suggestion: a
    diagnostic in `tarol check` at the test line, naming the missing input. The same for `then state S` without `of <binding>` after a
    `when` on a keyed command (`then state needs an aggregate`), and for a lifecycle the C# build refuses: a `transitions`
    to the state it starts from (TPRM018, self-loop) or a state no transition reaches (TPRM017) pass `tarol check` and fail
    only in `dotnet build` (catalogue D-37) [verified].
13. **An event can't replace one entry of a record list.** `remove retention where r => r.category == event.category`
    followed by `add retention { … }` in one event is refused for a list column ("changes dataRetention 2 times: the row
    takes one statement per event") [verified]. Replacing the entry for a key is common (one retention per category); the
    catalogue made it its own aggregate keyed by system and category (D-37). Suggestion: `upsert retention where r =>
    r.category == event.category { … }` as one statement, for the aggregate and the row. Also, `retention` is a keyword
    (`retention 3650 d`), so a field can't be called that; the parse error doesn't say so.
14. **An event upcasts from its previous version only.** `event Created version 3 { … upcast from 1 { … } upcast from 2 { … } }`
    is "version 3 upcasts from 2, not 1" [verified], and `tarol generate` then removes the version 1 upcaster it wrote
    before (`AccountCreatedV1ToV2`) [verified]: a stored version 1 no longer reads. The catalogue's Account, ClientNetwork and
    the system's Planned lost theirs when the owner became a team (catalogue D-43); its store is in memory. Suggestion: keep
    every `upcast from n` and generate the chain (v1 → v2 → v3), and let the lock refuse dropping one.
15. **A creation can't start a child aggregate in its commit.** A system should arrive with its default subsystem ("(core)",
    ADR-006 E-34), so that every component can name one from the start. `PlanSystem` creates one aggregate; a reaction to
    `SoftwareSystem.Planned` runs after the commit through an outbox worker, so a component added right after planning would
    find none, and a seed run before the host's workers start would have to drive the outbox itself. The catalogue made the
    subsystem optional instead, the core being "no subsystem" (D-67). Suggestion: `emits Subsystem.Added { system <- this … }`
    on a creating command, a second stream written in the same commit, or a reaction that runs in the commit (`reactsTo …
    inline`). Also, a test that names the target as an input (`given AssignComponentSubsystem { component <- batch … }` instead
    of `on batch`) passes `tarol check` and stops `tarol generate` with a stack trace (`… has no input component`) [verified,
    0.1.0-preview.25]; a diagnostic at the test line would say so (as 12).
16. **No reference to one of several aggregates.** A link starts or ends at a component or a device, and an interface is
    offered by either (catalogue D-63). `source: Component | Device` can't be said, and neither "two optional ends" nor a
    record end can be a key or a unique name (a key's fields are required; a derived id takes Guid, string, number and date
    parts). The catalogue keys by the end's id (`source: Guid`, `offeredBy: Guid`) beside the typed optional references, and
    derives the id from them with three hand-written rules (`componentEnd`, `deviceEnd`, `endOf`), so clients pass only the
    typed reference. Suggestion: a union reference `source: Component | Device`, stored as the id with its kind, usable in a
    key and a unique name, with `reads` on whichever it is, a list column that filters by either and copies from either
    (`source.name`), and `related Links by source` on both aggregates' views.
17. **An upcast copies no field.** `upcast from 1 { offeredBy <- component }` is a parse error: an upcast takes literals and
    `rename` [verified]. When a field becomes optional and a new one takes its value (D-63: `component` →
    `offeredBy` + `component?`), the old value can go to one of them only, and the other reads as none. Suggestion: `x <- y`
    for a field of the stored version (of a compatible type), and `x <- y` across a type that is stored alike (an id and a
    `Guid`).
18. **`x <- null` on an optional value generates code that doesn't compile.** In ClearDevicePlace,
    `emits Placed { site <- null  location <- null }` with `location: DeviceLocation?` passes `tarol check`; the generated
    behaviour calls `DeviceLocation.Create(default)` and fails the build with CS8625 [verified, 0.1.0-preview.25]. A reference
    (`site <- null`) works. The catalogue keeps the floor or room when a device's place is cleared (D-62). Suggestion: generate
    `Option.None` for `null` on any optional field.
19. **A record as a key part passes `tarol check` and fails the build.** `key source, kind` with `source: Endpoint` (a record)
    is clean in `tarol check` and generates `Id<Link>.Derive("link", source, kind)`, which doesn't compile: an `IdPart` is a
    Guid, string, int, long or date [verified in a scratch model]. Suggestion: a diagnostic at the key (or derive from a
    record's parts). (Also, `Endpoint` as a record name clashes with Tarol-Net's `[Endpoint]` attribute in the generated
    code; the skill's mistakes could name it.)
20. **No setting per enum member, and a form's default can't follow another input.** OT and IoT devices are entered as groups,
    printers one by one (catalogue D-62): a default per kind. A context `setting` takes a scalar only (a list of enum members
    is a parse error [verified]), it doesn't reach the browser, and a generated form can't prefill the quantity from the chosen
    kind. The catalogue derives the area from the kind and asks the quantity every time. Suggestion: settings of a map type
    (`setting groupedByDefault: Map<DeviceType, Bool> = { … }`), readable in rules and exported to the client, and a form
    default that is an expression over the other inputs (`quantity = if groupedByDefault(kind) then … else 1`).
21. **A model test can't give a `Guid` input.** A note is pinned to any item by its id (`about: Guid`, catalogue D-47). In a
    test, `about <- "0190…"` is written as a C# string and `about <- erp` (a given's alias) as `Id<SoftwareSystem>`; neither
    compiles, and `tarol check` passes both [verified]. The catalogue tests notes in hand-written C# (`NoteTests`).
    Suggestion: convert a given's alias to its `Guid` (`erp.Value`) for a `Guid` input, and a text literal with `Guid.Parse`;
    or let `tarol check` refuse what can't be generated (as 12, 15 and 18).
22. **Retention counts from the last event, in any state.** A person who has left (catalogue D-42) should be deleted after a
    while; `retention 365 d` on Person would delete everyone whose record hasn't changed for a year, active colleagues
    included. Marking mail and phone `pii` would seal them per subject, but also keep them out of the lists and the contact
    cards the catalogue exists for. Suggestion: `retention 365 d in Left`, counted from entering the state and stopped when
    a command leaves it, with the deletion recorded in the audit (who, when, which stream) and the unique keys it held
    released. The catalogue keeps people who have left, frozen, meanwhile.
24. **No list over pairs that keeps missing rows.** A requirement's coverage (ADR-007 O-11) lists every asset in its
    scope with its assessment, and an asset without one reads "not assessed". A list projects one aggregate's events, so
    the assets that were never assessed can't be rows of the Assessment list, and a scope stored as fields of another
    aggregate (asset kind plus a filter) can't drive a list's filter. The catalogue would compute it in the browser from
    two lists. Suggestion: a list of pairs over two aggregates joined by a rule (`list Coverage of Requirement × Room where
    matches(requirement, room) left Assessment by (requirement, room)`), or at least a list filter that reads its
    condition from a referenced aggregate's fields.
25. **No calendar months or years.** A vehicle inspection is due every 12 months, a driver's periodic training every 5
    years (ADR-007 O-10). `days(365)` drifts by a day in a leap year and isn't what a person enters; `cannot-say.md` lists
    months as "not filed". Suggestion: `months(n)` and `years(n)` on `Date` (end of month clamped), a value type for a
    period entered as a number and a unit, and a form input for it.
26. **No field mastered elsewhere.** Head counts, training holders and fleet counts come from HR and fleet management
    (ADR-007 O-14); people in Atlas should see them but not change them, and should see where and as of when they came.
    Today that takes a role of its own with its own commands and a hand-written "as of" in the UI. Suggestion: `sourced
    from <name>` on fields, so only commands of an importing role may set them, the generated forms leave them out, and
    views show the source and the day of the last import beside the value.
