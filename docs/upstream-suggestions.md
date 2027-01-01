# Upstream suggestions

What the frameworks lack for Atlas, written down instead of worked around. The list starts at 15;
[ADR-007](adr/007-organisation-driven-landscape.md) (§6) reserves Tarol-Language 23 … 26 and
Tarol-Svelte 44 … 45 and writes them out here in the step that first meets them. The next free number is 104.

## Where each one stands

The upgrade to Tarol 0.8.0-beta.4 (D-133) added 100 and 101, the import (D-146) 102, the history's items on 0.8.0-beta.17 103; the others were not checked again on it, and its changelogs name none of them.

Checked on 2026-12-24 against Tarol 0.8.0-beta.2 (Tarol-Net, Tarol-Language and Tarol-Svelte at the commits that ship it;
step 13⁵): 53 open, 2 partly done, 17 done, 3 merged into another. None is obsolete. How each was
checked is in its **Checked** line. **[verified]** there means tried: for Tarol-Language the refused or broken form was
written into a copy of Atlas's model and `tarol check`, `tarol generate` and, where the entry names a compiler error,
`dotnet build` were run on it; **[verified by reading]** means read in the framework's code or documents at that version.

*Upstream* is the id the item has in the framework's own files (Tarol-Language's `docs/decisions.md` D-…,
`docs/framework-changes.md` N-… and S-…, the skill's `reference/cannot-say.md`; Tarol-Svelte's `docs/backend/changes.md`
BC-… and step notes; a pull request). A dash means it is tracked here only: 41 of the 55 open or partly done items have
no id upstream (counted before 100 and 101), which is the next thing to do with this list, in the frameworks' repositories.

| # | For | What | State | Upstream |
|---|---|---|---|---|
| [15](#s15) | Net | Projection storage is prepared without a lock on a new database | **open (not seen again)** | - |
| [16](#s16) | Net | Sorting codes like 4.1 … 10.2 | **open** | - |
| [27](#s27) | Language | Generated code passes the recommended analysis | **open** | - |
| [28](#s28) | Language | A view's or command's `route` keeps the context's `routePrefix` | done, 0.8.0-beta.1 | Tarol-Language D-72 |
| [29](#s29) | Language | `min` and `max` together write two `Range` attributes | **open** | - |
| [30](#s30) | Language | `null` for an optional reference in a model test | **open** | - |
| [31](#s31) | Language | A field named `result` hides the `Result` type | **open** | - |
| [32](#s32) | Language | Upcasts from more than the version before | done, 0.8.0-beta.2 | Tarol-Language D-77, #62 |
| [33](#s33) | Language | An enum member in an upcast | **open** | Tarol-Language D-77 ("not built") |
| [34](#s34) | Language | Two creating commands on one route pass `check` | done, 0.8.0-beta.1 | Tarol-Language D-75 |
| [35](#s35) | Language | A list can't show a name from a reference to its own aggregate | **open** | - |
| [36](#s36) | Language | A rollup of the highest value of an enum | done, 0.1.0-preview.26 | Tarol-Language D-59, Tarol-Net queries §26 |
| [37](#s37) | Language | A test command without a required list input passes `check`, then `generate` throws | done, 0.8.0-beta.2 | Tarol-Language #60 |
| [38](#s38) | Language | A Bool expected in a model test generates `Assert.Equal(true, …)`, which xUnit refuses | **open** | - |
| [39](#s39) | Language | An aggregate can't be retired | **open** | Tarol-Language D-77 ("not built") |
| [40](#s40) | Language | A command can ask only one list | **open** | cannot-say.md ("not filed") |
| [41](#s41) | Language | A reference names one aggregate | **open** | - |
| [42](#s42) | Language | A guard can't read an optional reference's fields | **open** | - |
| [43](#s43) | Language | A guard can't name the aggregate itself | **open** | - |
| [44](#s44) | Language | A copied column can't carry its own label | **open** | - |
| [45](#s45) | Language | A rollup through a hierarchy or a second reference | **partly done (hierarchy, 0.1.0-preview.27; second reference, 0.1.0-preview.28)** | Tarol-Language D-63, D-64, N-41, N-43 |
| [46](#s46) | Svelte | Reload: read every open query again | **open** | - |
| [47](#s47) | Svelte | Counts for a start page | done, 0.1.0-preview.27 | Tarol-Language N-42, S-20; Tarol-Svelte BC-35 |
| [48](#s48) | Svelte | A link to a list's tab | done, 0.1.0-preview.27 | Tarol-Language S-20 |
| [49](#s49) | Svelte | A link from a generated detail page, and a print layout | **partly done (the slot exists; print open)** | - |
| [50](#s50) | Svelte | A list's less important columns, at a narrower width | **open** | - |
| [51](#s51) | Language | `tarol check` passes a finding code too long for its projection | done, 0.1.0-preview.27 | Tarol-Language N-39 |
| [52](#s52) | Language | `count(list) == 0` in a finding generates C# that doesn't build | done, 0.1.0-preview.27 | - |
| [53](#s53) | Language | The overview's to-dos a finding can't say yet | **open** | cannot-say.md N-23 (the reverse question) |
| [54](#s54) | Language | The generated seed's `RunIfEmpty` on a new PostgreSQL database | done, 0.1.0-preview.28 and .29 | Tarol-Language N-40 |
| [55](#s55) | Language | A rollup through a second reference | done, 0.1.0-preview.28 | Tarol-Language D-64, N-43 |
| [56](#s56) | Svelte | A figure by an enum names its values by their members | done, 0.1.0-preview.28 | Tarol-Svelte #107 |
| [57](#s57) | Language | Audit every aggregate of the model | done, 0.1.0-preview.28 | Tarol-Net #189 |
| [58](#s58) | Language | A model test can't expect a value's own rule | **open** | - |
| [59](#s59) | Language | A view can't show a field of the aggregate a reference names | **open** | - |
| [60](#s60) | Language | A contract can't ask whether what it covers is still in use | **open** | cannot-say.md N-23 (the reverse question) |
| [61](#s61) | Language | `field <- null` on an optional value field in `emits` doesn't build | **open** | - |
| [62](#s62) | Language | `orStart` begins an aggregate from its required inputs only | **open** | - |
| [63](#s63) | Net | Effects alone still ask for a message transport | **open** | - |
| [64](#s64) | Language | `then state` and `then finding` without a binding pass `check` and stop `generate` | done, 0.8.0-beta.2 | Tarol-Language #60 |
| [65](#s65) | Language | A guard can't check that a tree has no loop | **open** | - |
| [66](#s66) | Svelte | A tree view of a self-reference | **open** | - |
| [67](#s67) | Net | Seed ids that stay the same across a reset | **open** | DATA-5 in Tarol-Net persistence.md §34 |
| [68](#s68) | Language | An aggregate can't be renamed keeping its stored names | **open** | Tarol-Language D-77 ("not built") |
| [69](#s69) | Language | A finding can't ask two lists joined by "or" | **open** | - |
| [70](#s70) | Language | A finding can't reach a value derived in another aggregate's list | **open** | - |
| [71](#s71) | Language | The code a `schedule` generates names a type that isn't there | done, 0.1.0-preview.31 | - |
| [72](#s72) | Language | A model test that expects a Bool generates `Assert.Equal(true, …)` | merged into 38 | - |
| [73](#s73) | Language | A view can't show a note under a condition | **open** | - |
| [74](#s74) | Net | How many PostgreSQL connections a host takes is nobody's setting | done, 0.1.0-preview.31 | - |
| [75](#s75) | Language | A finding can't ask through a list of references | **open** | cannot-say.md N-23 and "not filed" |
| [76](#s76) | Language | A rollup can't follow a chain of a list of references | **open** | cannot-say.md N-23 ("transitive over links") |
| [77](#s77) | Language | A finding can't ask whether another aggregate pairs two of its references | **open** | - |
| [78](#s78) | Language | `x == null or not x` on an optional Bool input generates C# that doesn't build | **open** | - |
| [79](#s79) | Language | `tarol check` is clean, `tarol generate` throws on a test that misses a required list input | merged into 37 | - |
| [80](#s80) | Language | The hole of a finding `implemented in code` is read while the rules list initialises | **open** | - |
| [81](#s81) | Language | An upcast can only assign literals | **open** | Tarol-Language D-77 ("not built") |
| [82](#s82) | Language | A list filters only by a column it shows | **open** | - |
| [83](#s83) | Language | `f <- null` on an optional value field in `emits` generates C# that doesn't build | merged into 61 | - |
| [84](#s84) | Language | `tarol check` and `generate` take minutes: every reference walks the whole model | done, 0.1.0-preview.32 | Tarol-Language #47 |
| [85](#s85) | Language | `unique` over an optional field | **open** | - |
| [86](#s86) | Svelte | A graph of references | **open, corrected** | - |
| [87](#s87) | Svelte | A refused sign-in's description, and a sign-in page | **open** | - |
| [88](#s88) | Svelte | An editable table over a list | **open** | - |
| [89](#s89) | Net | A list row carries its aggregate's version | **open** | - |
| [90](#s90) | Svelte | Inputs for a table's cell | **open** | - |
| [91](#s91) | Language | Comparing two optional values | **open** | - |
| [92](#s92) | Language | A new keyword takes a name the model already uses, and the changelog doesn't say so | **open (found in this refactor)** | - |
| [93](#s93) | Net | The store's refusal names a parameter, not the application's setting | **open (found in this refactor)** | - |
| [94](#s94) | Svelte | The state of several reads as one | **open (found in this refactor)** | Tarol-Svelte read-all.md §6 ("not in this step") |
| [95](#s95) | Net | An effect that reads lists | **open (found in this refactor)** | - |
| [96](#s96) | Svelte | The change history on a generated detail page | **open (found in this refactor)** | - |
| [97](#s97) | Net | A search index built before the version was counted, and a refused version that is only logged | **open (found in this refactor)** | Tarol-Language N-49, D-78 |
| [98](#s98) | Svelte | The generated screens and the default components read one page of 200 rows | **open (found in this refactor)** | Tarol-Svelte BC-30 (a list's text query), read-all.md §6 |
| [99](#s99) | Net | The operations snapshot polls before the read-model tables exist | **open (found in this refactor)** | - |
| [100](#s100) | Svelte | No text for `Text.Reserved` and `Text.Nul` | **open (0.8.0-beta.4)** | - |
| [101](#s101) | Net | U+0000 in a text query is a 500 on PostgreSQL | **open (0.8.0-beta.4)** | - |
| [102](#s102) | Net | Commands from a file: a dry run, names of what is there, every refusal | **open** | - |
| [103](#s103) | Net | A history row says an item's id, not whose it is | **open (0.8.0-beta.17)** | - |

## Tarol-Net: open

### <a id="s15"></a>15. Projection storage is prepared without a lock on a new database

* **Met in:** step 5b (D-15).
* **What happens:** the first start on an empty PostgreSQL logged `fail: Tarol.Audit.AuditHost[12004]` "Projection tarol-audit
  v1: its storage cannot be prepared (attempt 1)" with `23505: duplicate key value violates unique constraint
  "pg_type_typname_nsp_index"`: two hosts ran `CREATE TABLE IF NOT EXISTS` for the same name at once, which PostgreSQL
  does not make safe. The host retried after 100 ms and was current; the next starts logged nothing **[verified]** (the
  host's log, Tarol 0.1.0-preview.25).
* **Suggestion:** prepare a projection's tables under the advisory lock the runner gate already takes, or treat `23505` on
  `pg_type` during `Prepare` as "exists" and log it below `fail`.
* **Meanwhile:** nothing to do in Atlas; the retry is the framework's. A `fail` line on a first start is expected until then.
* **Checked (2026-12-24):** open, not seen again. The read-model store prepares under an advisory lock (`NpgsqlReadModels`,
  `pg_advisory_xact_lock`); the audit store's `Prepare` runs its `CREATE TABLE IF NOT EXISTS` script without one **[verified
  by reading]** (Tarol-Net 0.8.0-beta.2, `NpgsqlAuditStore.cs`). Two starts of the host on a new PostgreSQL 17 database
  logged no `12004` and no `fail` line **[verified]** (0.8.0-beta.2); it is a race, so two clean starts don't show it is
  gone.

### <a id="s16"></a>16. Sorting codes like 4.1 … 10.2

* **Met in:** step 6′ (D-17, a regime's clauses).
* **What happens:** a list sorts a text column by its characters, so `10.1` and `10.2` come before `4.1` **[verified]**
  (CI's screenshot `regime.png`).
* **Suggestion:** a natural sort for a column (`sort natural`: digit runs compared as numbers), in the projection's order key.
* **Meanwhile:** the clauses sort by text; the codes stay as their publishers write them.
* **Checked (2026-12-24):** open: `sort natural` is no syntax **[verified]** (`tarol check`, 0.8.0-beta.2), and
  Tarol.Queries has no natural order **[verified by reading]**.

### <a id="s63"></a>63. Effects alone still ask for a message transport

* **Met in:** step G3b1 (D-47, the GLPI sync as an effect of `GlpiSyncRun.Requested`).
* **What happens:** `AddMessaging("atlas", m => m.Effect<GlpiSyncRun.Requested, GlpiSyncEffect>("glpi-sync"))` with
  `AddReactionWorker()` refuses to start without a transport, though an effect is carried out by the reaction worker from
  the event store and no message leaves the host **[verified]** (Tarol 0.1.0-preview.29); the skill's text says effects
  need no bus.
* **Suggestion:** register effects without a transport, or name the in-process one as the default when only effects are
  configured.
* **Meanwhile:** `.UseInMemoryTransport()`, with a comment pointing here.
* **Checked (2026-12-24):** open: `AddMessaging` throws "Choose a message transport …" whenever none is set, whatever is
  registered **[verified by reading]** (Tarol-Net 0.8.0-beta.2, `MessagingHost.cs`); `AtlasGlpi` still calls
  `.UseInMemoryTransport()`.

### <a id="s67"></a>67. Seed ids that stay the same across a reset

* **Met in:** D-52 (IT's new teams on the test site, which also holds GLPI items keyed by Atlas's ids).
* **What happens:** the seed runner gives every item it creates a new id, so a reset reloads the same seed under new ids
  **[verified]** (two seeded hosts gave each site a different id); everything another system keys by them (GLPI's Atlas
  ids, D-48) becomes unknown at once.
* **Suggestion:** an id derived from the seed file and the step (a name-based UUID), or an `id` a step may set.
* **Meanwhile:** the test site is not reset for new seed content; the owner adds it with the app's commands (D-52).
* **Checked (2026-12-24):** open: Tarol-Net #217 (0.8.0-beta.2) records a seed and refuses a store one filled only in part,
  and leaves ids that stay the same out by name ("deterministic ids are DATA-5, not part of this",
  `docs/migration/persistence.md` §34) **[verified by reading]**.

### <a id="s89"></a>89. A list row carries its aggregate's version

* **Met in:** D-121 (the interfaces as a table).
* **What happens:** a list row has the aggregate's columns but not its version, so a change sent from a row can't say which
  version it was made on **[verified]** (`InterfacesRow` in `ui/src/lib/api.ts`; the view answers `ETag: "1"`).
* **Suggestion:** a `version` member on every list row (the stream version after the last event the row applied), so an
  editable list sends `If-Match` without reading the view.
* **Meanwhile:** the table reads the view when a row's edit starts (`InterfaceTable.svelte`, `start`); a stale version is
  then caught between that read and the save, not since the list was loaded.
* **Checked (2026-12-24):** open: `InterfacesRow` in the regenerated `ui/src/lib/api.ts` has no version **[verified by
  reading]** (0.8.0-beta.2); Tarol-Net hashes a page's (id, version) pairs into its ETag, so the store has the number.

### <a id="s93"></a>93. The store's refusal names a parameter, not the application's setting

* **Met in:** D-129 (`UseNpgsqlOrInMemoryStore` in `AtlasStorage`).
* **What happens:** a host without its connection string outside Development stops with "… Set the connection string, or
  pass allowInMemory: true for an installation that may start empty" **[verified]** (the host started in Production, Tarol
  0.8.0-beta.2). `setting:` names the connection string for that text, but the way out it offers is a C# argument; whoever
  runs the container can only set what the application reads for it (here `Atlas:InMemory`), and the text doesn't say it.
* **Suggestion:** a second name beside `setting:` (say `allowInMemorySetting: "Atlas:InMemory"`), written into the refusal
  in place of "pass allowInMemory: true"; or read both from configuration in an overload that takes `IConfiguration`.
* **Meanwhile:** Atlas passes the framework's refusal on unchanged; `README.md`, the `Dockerfile` and D-129 name
  `Atlas__InMemory=true`.

### <a id="s95"></a>95. An effect that reads lists

* **Met in:** D-131 (the GLPI sync's effect reads about 30 lists to their end).
* **What happens:** a reaction and a reading change are given `QueryRows` (the rows of a list to its end, after the
  projection has handled the event), an effect is not: `IEffect<TEvent>.Run` gets the event and `EffectContext(Name,
  Recorded, IdempotencyKey)`, and a `RecordedEvent` has no feed position **[verified by reading]** (Tarol-Net
  0.8.0-beta.2, `Effects.cs`, `QueryRows.cs`, `RecordedEvent.cs`). An effect that reads lists builds the reader from its
  public constructor and cannot wait for the projections to reach its own event, so a sync requested right after a change
  may read the lists without it.
* **Suggestion:** the event's position on `EffectContext` (or the `PositionedEvent`), and a reader for effects as reactions
  have one (`QueryRows` as a constructor or `Run` argument, created per row), so `rows.Rows<TRow>()` waits as it does in a
  reaction.
* **Meanwhile:** `GlpiSyncEffect.Rows`: `new QueryRows(reads, positions, tenant, GlobalPosition.Start, TimeSpan.Zero)`, which
  reads without waiting, as the loop of Atlas's own did before; the next run (every 15 minutes) reads what one missed.
* **Also the framework's, with no need met in Atlas yet:** a lease per effect (`ReactionOptions.Lease` is one for every
  reaction and effect) and the attempt's number on `EffectContext`; Tarol-Net #215 names both as not included. Since
  0.8.0-beta.2 the worker extends a running row's lease, so the lease need not outlast the sync (D-131).

### <a id="s97"></a>97. A search index built before the version was counted, and a refused version that is only logged

* **Met in:** D-128 (the search index version counted in `tarol.lock.json`).
* **What happens:** `@clorat/tarol` 0.8.0-beta.2 counts the index version from what is searchable (Tarol-Language D-78),
  starting at 1 in the lock. Atlas changed what is searchable in nine commits while its index stayed at version 1, so the
  first counted version is 1 too, for an index built with other members. And Tarol.Search only logs and retries an index
  version it refuses; search then answers from the old index while the host is ready **[verified by reading]**
  (Tarol-Language `docs/framework-changes.md` N-49, `docs/decisions.md` D-78's known limit).
* **Suggestion:** N-49 as Tarol-Language filed it: Tarol.Search counts the version itself from the stored fingerprint of the
  searchable members (a differing one is the next version), or at least fails the start, or shows as a readiness and health
  entry, when the version is refused.
* **Meanwhile:** `AddSearch(s => s.AddAtlas().Version += AtlasStorage.SearchIndexesBeforeTheCount)` (one, once and for
  good); `SearchVersionTests` fails without it **[verified]** (D-128). The test site's index after its next deploy is
  unverified.

### <a id="s99"></a>99. The operations snapshot polls before the read-model tables exist

* **Met in:** this pass, re-testing 15 on a new database.
* **What happens:** on the first start on an empty PostgreSQL the host logged once `warn:
  Tarol.Operations.OperationsHost[15005]` "Operations snapshot: poll 1 in a row failed, the last values are kept:
  tarol.projections.lag: PostgresException: 42P01: relation "tarol.projections" does not exist": the snapshot's first poll
  ran before a projection had prepared its storage. In one of two starts **[verified]** (the host's log, Tarol
  0.8.0-beta.2); it was logged once, and the host started.
* **Suggestion:** the snapshot waits for the read models to be prepared (or prepares the `projections` table itself, as
  `TarolStore.IsEmpty` does for the store since 54), or reads a missing table as "no lag yet" below `warn`.
* **Meanwhile:** nothing to do in Atlas; one `warn` line on a first start is expected, like the `fail` line of 15.

### <a id="s103"></a>103. A history row says an item's id, not whose it is

* **Met in:** the move to 0.8.0-beta.17 (the business area and the site a scope leaves out, on its page).
* **What happens:** since beta.16 an event's `[AuditItem]` member is the row's `item` and no field any more. For
  `SiteExcluded([property: AuditItem] Id<Site> Site, …)` the row is `event: "scope.site_excluded"`, `field: "reason"`,
  `item: "<uuid>"` **[verified]** (`/api/history` on the seeded host). The event's type knows that it is a `Site`, and
  neither the row (`item` is a plain string in the OpenAPI document) nor the generated manifest says so: `app.reads` has the
  references `areas`, `sites` and `owner` of `Scope`, and none for the members of `excludedAreas` and `excludedSites`.
  `ChangeHistory` starts the entry with the id, unless the app's `label(id)` names it, and that is given the id alone.
* **Suggestion:** Tarol.Audit: the row says the aggregate of an item that is an `Id<T>` (`itemType: "site"`, written like
  `streamType`), from the event's type. Or Tarol-Language writes it into the manifest, by event (`items:
  {"scope.site_excluded": "Site"}`), which needs no change of the log. Tarol-Svelte then hands it to `label` with the change
  (point 2 of [96](#s96)).
* **Meanwhile:** `itemIds` in `ui/src/lib/history.ts` takes the aggregates that the ids inside the aggregate's own lists
  refer to, from the generated `shapes.reads` (for a scope: business areas and sites), and the one whose list has the id names
  it. A name is never another item's, as an id is given once; the cost is reading each of these lists, whole. An item that is
  in no list a read shows keeps its id. It goes once the row or the manifest says the aggregate.

### <a id="s102"></a>102. Commands from a file: a dry run, names of what is there, every refusal

**Asked by** the import (D-146). `SeedRunner` (Tarol.Changes) already turns a file of steps into commands, with names for the items
made before. An import by a person needs three more things **[verified by reading, 0.8.0-beta.13]**:

* names of items the store already has, not only of earlier steps in the same file;
* a dry run that answers what each guard says and writes nothing;
* every step's result: it throws at the first refusal, with the steps before it committed.

**Until then** Atlas imports from the browser, through the same HTTP commands as the forms. What a guard refuses shows only when
its command is sent. Reading a spreadsheet and matching its columns to a command's inputs (`ui/src/lib/import`) is general too, and
could be Tarol-Svelte's counterpart to `csv.ts`, which only exports.

### <a id="s101"></a>101. U+0000 in a text query is a 500 on PostgreSQL

* **Met in:** D-133 (the upgrade to 0.8.0-beta.4).
* **What happens:** 0.8.0-beta.4 refuses U+0000 in what is written (400 `Text.Nul`) and answers `Find` with `None`, but a read
  with it in a text parameter still reaches PostgreSQL, which refuses it (`22021`), and is a 500: `/api/search?q=a%00b`,
  `/api/glpi-links?glpiType=a%00` (a String filter), `/api/history?field=a%00`, `?streamType=a%00` and `?actor=a%00`
  **[verified]** (the host on PostgreSQL 17). Only the request itself fails: nothing is stored, and the next one is answered.
  A caller without a role is refused before (403).
* **Suggestion:** the query binder answers 400 `Text.Nul` at the parameter, for lists, search and the change log alike.
* **Meanwhile:** nothing in Atlas; it would have to stand in front of the framework's own binding.

## Tarol-Language: open

### <a id="s27"></a>27. Generated code passes the recommended analysis

* **Met in:** step 1 (D-2).
* **What happens:** with `AnalysisLevel` `latest-recommended` and `EnforceCodeStyleInBuild` (Tarol-Net's own conventions), the
  generated context fails the build: CA1822 on an event's `On` that reads no state (`Organisation.Events.cs`, an event
  without a state change) and IDE0005 on unused usings in `Atlas.Usings.cs` **[verified]**.
* **Suggestion:** the generator writes code that passes Tarol-Net's analysis settings (a static or omitted `On`, only the
  usings a context needs), and Tarol-Language's `eng/verify-net.sh` builds with them.
* **Meanwhile:** Atlas builds with the application settings the generator is verified against.
* **Checked (2026-12-24):** open: with `AnalysisLevel` `latest-recommended`, `EnforceCodeStyleInBuild` and
  `GenerateDocumentationFile`, `net/Atlas` fails with CA1822 (26), CA1860 (18), CA1716 (6), IDE0005 (2) and CA1805 (2)
  **[verified]** (generated by `@clorat/tarol` 0.8.0-beta.2).

### <a id="s29"></a>29. `min` and `max` together write two `Range` attributes

* **Met in:** step 5 (`value ReviewDays: Int (min 30, max 1095)`).
* **What happens:** `tarol check` accepts it; the generator writes `[Range(Min = 30), Range(Max = 1095)]`, and the build fails
  with CS0579 (duplicate attribute) **[verified]**.
* **Suggestion:** merge them into one `[Range(Min = 30, Max = 1095)]`, or let `tarol check` refuse the pair and point to
  `range 30..1095`.
* **Meanwhile:** the model writes `range 30..1095`, the form the skill documents.
* **Checked (2026-12-24):** open: `(min 30, max 1095)` passes `check` and still writes `[Range(Min = 30), Range(Max =
  1095)]`, CS0579 **[verified]** (0.8.0-beta.2).

### <a id="s30"></a>30. `null` for an optional reference in a model test

* **Met in:** step 6′ (D-17, `regime <- null` in a test of `RecordRequirement`).
* **What happens:** `tarol check` accepts `regime <- null` for a `Regime?` input, and the generated test passes `null` where
  the command takes `Option<Id<Regime>>`: CS1503, the tests don't build **[verified]** (`@clorat/tarol` 0.1.0-preview.25).
* **Suggestion:** generate `Option.None` for `null`, as for an optional input that is left out; or refuse `null` in `check`.
* **Meanwhile:** the tests leave optional inputs out instead of setting them to `null`.
* **Checked (2026-12-24):** open for a reference: `regime <- null` passes `check` and the generated test passes `null` for
  `Option<Id<Regime>>`, CS1503 **[verified]** (0.8.0-beta.2). An optional value takes it: `units <- null` in
  `model/tests.tarol` builds.

### <a id="s31"></a>31. A field named `result` hides the `Result` type

* **Met in:** step K2 (D-18, `result: Description?` on `Objective`).
* **What happens:** `tarol check` accepts the field; the generated aggregate gets a property `Result` that hides the
  `Result` type in its own methods, and `Result.Success(…)` no longer builds (CS1061 on `Option<Description>`)
  **[verified]** (`@clorat/tarol` 0.1.0-preview.25).
* **Suggestion:** write `global::Tarol…Result` in generated code, or let `check` refuse field names that clash with types
  the generated code uses.
* **Meanwhile:** the field is `outcome`.
* **Checked (2026-12-24):** open: with `outcome` named `result`, `check` passes and `Objective.Aggregate.cs` fails with
  CS1061 **[verified]** (0.8.0-beta.2).

### <a id="s33"></a>33. An enum member in an upcast

* **Met in:** D-19 (`kind <- ValueCreating` for `ProcessKind`).
* **What happens:** an upcast step takes only a literal, so `kind <- ValueCreating` doesn't parse; `kind <- "ValueCreating"`
  passes `check` and writes the string into the payload, but a misspelt member would pass too and fail only when the event
  is read **[verified]**.
* **Suggestion:** allow `Kind.Member` (or a bare member) in an upcast step and check it against the field's enum.
* **Meanwhile:** the string, covered by `UpcastTests.AProcessDefinedBeforeDomainsIsValueCreatingForNoDomain`.
* **Checked (2026-12-24):** open: `kind <- ValueCreating` and `kind <- ProcessKind.ValueCreating` are parse errors, and the
  misspelt `kind <- "ValueCreatin"` passes `check` **[verified]** (0.8.0-beta.2). Tarol-Language's D-77 names it as not
  built.

### <a id="s35"></a>35. A list can't show a name from a reference to its own aggregate

* **Met in:** D-20 (the Spaces list's *Part of*, a `Space?` on `Space`).
* **What happens:** `columns … parent, parent.name` is refused: "a list copies from another list's row, not its own"
  **[verified]**. The web app resolves the id to the name in the row, so the page reads right **[verified]** (screenshot
  `spaces.png`), but the server's row has no name to sort, search or filter by.
* **Suggestion:** allow copying a column from the list's own rows (projected in the same handler), at least for a name.
* **Meanwhile:** the `parent` column alone.
* **Checked (2026-12-24):** open: `runsOn.name` on the Hosts list is refused with the same text **[verified]**
  (0.8.0-beta.2).

### <a id="s38"></a>38. A Bool expected in a model test generates `Assert.Equal(true, …)`, which xUnit refuses

* **Met in:** D-22 (`then emits Recorded { … addressed <- true … }`); again in step G3b1 (D-47, a sync run's `dryRun`).
* **What happens:** the generated test asserts `Assert.Equal(true, recorded5.Addressed)`; the build refuses it with
  xUnit2004 (warnings are errors) **[verified]**.
* **Suggestion:** emit `Assert.True` / `Assert.False` for a boolean literal.
* **Meanwhile:** the test leaves the boolean out of its `then emits`.
* **Met again in:** D-69 (suggestion 72, merged here; it stood under Tarol-Svelte, but the test generator is
  Tarol-Language's): `then emits ChangeChecked { changeDone <- true }` and `then list GlpiLinks row link { changeDone <-
  false }` generate `Assert.Equal(true, …)` / `Assert.Equal(false, …)`; those tests check the Bool through the finding it
  drives.
* **Checked (2026-12-24):** open: `then emits Recorded { addressed <- true }` generates `Assert.Equal(true,
  recorded3.Addressed)`, xUnit2004 **[verified]** (0.8.0-beta.2).

### <a id="s39"></a>39. An aggregate can't be retired

* **Met in:** D-24 (issues and people taken out).
* **What happens:** `tarol.lock.json` refuses a model without an aggregate's stored events; removing `Issue` and `Person`
  fails `tarol check` until each event stays declared **[verified]**.
* **Suggestion:** `retired aggregate Issue` (or `retired event …`): the stored events are still read and skipped on replay,
  with no generated record, command, list or route, and the lock records the retirement.
* **Meanwhile:** `model/removed.tarol` keeps `Issue` and `Person` as aggregates with only their events, each a version 2
  whose upcast drops every field.
* **Checked (2026-12-24):** open: `retired aggregate` is a parse error **[verified]** (0.8.0-beta.2); Tarol-Language's D-77
  names retiring an event or aggregate as not built. `model/removed.tarol` stays.

### <a id="s40"></a>40. A command can ask only one list

* **Met in:** D-26 (a technical system's parts); again in D-52 (disbanding a team asks its open sites, so it can't also
  refuse while active teams are part of it or report to it; one guard over Teams can't name two columns either).
* **What happens:** `RetireTechnicalSystem` already refuses while a process needs the system (`not any(SystemNeeds where …)`);
  a second guard `not any(TechnicalSystems where parent == this and state != Retired)` is refused: "its guards ask 2 reverse
  questions …; a command asks one before it decides" **[verified]**. The skill lists it in `cannot-say.md` as not filed.
* **Suggestion:** allow a guard per list (each a count of one list), or one guard over two lists.
* **Meanwhile:** the needs keep the guard; a part in use of a retired system is a to-do on the overview (since D-31 the
  finding `part-of-retired-system`, computed by the server).
* **Met again in:** D-27. Retiring a device, an application or a data store should be refused while an active interface
  connects it, but an interface refers to a component from either side, and a reverse question must name one column:
  `any(Interfaces where (fromDevice == this or toDevice == this) and …)` is refused with "name the one column of Interfaces
  that refers to this" **[verified]**. Two guards, one per side, would ask two reverse questions, which is refused as above **[verified by reading]**.
* **Meanwhile (D-27):** an active interface that connects a retired component is a to-do on the overview (since D-31 six
  findings `interface-{from,to}-retired-{device,app,store}`, one per end; an application or data store on a retired host is
  still computed by the app, 53).
* **Checked (2026-12-24):** open: a second guard that asks a list is refused with the same text **[verified]**
  (0.8.0-beta.2).

### <a id="s41"></a>41. A reference names one aggregate

* **Met in:** D-27 (interfaces between devices, applications and data stores).
* **What happens:** a field's type is one aggregate (`fromDevice: Device?`); there is no reference to "one of Device,
  Application or DataStore" **[verified by reading]** (the `tarol-model` skill names no such type).
* **Suggestion:** a reference to one of several aggregates, e.g. `from: Device | Application | DataStore`, stored as kind and
  id, shown as one column with one link, with `any(Interfaces where from == this)` working for each of them.
* **Meanwhile:** an interface has six optional ends (`fromDevice`, `fromApplication`, `fromDataStore`, `toDevice`, …), with
  guards that exactly one is set on each side (`OneSource`, `OneTarget`) and that the two differ (`SameComponent`). The
  interfaces list therefore shows six end columns, each mostly a dash, and is wider than the screen
  (CI's screenshot `interfaces.png`).
* **Checked (2026-12-24):** open: `routedBy: Equipment | Host` is a parse error **[verified]** (0.8.0-beta.2).

### <a id="s42"></a>42. A guard can't read an optional reference's fields

* **Met in:** D-28 (hosts).
* **What happens:** `AddHost` reads `Host at input.runsOn` and `OperatingSystem at input.operatingSystem`, both optional;
  `input.runsOn == null or Host.state == Host.InUse` is refused: "Host is read at an optional input and may be absent; make
  the input required to use its fields" **[verified]**. The guard is already written to hold when the input is absent.
* **Suggestion:** allow the fields where the guard first tests the input against `null` (`x == null or X.field …`), as a
  finding already does for an optional reference.
* **Meanwhile:** the host underneath and the operating system must exist but may be retired; a host in use on a retired host
  is a to-do on the overview (since D-31 the finding `host-on-retired-host`).
* **Checked (2026-12-24):** open: `input.runsOn == null or Host.state == Host.InUse` in `MoveHost` is refused with the same
  text **[verified]** (0.8.0-beta.2).

### <a id="s43"></a>43. A guard can't name the aggregate itself

* **Met in:** D-28 (moving a host). **Met again in:** D-89 (a process delivering to itself; reported by the to-do
  `process-delivers-to-itself` instead of refused).
* **What happens:** `MoveHost` can't refuse a host running on itself: `input.runsOn != this` is refused with "unknown name
  this" **[verified]**; `this` exists only inside a reverse question.
* **Suggestion:** `this` (the aggregate's id) in every guard of a command `on` an aggregate.
* **Meanwhile:** the protection rollup stops at a host already on its path.
* **Checked (2026-12-24):** open: `input.runsOn != this` in `MoveHost` is refused, "unknown name this" **[verified]**
  (0.8.0-beta.2).

### <a id="s44"></a>44. A copied column can't carry its own label

* **Met in:** D-28 (the hosts list).
* **What happens:** a copy is labelled with its reference's label, so `operatingSystem.name` and
  `operatingSystem.endOfSupport` both show "Operating system" **[verified]** (screenshot before the fix). Renaming the copy
  (`… as endOfSupport`) keeps the header; `as endOfSupport en "End of support"` is refused by the grammar **[verified]**.
* **Suggestion:** label a copy by the copied field's label, or allow `as x en "…" de "…"` on a copy.
* **Meanwhile:** the hosts list leaves out the end of support; it is on the operating system's page and in the Due texts.
* **Checked (2026-12-24):** open: `operatingSystem.endOfSupport as endOfSupport en "End of support"` is a parse error
  **[verified]** (0.8.0-beta.2); what the copy is headed without it was not looked at again.

### <a id="s45"></a>45. A rollup through a hierarchy or a second reference

* **Met in:** D-29 (the max rollups of 36).
* **What happens:** a `max` follows one reference of the counted list (`by space`). What an item earns beyond its own needs
  is not one reference away **[verified by reading]** (Tarol-Language D-59 "not chosen: a transitive rollup over
  `Space.parent`"; Tarol-Net §26.2 "asked, not built"):
  * a space: the spaces inside it (`Space.parent`, recursively), and the needs of its type by an active process whose sites
    include the space's site (a second reference and a list column of the process);
  * a technical system: its parts (`TechnicalSystem.parent`, recursively);
  * a host (D-28): the systems of the applications and data stores on it (a list of hosts on the component), a part's
    whole when nothing needs the part, and the hosts that run on it (`Host.runsOn`, recursively).
* **Suggestion:** Tarol-Net's proposed `Within` (§26.2): `max Needs.protection by space within parent` for the hierarchies;
  for the type needs and hosts, a rollup over a rollup (`max Spaces.protection …`) or a `by` through a copied reference.
* **Meanwhile:** `ui/src/lib/protection.ts` takes each item's own maximum from the list and adds only those paths; its
  tests fail once on purpose when the list's value is ignored. The lists show "needed" (own needs), the Protection needs
  page what an item earns.
* **Done (D-34), the hierarchy:** Tarol-Language D-63 and Tarol-Net §27 (`within parent`, `Within`/`WithinWhere`) in
  0.1.0-preview.27. The Spaces list (version 4) keeps the highest level over the active spaces inside a space, the
  TechnicalSystems list (version 4) the highest C/I/A over a system's parts in use, to any depth; four model tests (`then
  list … row`) fail without `Within` or without `WithinWhere` in the generated rows **[verified]**. The second reference (a
  space's type needs at the process's sites) and the hosts are open as 55.
* **Met again in:** step 10² (D-43): a vendor earns what its contracts cover. `VendorProtection` keeps the systems, hosts and
  spaces (rollups over rollups); an application, data store or device earns its system's, two references away (the contract's
  list of components, then the component's system), and a host what a part nothing needs adds to it: the protection needs page
  adds both; its unit test fails without them.
* **Checked (2026-12-24):** what is left is the last paragraph: a value two references away and a part covered by its whole,
  in `cannot-say.md` as N-43 ("the nearest row above with a value") **[verified by reading]** (0.8.0-beta.2);
  `protection.ts` still adds both.

### <a id="s53"></a>53. The overview's to-dos a finding can't say yet

* **Met in:** D-31 (the to-dos moved into the model).
* **What happens:** three to-dos stay in the browser (computed over one page of at most 200 rows until D-130, 47) and are tested only by
  unit tests **[verified by reading]**:
  * a business domain without an active value-creating process: processes name their domains in a list, so the question is
    a reverse question by a list of references (`not any(BusinessProcesses where domains has d …)`), N-23 in the skill's
    `cannot-say.md`; a subdomain's processes count toward its domain besides (D-25);
  * an area or site a scope has neither taken in nor left out: a finding about a pair (scope and area), over every active
    area, not about one aggregate;
  * an application or data store in use on a retired host: they name their hosts in a list (N-23 again).
* **Suggestion:** a reverse question through a list column (`any(L where domains contains d …)`), and findings about the
  elements of a list against another list (or a `for each` in a finding).
* **Meanwhile:** `landscape.ts` (`businessToDos`), `scope.ts` (`undecided`) and `hosts.ts` (`onRetiredHosts`) in the app.
  Since D-130 they are computed over the whole lists (`all()`), no longer over one page of 200 rows; they are still the
  browser's, not the server's.
* **Checked (2026-12-24):** open: a reverse question by a list of references is still in `cannot-say.md` (N-23), a finding
  about a pair has no entry there **[verified by reading]** (0.8.0-beta.2). What changed is the browser's side: whole lists
  since D-130.

### <a id="s58"></a>58. A model test can't expect a value's own rule

* **Met in:** step 10¹ (`value Units: Int (min 1)`, D-42).
* **What happens:** `then error "Units.Min"` generates `Assert.IsType<Error>`, but the pipeline answers a value's rule as
  `Invalid` with the code `Range` **[verified]**; only an error the model declares `invalid` is checked as `Invalid`.
* **Suggestion:** `then invalid <field> [code]` (or `then error "Range" at units`) for a value's own rule.
* **Meanwhile:** `FleetUnitsTests` (hand-written) runs the generated pipeline and expects `Invalid` with `Range`.
* **Checked (2026-12-24):** open: `then error "Units.Min"` and `then error "Range"` both generate `Assert.IsType<Error>`,
  and `then invalid units` is a parse error **[verified]** (generated, not run, 0.8.0-beta.2).

### <a id="s59"></a>59. A view can't show a field of the aggregate a reference names

* **Met in:** step 10¹ (a system located in a fleet, D-42).
* **What happens:** `view TechnicalSystemDetails of TechnicalSystem { shows all, location.units }` is refused by the parser
  **[verified]**; a list's copy (`location.units`) is the only way, and its header is the reference's label (suggestion 44).
* **Suggestion:** `shows location.units as fleet en "Units of the fleet"`, `shows location.site`, read from the referenced
  aggregate's list like a copy.
* **Meanwhile:** the system's page links the space it is located in, whose page shows its fleet and home site.
* **Checked (2026-12-24):** open: `shows … location.units` is a parse error **[verified]** (0.8.0-beta.2).

### <a id="s60"></a>60. A contract can't ask whether what it covers is still in use

* **Met in:** step 10² (D-43, a contract that ran out while what it covers is in use).
* **What happens:** a contract covers lists of references (`systems: List<TechnicalSystem>`, …). On its list,
  `count TechnicalSystems by id on systems where state == InUse` is refused ("systems is no reference (it is
  List<TechnicalSystem>); on names a reference of this row"), and a finding about the system can't ask the contracts back
  (`any(Contracts where systems == s …)`: "a reverse question by one isn't offered yet") **[verified]**. Tarol-Language knows
  the second (N-23 in the skill's `cannot-say.md`).
* **Suggestion:** `by id on <list column>` for a rollup (the rows the row's list names), and a reverse question through a list
  column (`any(Contracts where systems has s …)`).
* **Meanwhile:** `contract-ran-out` is due for every contract in force past its end; the contract's page shows what it covers.
* **Checked (2026-12-24):** open: `count TechnicalSystems by id on systems` on SystemContracts is refused with the same text
  **[verified]** (0.8.0-beta.2).

### <a id="s61"></a>61. `field <- null` on an optional value field in `emits` doesn't build

* **Met in:** step 10² (D-43, a new system without the vendor noted as text); again in step G3b1 (D-47, a GLPI link's
  note once the item is written).
* **What happens:** `emits Added from input { vendorText <- null }` with `vendorText: Manufacturer?` passes `tarol check` and
  generates `Manufacturer.Create(default)`, which fails with CS8625 **[verified]**; `parent <- null` on a reference generates
  `default` and builds.
* **Suggestion:** generate `Option.None` for `null` on any optional field.
* **Meanwhile:** the field is left out of `emits`: an optional field left out is absent (`Option.None`) **[verified]**.
* **Met again in:** D-84 (suggestion 83, merged here): `TreatRisk` was to clear an earlier acceptance with `emits Treated
  from input { justification <- null }`, which generates `RiskText.Create(default)` (CS8625, Tarol 0.1.0-preview.31). A
  treatment therefore leaves the acceptance's fields as a record; they apply only while the treatment is *Accept*.
* **Checked (2026-12-24):** open: `vendorText <- null` in `AddTechnicalSystem`'s `emits` passes `check` and generates
  `Manufacturer.Create(default)`, CS8625 **[verified]** (0.8.0-beta.2).

### <a id="s62"></a>62. `orStart` begins an aggregate from its required inputs only

* **Met in:** step G3b1 (D-47, `RecordGlpiWrite on GlpiLink key (input.item) orStart`).
* **What happens:** the generated start raises the start event with `default` for the command's optional inputs
  (`new Started(item, name, default, default, glpiType, checkedAt)` for `site: Site?` and `space: Space?`), so a link
  started by its first record loses them **[verified by reading]** the generated `GlpiLink.Aggregate.cs`.
* **Suggestion:** pass every input the start event has a field for, optional ones included.
* **Meanwhile:** the record events carry `site` and `space` too, so the first record sets them.
* **Checked (2026-12-24):** open: the generated `GlpiLink.Aggregate.cs` still raises `new Started(item, name, default,
  default, glpiType, checkedAt)` **[verified by reading]** (0.8.0-beta.2).

### <a id="s65"></a>65. A guard can't check that a tree has no loop

* **Met in:** D-52 (a team inside a team, a team that reports to another).
* **What happens:** a command that sets a self-reference (`partOf: Team`, `reportsTo: Team`) can't refuse a value that is the
  item itself or below it: a guard can't name the aggregate itself (43), and no expression walks a reference upwards.
  `within parent` exists for list rollups only **[verified]** (`tarol check`, Tarol 0.1.0-preview.29).
* **Suggestion:** `guard notBelow: input.partOf not within this by partOf raises …`, or a `tree by partOf` declaration that
  refuses loops in every command setting it.
* **Meanwhile:** a team's parent is set when it is formed (`FormSubTeam`) and never changed, so its tree can't loop; whom a team
  reports to can loop, and the organigram stops at a loop (D-52).
* **Checked (2026-12-24):** open: a guard still can't name the item itself (43, **[verified]** on 0.8.0-beta.2); that no
  expression walks a reference upwards was not tried again.

### <a id="s68"></a>68. An aggregate can't be renamed keeping its stored names

* **Met in:** D-59 (`ManagementRole` becomes the general Role of D-58).
* **What happens:** an aggregate's name is its stream type and its events' stored names, so renaming it in the model starts new
  streams and leaves the stored events unread; `version n` and `upcast` change an event's shape, not its aggregate's name
  **[verified by reading]** (the generated stream and event type names, Tarol 0.1.0-preview.29).
* **Suggestion:** `aggregate Role formerly ManagementRole { … }`, reading the old stream and event names and writing the new.
* **Meanwhile:** the aggregate keeps its old name; the screens and texts say *role*.
* **Checked (2026-12-24):** open: Tarol-Language's D-77 names renaming an event or aggregate as not built **[verified by
  reading]** (0.8.0-beta.2).

### <a id="s69"></a>69. A finding can't ask two lists joined by "or"

* **Met in:** D-61 (a role's access review is due when it grants an application *or* a space).
* **What happens:** `any(ApplicationAccesses where role == r …) or any(SpaceAccesses where role == r …)` is refused: a reverse
  question stands on its own, joined by `and` **[verified]** (`tarol check`, Tarol 0.1.0-preview.29).
* **Suggestion:** read each reverse question as its own rollup column and allow `or` between them, as between plain columns.
* **Meanwhile:** every active role is due for its access review, whether it grants anything or not.
* **Checked (2026-12-24):** open: `… and (any(ApplicationAccesses where role == r) or any(SpaceAccesses where role == r))`
  is refused, "a reverse question stands in when on its own, joined to the rest by and" **[verified]** (0.8.0-beta.2).

### <a id="s70"></a>70. A finding can't reach a value derived in another aggregate's list

* **Met in:** D-61 (a role is reviewed half-yearly when it grants something of high protection, D-58 R-7).
* **What happens:** an application's or a space's protection is derived in lists (D-29, D-63); a finding about the role
  reads the role and, through one reference, its fields, but no list column of an item its grants name **[verified by
  reading]** (findings reference, Tarol 0.1.0-preview.29).
* **Suggestion:** a finding (or a list rollup) that reads a column of another list through a reference: `max(ApplicationAccesses
  where role == r, a => a.application.system.confidentiality)`.
* **Meanwhile:** the owner team chooses the days to the next review at each review: 365, or 182 for such a role.
* **Checked (2026-12-24):** open **[verified by reading]** (the skill's findings reference, 0.8.0-beta.2): a finding reads
  the item's fields and, through one or two references, fields a list copies; no rollup column of another list.

### <a id="s73"></a>73. A view can't show a note under a condition

* **Met in:** D-70 (virtualization clusters).
* **What happens:** a cluster's page should say that GLPI's impact graph knows no HA or vMotion. A view has its fields and its
  `related` lists, nothing that shows a text, let alone one only when `kind == Cluster` **[verified]** (`tarol check`, Tarol
  0.1.0-preview.29; the generated detail page has no slot for the app either). Likewise a `related` list shows on every
  host's page, a physical server's too, where *Members* is always empty.
* **Suggestion:** `note when kind == Cluster en "…" de "…"` in a view, and `related … when <condition>`.
* **Meanwhile:** the note is in the label of the related list *Members*, and *Runs* says "(a cluster: its virtual
  machines)"; both show on every host's page.
* **Checked (2026-12-24):** open: `note when …` in a view and `related … when …` are parse errors **[verified]**
  (0.8.0-beta.2).

### <a id="s75"></a>75. A finding can't ask through a list of references

* **Met in:** D-73 (frameworks), D-75 (a host single-homed for power or the network: it depends on equipment, but on
  both of no redundant pair), D-81 (a service account in use that names a retired application: the finding is about the
  application, `implemented in code` over the Applications list's `count Accounts by usedByApplications`), D-84 (whether a
  risk requires action by each of its regimes' thresholds: the page Risks works it out; the server's to-do is a risk without a
  decision), D-90 (a flow carrying personal data from or to a process without a legal basis: the page Record of processing
  says it; not on the overview), D-99 (an interface whose end runs on a host in no segment, and the zones an interface
  crosses: through an application's hosts and each host's segments; the page Network plan works it out), D-100 (a flow
  crossing zones without a firewall rule, a rule no flow needs: worked out on the network plan and on the overview), D-102
  (a site with one WAN link, a site whose WAN links end at one device without a partner, a device routing segments alone:
  on the topology page and the overview).
* **What happens:** an application names the frameworks it is built on (`frameworks: List<Framework>`); "an application in
  use on a framework whose support has ended" is refused both ways **[verified]** (`tarol check`, Tarol 0.1.0-preview.29):
  `any(a.frameworks, f => f.endOfSupport < today)` reads a reference in a list's element, and
  `any(Applications where frameworks == f and state == InUse)` is a reverse question by a list of references (N-23). A
  list may count by it (`count Applications by frameworks`), a finding may not.
* **Suggestion:** let a finding's row keep a rollup over a list of references, as a list's does: the reverse question by one,
  or `min(a.frameworks, f => f.endOfSupport)` kept in step like a copied column.
* **Meanwhile:** the due rule is per framework (`framework-out-of-support`, `framework-support-ending`): a framework in use
  past or near its end of support; its page lists the applications built on it, and the Frameworks list counts them.
* **Checked (2026-12-24):** open: both ways are in `cannot-say.md`, the reverse question by a list of references as N-23 and
  a finding over a reference in a list's element as "not filed" **[verified by reading]** (0.8.0-beta.2).

### <a id="s76"></a>76. A rollup can't follow a chain of a list of references

* **Met in:** D-74 (equipment).
* **What happens:** equipment depends on equipment (`dependsOn: List<Equipment>`: a switch on a PDU, a PDU on a UPS), and
  protection flows down the chain. `max … within parent` follows one reference of the row's own aggregate; over a list of
  references it is refused, so `EquipmentProtection` keeps only what the hosts that depend directly on a piece earn
  **[verified]** (`tarol check`, Tarol 0.1.0-preview.29).
* **Suggestion:** `max X.c by dependsOn within dependsOn [where …]`: also the rows that depend on the rows that depend on this
  one, to any depth, stopping at a loop.
* **Meanwhile:** the protection needs page follows the chain (`protection.ts`), from the server's rows.
* **Checked (2026-12-24):** open: `cannot-say.md` lists a rollup "transitive over links" under N-23; `within` is for a tree
  of the row's own aggregate **[verified by reading]** (0.8.0-beta.2).

### <a id="s77"></a>77. A finding can't ask whether another aggregate pairs two of its references

* **Met in:** D-80 (GDPR).
* **What happens:** "personal data an interface carries into a data store that doesn't declare storing it": for each
  category in `i.data` that is personal, is there a `DataStorage` with `dataStore == i.toDataStore` and `category == d`?
  Both ways are refused **[verified]** (`tarol check`, Tarol 0.1.0-preview.31):
  `any(i.data, d => d.personal and not any(DataStorages where dataStore == i.toDataStore and category == d …))` reads a
  reference in a list's element, and `not any(DataStorages where dataStore == i.toDataStore …)` ties no column to `i`.
* **Suggestion:** a reverse question tied through a reference of the item (`where dataStore == i.toDataStore`), and over
  the elements of a list of references (`for each d in i.data: …`), kept in step like a list's rollup.
* **Meanwhile:** the GDPR page works it out from the lists and says so (`gdpr.ts`); it is not on the overview.
* **Checked (2026-12-24):** open **[verified by reading]** (`cannot-say.md`, 0.8.0-beta.2: a finding over a reference in a
  list's element is "not filed").

### <a id="s78"></a>78. `x == null or not x` on an optional Bool input generates C# that doesn't build

* **Met in:** D-80 (`DefineDataCategory`'s optional `personal` and `special`).
* **What happens:** `guard specialIsPersonal: input.special == null or not input.special or …` is clean in `tarol check`,
  which reads `input.special` as present after the check, but the generated C# writes `!special` on a `bool?` (CS0019)
  **[verified]** (Tarol 0.1.0-preview.31).
* **Suggestion:** emit `.Value` after a null check joined by `or`, as for `if x != null then x else …`.
* **Meanwhile:** the guards say it with `if input.special != null then … else true`, which builds.
* **Checked (2026-12-24):** open: `input.special == null or not input.special or …` passes `check` and generates `special is
  null || !special || …` on a `bool?`, CS0019 **[verified]** (0.8.0-beta.2).

### <a id="s80"></a>80. The hole of a finding `implemented in code` is read while the rules list initialises

* **Met in:** D-81 (`application-used-by-account`).
* **What happens:** the generator declares `public static partial FindingRule ApplicationUsedByAccount { get; }` and reads it
  in `Rules { get; } = [ …, ApplicationUsedByAccount, … ]`, a static initialiser of another part of the class. A partial
  property can't have an initialiser (CS8050), and a static field in another part is initialised in an order C# leaves
  open, so `Rules` may hold `null` **[verified by reading]** (C# spec, static field initialisation across partial
  declarations); the hole's comment doesn't say how to implement it.
* **Suggestion:** read the holes when `Rules` is first used (a getter, or a `Lazy`), and say in the comment how to write one.
* **Meanwhile:** the rule sits in a nested holder class, initialised on first use (`AtlasFindings.ApplicationUsedByAccount.cs`).
* **Checked (2026-12-24):** open: the generated `Atlas.Findings.cs` still reads `ApplicationUsedByAccount` in the
  initialiser of `Rules` and declares it `static partial … { get; }` **[verified by reading]** (0.8.0-beta.2).

### <a id="s81"></a>81. An upcast can only assign literals

* **Met in:** D-83 (a host's, equipment's, data store's and account's enum kind was to become a configurable type).
* **What happens:** `upcast from 1 { kind <- if ports != null then "Automatic" else "Paper" }` is a parse error
  **[verified]** (Tarol 0.1.0-preview.31): an upcast assigns a literal or renames a field. So a stored event can't be read
  with a value derived from its own fields, and an enum can't become a reference to the configured item that stands for it.
* **Suggestion:** expressions over the old event's fields in an upcast (`if`, a `rule`), and a way to name a configured
  item by its key (`HostType key "Virtual"`), so an enum can turn into a reference without touching the store.
* **Meanwhile:** the asset keeps its kind as the type's behaviour; its type is a reference of its own, set by a change.
* **Checked (2026-12-24):** open: `kind <- if … then … else …` in an upcast is a parse error **[verified]** (0.8.0-beta.2);
  Tarol-Language's D-77 names expressions over the old payload as not built.

### <a id="s82"></a>82. A list filters only by a column it shows

* **Met in:** D-83 (the hosts' and spaces' characteristics).
* **What happens:** `filter characteristics` without the column is refused ("filter characteristics is no column"
  **[verified]**), and a page's `related … by characteristics` needs that filter. The Hosts and Spaces lists are as wide
  as 1440 px allow (their e2e width checks), so a column more doesn't fit (upstream suggestion 50).
* **Suggestion:** a filter by a field the list keeps but doesn't show (a hidden column).
* **Meanwhile:** narrow lists of their own, HostCharacteristics, SpaceCharacteristics and TechnicalSystemCharacteristics, for the
  characteristic's page; the Hosts list gave up its region column for the type.
* **Checked (2026-12-24):** open: `filter region` on the Hosts list is refused, "filter region is no column" **[verified]**
  (0.8.0-beta.2).

### <a id="s85"></a>85. `unique` over an optional field

* **Met in:** D-95 (a VLAN id is taken once per site; a cloud segment has neither).
* **What happens:** `unique (site, vlan) raises VlanTaken released in Retired` is refused: a key's fields are required
  **[verified by reading]** the aggregates reference ("Its fields are required, single, not `pii`"). A segment's site and VLAN
  are optional, so the model can't say that HAM has one VLAN 20.
* **Suggestion:** a key with optional fields claims nothing while one of them is empty (as a SQL unique index treats `NULL`).
* **Meanwhile:** nothing refuses a second VLAN 20 at the same site; the Segments list filters by site and shows the VLAN.
* **Checked (2026-12-24):** open: `unique (site, vlan)` on Segment is refused, "site is optional; a key's fields are
  required" **[verified]** (0.8.0-beta.2).

### <a id="s91"></a>91. Comparing two optional values

* **Met in:** D-122 (`ReconnectInterface`: the same ends again should change nothing).
* **What happens:** `skip when fromDevice == input.fromDevice and …` is refused: "compare an optional value with null"
  **[verified]** (`tarol check`, Tarol 0.1.0-preview.33); an optional is compared only with `null`.
* **Suggestion:** `==` and `!=` between two optionals of the same type, absent equal to absent, so a command can skip when
  optional inputs equal the state.
* **Meanwhile:** *Reconnect* records the same ends again as an event; the table sends it only when an end changed.
* **Checked (2026-12-24):** open: `skip when fromDevice == input.fromDevice` (a reference) and `fromExternal ==
  input.fromExternal` (a value) are refused with the same text **[verified]** (0.8.0-beta.2). Two lists compare since
  0.8.0-beta.2 (their elements, in order; D-128), two optionals still don't.

### <a id="s92"></a>92. A new keyword takes a name the model already uses, and the changelog doesn't say so

* **Met in:** D-128 (the upgrade from 0.1.0-preview.33 to 0.8.0-beta.2).
* **What happens:** `later` became a keyword with the model tests' `later 1 d` (0.1.0-preview.34). Atlas's guard `later` in
  `RenewContract` then stops `tarol check` with nine parser errors on its line (`Expecting token of type 'ID' but found
  'later'`, `Could not resolve reference to Typeable named 'ends'`, …), none of which says that the name is a keyword now
  **[verified]**. The changelog names `Photo` as a new keyword (0.1.0-preview.35), not `later`.
* **Suggestion:** let a keyword that only begins a test step stay a name elsewhere (a guard's, a field's), as the grammar
  does for other words; or say "`later` is a keyword: rename it" in one diagnostic; and list every new keyword in the
  changelog's upgrade line.
* **Meanwhile:** the guard is named `laterEnd`. A guard's name is in no generated file; the error clients see
  (`Contract.RenewalNotLater`) is the same.
* **Checked (2026-12-24):** open: a guard named `later` still gives the nine parser errors **[verified]** (0.8.0-beta.2).

## Tarol-Svelte: open

### <a id="s46"></a>46. Reload: read every open query again

* **Met in:** step 1.
* **What happens:** without push, another person's change shows only after a new read. `client.invalidate()` drops the
  cache but no query reads again; `Query.refresh()` exists per query, but ScreenApp's pages own theirs.
* **Suggestion:** `refreshAll()` on the Tarol-Svelte context (or `ScreenApp`'s own Reload action) that reads every mounted
  query again.
* **Meanwhile:** the header's Reload reloads the page.
* **Checked (2026-12-24):** open: neither tarol-svelte nor tarol-components exports a way to read every mounted query again
  **[verified by reading]** (0.8.0-beta.2).

### <a id="s49"></a>49. A link from a generated detail page, and a print layout

* **Met in:** step 4 (the scope statement, D-12).
* **What happens:** `ScreenApp` (0.1.0-preview.25) takes the app's own routes, navigation entries and icons, but nothing for a
  generated detail page: the scope's page can't link its statement **[verified by reading]** (`ScreenAppProps`). `AppShell` has
  no print styles: a printed page carries the header and the menu **[verified]** (print emulation before the app's rule).
* **Suggestion:** a per-view slot (`asides={{ ScopeDetails: snippet }}` with the record) for links and summaries beside a detail;
  `@media print` in `AppShell` that leaves the main content alone.
* **Meanwhile:** a *Scope statements* entry in the Context menu lists the statements; `app.css` hides the header and the
  menu when printing.
* **Checked (2026-12-24):** the slot exists: `ScreenApp` takes `asides` (a snippet per view with the record; in
  Tarol-Svelte's changelog since 0.1.0-preview.15, so the "nothing" above was wrong), and Atlas uses it for the change
  history since D-132. The scope's page still links no statement: that is Atlas's to do now, not the framework's. Open: no
  `@media print` in any Tarol-Svelte package **[verified by reading]** (0.8.0-beta.2); `app.css` keeps its rule. An aside
  given later is not shown (96, point 5).

### <a id="s50"></a>50. A list's less important columns, at a narrower width

* **Met in:** step 7¹¹ (the technical systems list, D-30).
* **What happens:** a generated list shows every column of the model's `columns` on one line; `DataTable` wraps the table in
  `.t-table-scroll` (`overflow-x: auto`) and headers don't break (`white-space: nowrap`) **[verified by reading]**
  (`@clorat/tarol-components` 0.1.0-preview.26). With ten columns, the technical systems list was 1277 px wide in a 1180 px
  frame at 1440 px: the last column sat behind a sideways scroll **[verified]**. `Column.wrap` lets a cell break, but only in a
  hand-written `ListScreen`; `ScreenApp` takes no column options, and its `cells` override changes a cell, not a header.
* **Suggestion:** a priority per column (in the model's list, `columns … vendor secondary`, or a `ScreenApp` option), whose
  columns the table hides below a width and offers back through a column menu; and headers that may break onto two lines.
* **Meanwhile:** the three protection columns are headed by their name alone (D-30), so all ten fit at 1440 px.
* **Met again in:** step 10¹ (D-42): with the location, units and ISO 27001 columns the technical systems list was 1907 px
  wide in its 1180 px frame, the spaces list 1423 px. The vendor left the technical systems list, location and units moved
  to their own list on the space's page, and both lists' labels are short; both fit exactly **[verified]**.
* **Checked (2026-12-24):** open: `DataTable` has `wrap` per cell and `white-space: nowrap` on headers, no priority and no
  column menu; `ScreenApp` takes no column options **[verified by reading]** (0.8.0-beta.2).

### <a id="s66"></a>66. A tree view of a self-reference

* **Met in:** D-52 (the organigram: which team reports to which; a team's teams inside).
* **What happens:** a screen shows a list or a view; a list of its own aggregate can't show a reference's name either
  (Tarol-Language 35), and nothing draws rows as a tree by a reference to their own kind **[verified by reading]** the
  screens reference.
* **Suggestion:** `shows Teams as tree by reportsTo` (and `by partOf`): rows nested under the row they name, with a loop shown
  once.
* **Meanwhile:** the Teams list has the columns *Part of* and *Reports to*, and a team's page lists *Teams inside* and
  *Reporting to it*.
* **Checked (2026-12-24):** open: tarol-components has no tree and the screens grammar no `as tree` **[verified by
  reading]** (0.8.0-beta.2).

### <a id="s86"></a>86. A graph of references

* **Met in:** D-95 (the network: segments, zones and later the links between switches, routers and firewalls); first wanted
  for the process landscape's handovers (D-89, "drawing them as arrows … is left for later").
* **What happens:** a screen shows lists and views; the model has no word that draws rows as nodes and a reference between
  them as an edge **[verified by reading]** the screens reference (0.8.0-beta.2).
* **Corrected (2026-12-24):** this entry said Tarol-Svelte has no graph component. It has one: `Graph`, `graphLayout` and
  `graphEdgePath` in tarol-components with the skill `tarol-graph`, since 0.1.0-preview.13, built for Atlas
  **[verified by reading]** (`packages/tarol-components/src/lib/Graph.svelte`, its changelog). It draws boxes and arrows in
  layers from left to right with zoom, pan and the arrows as a list. Atlas's five views were built without looking at it
  ([graph-views.md](graph-views.md) compares its own SVG, xyflow, elkjs and dagre), and nothing in `ui/src` imports it
  **[verified]** (`grep`). What `Graph` lacks for those views is what the canvas below has: pins, edges from pin to pin with
  details, groups that fold, a layout per view, a minimap, search.
* **Suggestion:** `shows Segments as graph by zone` (and for a list of references, `as graph by dependsOn`): nodes grouped by
  a reference, edges by another, laid out automatically, each node linking to its page.
* **Meanwhile:** lists: a segment's page lists its hosts, devices and equipment, a zone's its segments, a site's its network
  segments (the owner, 2026-12-19: "list views first; a diagram later"). D-96: the page *Topology* lists per site what each
  switch, router and firewall hangs off and what hangs off it, port by port; a drawn network plan waits for this.
* **Built in Atlas first (2026-12-20):** the owner asked for graph views built in Atlas before deciding on a component; the
  design and what a generic component would need are in [graph-views.md](graph-views.md) §7, filled in as the prototype goes.
* **After the five views (D-104 … D-109):** a generic component would be the **canvas, not a layout**: a scene of placed
  nodes with typed pins, edges from pin to pin with details, groups that fold, and the behaviour around it (pan, zoom,
  minimap, search, the pick that lights up the chain, keyboard, nudging, a list alternative). Atlas's is `ui/src/lib/graph/`
  (`Canvas.svelte`, `EdgeList.svelte`, `scene.ts`) and knows nothing of Atlas; its data API, props, events and measurements
  are in [graph-views.md](graph-views.md) §7. Each view keeps its own layout, so `shows … as graph` would generate a view's
  input, not its picture.
* **Open, and the framework's to decide:** which one is the product. Either `Graph` gains what the canvas has
  ([graph-views.md](graph-views.md) §7 is the list) and Atlas moves to it, or the canvas goes into tarol-components as the
  scene and `graphLayout` becomes one of its layouts. Until then Atlas keeps `ui/src/lib/graph/`; the word in the model
  (`shows … as graph`) is open either way.

### <a id="s87"></a>87. A refused sign-in's description, and a sign-in page

* **Met in:** D-120 (Entra ID switched on at the test site; the owner saw no way to sign in).
* **What happens:** `Oidc.handleRedirect` answers a refusal with `{ kind: 'signed-out', returnTo, error }`: the OAuth error
  code only. The server's `error_description` (Entra ID's `AADSTS50105: … not assigned to a role …`, which says what the
  administrator must fix) and `error_uri` are dropped **[verified by reading]** `@clorat/tarol-oidc` 0.1.0-preview.31
  `dist/oidc.js`. Nothing in Tarol-Svelte shows the signed-out state: each app writes its own sign-in page, its messages per
  error code, the signed-in name with *Sign out*, and what to do on a 401 or on an account without roles.
* **Suggestion:** (a) `signed-out` carries `description?: string` and `uri?: string` from the callback (and from a token
  error's body). (b) A `SignIn` component in tarol-components (or a slot of `ScreenApp`) for an `Oidc`: the redirecting, the
  signed-out (error in words from the design catalogue, `auth.error.<code>`, the description beneath as a detail) and the
  signed-in state (name from `name`/`preferred_username`, *Sign out*), and a rule for `ScreenApp` when `/api/me` is 401 or has
  no roles.
* **Meanwhile:** Atlas maps the codes to sentences of its own (`signin.error.*`) and names any other code; it does not read
  `error_description` from the callback URL itself. `SignInPage.svelte` and `access()` in `signin.ts` are the page and the rule.
* **Checked (2026-12-24):** open: `handleRedirect` still answers `{ kind: 'signed-out', returnTo, error }` without a
  description, and no package has a sign-in component **[verified by reading]** (`packages/tarol-oidc/src/oidc.ts`,
  0.8.0-beta.2).

### <a id="s88"></a>88. An editable table over a list

* **Met in:** D-121 (the owner: "change some models … in a table style manner … for interfaces, so we are way faster").
* **What happens:** `DataTable` shows a list and `CommandForm` edits one aggregate with one command; nothing edits a list in
  place: cells bound to commands, a row's changed cells kept as a draft, refusals placed at the cells they name, paste of a
  spreadsheet's range **[verified by reading]** the components' skills and `DataTable`'s source (0.1.0-preview.31).
* **Suggestion:** `EditableTable` (or `editable` on `DataTable`/`ScreenList`) from the model: a column names the command that
  changes it (`edit protocol by ChangeInterface`), the command's other inputs are taken from the row; a creating command adds
  rows. Behaviour as [table-editing.md](table-editing.md) §2–§6: send when a cell is kept, one command per changed command,
  refusals at cells through `errorFields`, a draft until it saves, `If-Match` per row (suggestion 89), paste of TSV.
* **Built in Atlas first:** `ui/src/lib/InterfaceTable.svelte` (the grid on `DataTable`) and `ui/src/lib/interfacetable.ts`
  (cells ↔ commands, refusals → cells, TSV, names ↔ ids; unit tests), against public APIs only; +7.2 kB gzip.
* **A spec per list (D-123):** `ui/src/lib/table/` (`engine.ts`, `EditTable.svelte`, `TablePage.svelte`) is generic: a
  table is a spec of columns (text, one of, several of, a lookup) and the commands that own them (`interfacetable.ts`,
  `applicationtable.ts`). What the model already knows (each command's inputs, the creating command, the picker lists) is
  what such a spec repeats by hand, so `edit … by …` in the model would generate it.
* **Checked (2026-12-24):** open: no editable table in tarol-components **[verified by reading]** (0.8.0-beta.2); Atlas's
  `ui/src/lib/table/` runs six tables (D-121 … D-127).

### <a id="s90"></a>90. Inputs for a table's cell

* **Met in:** D-121.
* **What happens:** `TextField`, `Select`, `Combobox` and `FormField` always draw a visible label and their own spacing, which
  a cell doesn't have room for; the column header names the cell **[verified by reading]** their props (no hidden label).
* **Suggestion:** a `labelHidden` (or a cell variant) on the inputs, named by an `aria-label`, compact; and a multi-choice
  for a list of references (boxes or chips) that fits in a cell.
* **Meanwhile:** native `<input>` (with a `<datalist>` for an end), `<select>` and boxes, named by column and row, styled
  with the design tokens.
* **Checked (2026-12-24):** open: `labelHidden` exists on `ScanInput` only **[verified by reading]** (tarol-design
  0.8.0-beta.2).

### <a id="s94"></a>94. The state of several reads as one

* **Met in:** D-130 (the pages of Atlas's own on `all()`).
* **What happens:** a page that joins several lists asks each read the same three questions and combines them by hand: is
  every one read (`lists.every((l) => l.ready)`), did one fail (`lists.find((l) => l.violation)?.violation`), was one cut
  (`lists.some((l) => l.truncated)`); 18 pages and the table's frame repeat the first two lines, and Atlas's
  `Incomplete.svelte` holds the third **[verified by reading]** (Tarol-Svelte 0.8.0-beta.2 exports `all`, `list`, `query`,
  no combiner; its step note read-all.md lists it as left out).
* **Suggestion:** a combiner over reads (`reads(a, b, c)` → `ready`, `violation`, `requestId`, `truncated`, `loading`,
  `refresh()`), and a default component for "not complete" beside the default error and loading texts, so a page can't
  forget the notice.
* **Meanwhile:** the three lines per page, and `Incomplete.svelte` with the text `list.incomplete`.

### <a id="s96"></a>96. The change history on a generated detail page

* **Met in:** D-132 (the history on Atlas's 59 detail pages).
* **What happens:** an app that maps Tarol.Audit's list gets `requests.tarolAudit`, `limits.tarolAudit` and the texts
  `event.…` generated, and `ChangeHistory` exists, but nothing puts them together: ScreenApp shows no history, the model
  has no word for one, and each app writes the `asides` map, the loader and the names by hand **[verified by reading]**
  (tarol-components 0.8.0-beta.2: `ScreenApp.svelte` and `ScreenDetail.svelte` have no audit reference; ScreenApp
  already finds `tarolFindings` in the generated requests). Five things are missing with it:
  1. **Who may read it.** The audit entry's policy is the host's (`MapAudit("/api/history", "history")`); the generated
     `access` has `tarolFindings` but no `tarolAudit`, so `app.may('tarolAudit', roles)` cannot answer and the app repeats
     the roles (`historyReaders`).
  2. **Names for ids in values.** `ChangeHistory` asks `label(id)` without saying which member the id is a value of;
     `referenceNames` (the names ScreenDetail shows) is not exported. The app works the aggregate out again from the
     manifest's references and reads the pickers' lists itself.
  3. **Names for actors.** With an identity provider the actor is its user id; ScreenApp's `users` resolver names the
     members typed `User`, not a history's actors.
  4. **A member without a text.** A member the model gives no label is shown as `Owner` on the page (`humanize`) and as
     `owner` in the history (`readableName`).
  5. **An aside given later is not shown.** ScreenDetail reads `overrides.asides` once, when the page is made
     (`const aside = ctx.overrides.asides?.[read.request]`). A map that depends on the roles is still empty on a page
     opened by its address (a reload, a bookmark), as `/api/me` has not answered yet, and the aside never appears
     **[verified]** (the app run: the history was there after a click from the list and missing after a reload).
* **Suggestion:** Tarol-Language: a word in the model (`history` on a view or for the app, with the roles that may read it),
  written into the manifest and `access`. ScreenDetail reads `asides` reactively (`$derived`). Tarol-Svelte: ScreenDetail
  shows `ChangeHistory` when the manifest asks for it and the roles may read it, names ids through the references it already
  resolves and actors through `users`, and uses one fallback for a member's label; until then an `asides` recipe in the
  tarol-change-history skill, and `label(id, { change, field })`.
* **Meanwhile:** `ui/src/lib/History.svelte`, `history.ts` and the `asides` map in `App.svelte`; `historyReaders` repeats
  the host's policy (Program.cs names it, and the server decides); other people's changes show the actor's id. Every view
  has its aside from the start and the aside waits for the roles, so a caller without them gets an empty side column (the
  server lets such a caller read no page).

### <a id="s98"></a>98. The generated screens and the default components read one page of 200 rows

* **Met in:** D-130 (the pages of Atlas's own on `all()`).
* **What happens:** the pages Atlas writes read their lists to the end since D-130; what Tarol-Svelte draws does not.
  `ReferenceField` reads a picker's list with `limit: 200`, `names` (the names ScreenDetail and the lists show for ids)
  reads `limit: 200` per aggregate, and `Findings` filters with `limit: 200` **[verified by reading]** (tarol-components
  0.8.0-beta.2: `ReferenceField.svelte`, `names.svelte.ts`, `Findings.svelte`; its step note read-all.md §6 lists them as
  left out). So, by reading, past 200 items of a kind a form can't pick the 201st, a page shows an id where the name is on a
  later page, and the overview's to-dos stop at 200. A generated list pages with *More*, which is right for a list; nothing
  says when a picker or a to-do list is cut.
* **Suggestion:** `ReferenceField` searches on the server as one types instead of filtering one page (it says itself that
  the list has no text query: Tarol-Svelte's `docs/backend/changes.md` BC-30, a backend change); `names` asks for the ids it
  shows (a filter by id, or `readAll`); `Findings` reads on with *More* or says that there are more.
* **Meanwhile:** nothing in Atlas; it is the framework's to change (D-130). Whether a picker or a to-do list of the test
  site has more than 200 rows was not looked at.

### <a id="s100"></a>100. No text for `Text.Reserved` and `Text.Nul`

* **Met in:** D-133 (the upgrade to 0.8.0-beta.4).
* **What happens:** the event store's two new refusals arrive at the right field, but tarol-design's catalogues (`en.ts`,
  `de.ts`) have no text for them, so every app shows "Something went wrong." at the field **[verified]** (0.8.0-beta.4).
* **Suggestion:** a text for both in tarol-design, as for `Stream.VersionConflict` and the other framework codes.
* **Meanwhile:** Atlas has its own two (`ui/src/lib/messages.ts`); they go once the framework's exist.

## Done

Kept for what each step did with it; the number says where a comment in the model or the code points.

*Tarol-Language*

### <a id="s28"></a>28. A view's or command's `route` keeps the context's `routePrefix`

* **Met in:** step 1.
* **What happens:** in a context with `routePrefix "/api"`, `route GET "/organisation"` maps `/organisation`, not
  `/api/organisation`; every other read and command gets the prefix **[verified]**.
* **Suggestion:** apply the prefix to `route` too (or say in the skill that `route` is absolute, and let `tarol check` warn
  when it doesn't start with the prefix).
* **Meanwhile:** the model writes the full path (`route GET "/api/organisation"`).
* **Done:** `@clorat/tarol` 0.8.0-beta.1 (Tarol-Language D-72) keeps a written `route` absolute and warns when it is outside
  the `routePrefix`: `route GET "/organisation"` gives "… is outside the context's routePrefix "/api", which a written route
  doesn't get; write "/api/organisation"" **[verified]** (0.8.0-beta.2). Atlas's routes are written in full; its check has
  no warning **[verified]**.

*Tarol-Language*

### <a id="s32"></a>32. Upcasts from more than the version before

* **Met in:** D-19 (`BusinessProcess.Defined`, `Policy.Drafted` and `Policy.Changed` go from version 2 to 3); again in D-52
  (`Team.Formed` would have gone to version 3 for its parent: a sub-team gets the event `FormedInside` instead, so the
  version 1 upcast stays).
* **What happened:** an event carried only `upcast from n-1`; `check` refused a second block (`version 3 upcasts from 2, not 1`),
  and the generator wrote only the V2ToV3 upcaster, so a stored version 1 payload no longer read **[verified]**
  (`@clorat/tarol` 0.1.0-preview.25).
* **Done:** `@clorat/tarol` 0.8.0-beta.2 keeps one `upcast from k` block per older version and generates the chain; `check`
  refuses a version 3 event without them. D-128 wrote the 16 dropped blocks of Atlas's 11 events again, from the model's
  history, and a model test reads a version 1 payload of each **[verified]**.

*Tarol-Language*

### <a id="s34"></a>34. Two creating commands on one route pass `check`

* **Met in:** D-20 (`AddSpace` and `AddSubSpace` both create a `Space`).
* **What happens:** both get `POST /api/spaces`; `tarol check` and `generate` pass, and only the .NET build refuses it
  (TWEB004, a duplicate route) **[verified]** (`@clorat/tarol` 0.1.0-preview.25).
* **Suggestion:** refuse it in `check` and name the commands; or derive a distinct route for the second creating command.
* **Meanwhile:** `route POST "/api/spaces/inside"` on `AddSubSpace`.
* **Done:** `@clorat/tarol` 0.8.0-beta.1 (Tarol-Language D-75) refuses it in `check`: without its `route`, "AddSubSpace and
  AddSpace have one route (POST /api/spaces): the server couldn't tell them apart; give one a route of its own"
  **[verified]** (0.8.0-beta.2). The routes written for it stay: they are what the check asks for.

*Tarol-Language*

### <a id="s36"></a>36. A rollup of the highest value of an enum

* **Met in:** D-21 (a space or technical system earns the highest protection level and needs of the processes that need it).
* **What happens:** a list's rollup counts or collects; it can't take the highest of an enum column of the counted list,
  nor read a copied column (`process.confidentiality`) in its `where` (the skill's `cannot-say.md`, N-23 there)
  **[verified by reading]**. So the Spaces and Technical systems lists can't show, filter or sort by what an asset earns.
* **Suggestion:** `max Needs.processConfidentiality by space as confidentiality` over an enum in declaration order (and
  over the spaces inside, transitively, for a hierarchy), kept in step like a count.
* **Meanwhile:** the web app computes it from the two needs lists, which copy the process's ratings
  (`ui/src/lib/protection.ts`, the Protection needs page); its rule fails once on purpose in `protection.test.ts`.
* **Done (D-29):** Tarol-Language D-59 and Tarol-Net §26 (`max`/`min`) in 0.1.0-preview.26. The Spaces list keeps
  `max Needs.protection by space`, the TechnicalSystems list the highest confidentiality, integrity and availability of
  `SystemNeeds`, each over active needs, filterable; `ProtectionRollupTests` fails with `[Min]` or without the `where`
  **[verified]**. Not sortable until Tarol-Net sorts a nullable column (N-38). The transitive half is open as 45.

*Tarol-Language*

### <a id="s37"></a>37. A test command without a required list input passes `check`, then `generate` throws

* **Met in:** D-22 (`RecordRequirement` gained four list inputs; the existing tests didn't set them).
* **What happens:** `tarol check` reports no error; `tarol generate` stops with "ARequirementNeedsAnActiveParty:
  RecordRequirement needs spaces" **[verified]** (`@clorat/tarol` 0.1.0-preview.25).
* **Suggestion:** refuse it in `check` with the test, the command and the missing input; or default a list input left out
  to the empty list, as an optional input defaults to none.
* **Meanwhile:** every test sets the four lists, `spaces <- []` and so on.
* **Met again in:** D-80 (suggestion 79, merged here): `DefineDataCategory` gained `subjects: List<DataSubject>`, 23 older
  tests didn't set it, and `tarol generate` stopped with a JavaScript stack trace (Tarol 0.1.0-preview.31). The seed and the
  HTTP entry take an absent list as empty.
* **Done:** `@clorat/tarol` 0.8.0-beta.2 (Tarol-Language #60) runs the generators inside `tarol check` and reports what they
  refuse at the test: "tests.tarol:3501: error: ProbeB: RecordRequirement needs systemTypes", exit 1, no stack trace
  **[verified]**. A list input left out of a test is still not taken as empty, so the tests keep their `<- []`.

*Tarol-Svelte*

### <a id="s47"></a>47. Counts for a start page

* **Met in:** step 1 (the overview, D-7).
* **What happens:** a list answers at most 200 rows (`limit` 1 … 200); the overview reads one page of sites, teams and people
  to count them by state and kind.
* **Suggestion:** a list's facet counts (`?facets=state,kind` → counts per value), so a start page needs no rows.
* **Meanwhile:** one page of 200 rows each; enough for an organisation's sites, teams and contacts. Since D-31 the to-dos the
  model can say are findings the server computes over every row; the figures and the to-dos of 53 still read one page.
* **Done (D-35):** Tarol-Net's facet counts (§28), Tarol-Language's `figures` and Tarol-Svelte's `Figures` in
  0.1.0-preview.27. The overview's figures are the model's `OverviewScreen` figures, counted by the backend without rows;
  `overview.ts`, `partyContext` and the counts in `leadership.ts` are gone **[verified]**. The to-dos of 53 still read one page.
* **Since D-130:** the to-dos of 53 are computed over the whole lists (Tarol-Svelte's `all()`), no longer over one page.

*Tarol-Svelte*

### <a id="s48"></a>48. A link to a list's tab

* **Met in:** step 2 (the overview's "Value-creating processes" figure).
* **What happens:** a screen's tabs (`tab "core" BusinessProcesses where …`) are chosen inside the list; the route
  (`#/processes`) has no way to name one, so a link opens the first tab **[verified by reading]** (`ListScreen` keeps the tab
  in its own state).
* **Suggestion:** the tab in the route (`#/processes?tab=core`, or `/processes/core`), so a figure or a to-do can open it.
* **Meanwhile:** the figure links to the list, whose tab the reader picks.
* **Done (D-35):** `#/processes?tab=core` opens the list on its tab (Tarol-Svelte 0.1.0-preview.27); a figure links to the tab
  with the same values; an e2e test fails when the generated figure loses its tab **[verified]**.

*Tarol-Language*

### <a id="s51"></a>51. `tarol check` passes a finding code too long for its projection

* **Met in:** D-31 (the interface to-dos).
* **What happens:** `finding interface-from-retired-application …` passes `tarol check` and `tarol generate`, then the build
  fails: "the name 'interface-from-retired-application-finding' must be lowercase letters, digits and hyphens, at most 40"
  (TQRY001) **[verified]**. The finding's row is a projection named `<code>-finding`, so a code may have at most 32 characters.
* **Suggestion:** `tarol check` refuses a code longer than 32 characters (or the projection name is shortened), and the
  skill's `findings.md` names the limit.
* **Meanwhile:** short codes (`interface-from-retired-app`, `…-store`).
* **Done (D-36):** Tarol-Language N-39 hashes a projection name over 40 characters. The codes are
  `interface-{from,to}-retired-application` and `…-data-store` (projection `interface-from-retired-applicat-73947fb8`); their
  model tests fail with the generated condition inverted **[verified]**.

*Tarol-Language*

### <a id="s52"></a>52. `count(list) == 0` in a finding generates C# that doesn't build

* **Met in:** D-31 (`requirement-applies-nowhere`).
* **What happens:** `count(r.areas) == 0` passes `check` and `generate`; the finding's row keeps the list as `Guid[]` and
  `Holds` reads `Areas.Count == 0`, which fails with CS0019 ("'method group' and 'int'") **[verified]**.
* **Suggestion:** generate `Length` for an array (or keep the column as a list), and build a finding with a list count in
  Tarol-Language's own verification.
* **Meanwhile:** `not any(r.areas)`, which generates `!Areas.Any()` and builds **[verified]**.
* **Done (D-36):** `count(r.areas) == 0` generates `Areas.Length == 0` and builds; `requirement-applies-nowhere` says it so
  (version 2); its model test fails with one count inverted in the generated code **[verified]**.

*Tarol-Language*

### <a id="s54"></a>54. The generated seed's `RunIfEmpty` on a new PostgreSQL database

* **Met in:** D-33 (the generated seed loader replaces `AtlasSeed.cs`).
* **What happens:** `AtlasSeed.RunIfEmpty` reads `IEventFeed.ReadAll` before anything has created the store's schema; the host
  seeds before it starts, so on a new PostgreSQL database it fails with `42P01: relation "tarol.events" does not exist`
  **[verified]** (`StorageTests` with `RunIfEmpty` in place of the host's check). Tarol-Language knows it (N-40, "a host on
  PostgreSQL asks its own `IsEmpty` and calls `Run`").
* **Suggestion:** N-40: the seed runner in `Tarol.Changes`, and the event feed answering "is the store empty" on a store
  whose schema doesn't exist yet (or `RunIfEmpty` preparing the store first).
* **Meanwhile:** `AtlasStorage.SeedIfEmpty` asks `AtlasStorage.IsEmpty` (which creates the schema) and calls the generated
  `AtlasSeed.Run`, as Tarol-Language's docs say; the generated `RunIfEmpty` is unused.
* **Done (D-38):** Tarol-Net's `TarolStore.IsEmpty` prepares the store (its `StorePreparation`s: `EnsureSchema`) before it
  reads the feed (CLorat/Tarol-Net#188), and the generated `RunIfEmpty` calls it (CLorat/Tarol-Language#38), in Tarol
  0.1.0-preview.28. `AtlasStorage.SeedIfEmpty` and `IsEmpty` are gone; `StorageTests` run `RunIfEmpty` on a new PostgreSQL
  database and fail with `42P01` with the old loader **[verified]**. The seed runner in `Tarol.Changes` (N-40's other half)
  followed in Tarol 0.1.0-preview.29 (CLorat/Tarol-Net#192, CLorat/Tarol-Language#42): `Atlas.Seed.cs` only lists Atlas's
  commands for Tarol's `SeedRunner` (1,627 lines to 350); the steps, names and refusals are the same.

*Tarol-Language*

### <a id="s55"></a>55. A rollup through a second reference

* **Met in:** D-34 (45's hierarchy half done).
* **What happens:** a `max` follows one reference of the counted list, and `within` the list's own `parent`. Two paths of
  D-23 and D-28 are neither **[verified by reading]** (Tarol-Language D-63 "not chosen"):
  * a space earns the needs of its type by an active process whose sites include the space's site: `SpaceTypeNeeds` names
    the type, not the space, and the process's sites are a list on another aggregate;
  * a host earns what the technical systems of the applications and data stores on it earn (they name their hosts in a
    list), a part's whole when nothing needs the part, and the hosts that run on it (`Host.runsOn`, recursively).
* **Suggestion:** a rollup over a rollup (`max TechnicalSystems.confidentiality …` through the components' hosts) or a `by`
  through a copied reference and a list column (`by spaceType at site in process.sites`).
* **Meanwhile:** `ui/src/lib/protection.ts` adds these two paths to the lists' values; its tests fail once on purpose when
  a space's type needs inside it are not followed, or the parts are maximised again on top of the list.
* **Done (D-41):** Tarol-Net's `On`/`AndReference`/`AndOn`, `Reference = "Id"` and rollups over rollups (CLorat/Tarol-Net#190,
  queries.md §29), Tarol-Language's `by … on …`, `and … on …`, `by id on …` (D-64, CLorat/Tarol-Language#40), in Tarol
  0.1.0-preview.28. SpaceTypeProtection and HostProtection keep both paths on the server; `protection.ts` adds only a part
  nothing needs, covered by its whole (a nearest-ancestor rule, Tarol-Language N-43). Model tests and unit tests fail when
  broken **[verified]**.

*Tarol-Svelte*

### <a id="s56"></a>56. A figure by an enum names its values by their members

* **Met in:** D-35 (the overview's figures).
* **What happens:** `count BusinessProcesses where state = Active by kind` shows `ValueCreating 6`, `Supporting 6`,
  `Management 3` instead of the enum's texts **[verified]** (the rendered overview). `Figures` names a value from the list's
  *filter* shape, and tarol-codegen writes an enum filter as `{ type: "enum", values: [...] }` without the enum's name, so
  `enum.ProcessKind.ValueCreating` is never looked up. Tarol-Svelte's own test passes because its fixture writes
  `{ type: "enum", enum: "SiteState" }` by hand, which the generator doesn't **[verified by reading]**
  (`packages/tarol-components/test/fixtures/sites.ts`). A reference (`by categories`) is named right.
* **Suggestion:** tarol-codegen gives an enum filter its `enum` name (or `Figures` takes the field's shape), and the
  component tests run on generated shapes.
* **Meanwhile:** one figure per process kind and per requirement source, each linking to its tab
  (`model/screens.tarol`, `OverviewScreen`).
* **Done (D-40):** Tarol-Svelte's `Figures` names a value through the row field's enum when the filter's enum has none, and
  its test runs on the shape tarol-codegen writes (CLorat/Tarol-Svelte#107, Tarol 0.1.0-preview.28). The overview counts
  `by kind` and `by source`; the e2e checks `Value-creating 6` and `Law or regulation 6` and fails with the old Figures
  **[verified]**.

*Tarol-Language*

### <a id="s57"></a>57. Audit every aggregate of the model

* **Met in:** D-37 (a review found the history covering 10 of 31 aggregates).
* **What happens:** `AddAudit(a => a.Add<Site>()…)` names each aggregate; search has a generated `AddAtlas()`, the change
  log has nothing like it, and Tarol-Net's `AuditRegistry` has no "every aggregate of the module". From step 6′ on no new
  aggregate was added, unnoticed, since nothing failed **[verified by reading]** (`git log -G AddAudit`).
* **Suggestion:** a generated `a.AddAtlas()` for the audit (every aggregate, an `[NotAudited]`/`notAudited` way out), or
  `AuditRegistry.AddModule(module)`.
* **Meanwhile:** `AtlasAudit.Aggregates` lists the 31 by hand; `AuditTests` compares them with the event codec's stream
  types and fails with one left out **[verified]**.
* **Done (D-39):** Tarol-Net's `AuditRegistry.AddModule(module)` and `Remove<T>()` (CLorat/Tarol-Net#189, Tarol
  0.1.0-preview.28): `AtlasAudit.Aggregates` registers `AddModule(GeneratedModule.Module).Remove<Issue>().Remove<Person>()`; a
  new aggregate is audited from its first build. `AuditTests` fails with Person not removed **[verified]**.

*Tarol-Language*

### <a id="s64"></a>64. `then state` and `then finding` without a binding pass `check` and stop `generate`

* **Met in:** step G3b1 (D-47, the GLPI link's model tests).
* **What happens:** a test whose `when` starts the aggregate through `orStart` (no `-> name` in `given`) and then says
  `then state Active` or `then finding glpi-differs …` passes `tarol check`; `tarol generate` then fails, as it has no
  stream to read the state or the finding from **[verified]** (Tarol 0.1.0-preview.29).
* **Suggestion:** refuse it in `check` with the test and the `then`, or bind the stream the `when` started.
* **Meanwhile:** such tests check `then emits` and the list; a to-do test starts the link in `given … -> link`.
* **Done:** `@clorat/tarol` 0.8.0-beta.2 (Tarol-Language #60): `tarol check` refuses it, "then state Active needs an
  aggregate (of <binding>): RecordGlpiWrite names no GlpiLink here; bind one (-> name on the step that creates, finds or
  starts it)" **[verified]**. Atlas's tests already bind the link in `given`.

*Tarol-Language*

### <a id="s71"></a>71. The code a `schedule` generates names a type that isn't there

* **Met in:** D-64 (the GLPI sync every 15 minutes).
* **What happens:** `command X creates A { schedule "*/15 * * * *" perTenant … }` passes `tarol check`, but the generated
  `[Scheduled]` factory takes `Tarol.Jobs.JobOccurrence`. That type is `Tarol.Changes.JobOccurrence`, so the build fails
  with CS0234 and TCHG009 **[verified]** (Tarol 0.1.0-preview.29).
* **Suggestion:** generate `Tarol.Changes.JobOccurrence`, and build one scheduled command in the generator's own tests.
* **Meanwhile:** the host's own `IJob` class on the same schedule (`GlpiSyncJob`), which Tarol.Jobs supports by design.
* **Done:** Tarol 0.1.0-preview.31 generates the right type, and refuses a scheduled command with inputs. Atlas's
  `ScheduleGlpiSync` (no inputs) replaced `GlpiSyncJob` (D-78).

*Tarol-Net*

### <a id="s74"></a>74. How many PostgreSQL connections a host takes is nobody's setting

* **Met in:** D-71 (the deploy of 3c37a8f could not count the events).
* **What happens:** Tarol's Npgsql packages open connections from one pool for the store, the projection runners (96 in
  Atlas, each with `pg_try_advisory_lock` as single runner), the checkpoint `LISTEN`, the outbox and the jobs. Nothing caps it but
  Npgsql's default `Maximum Pool Size` of 100, which is also PostgreSQL's default `max_connections`: Atlas held 97 to 99 of them
  at rest and while starting **[verified]**, so another client (the deploy's psql) was refused. Capped at 50, and even at 20, every
  projection still built from an empty store and 40 to 60 parallel requests answered **[verified]**: the runners don't keep a
  connection each. Tarol doesn't say how many it needs, nor take a number of its own.
* **Suggestion:** a Tarol-Net setting for the pool (e.g. `Tarol:Npgsql:MaxConnections`, default well below 100) applied to the
  data source it builds, the runners sharing it as now or, for many projections, one connection holding the runner locks;
  a log line at start with the number; and in the docs what a host needs (a floor) and what to leave PostgreSQL.
* **Meanwhile:** `Maximum Pool Size=50` in Atlas's connection string and `max_connections=150` for PostgreSQL (D-71).
* **Done:** Tarol 0.1.0-preview.31's `AddProjections(p => p.MaxConcurrentBatches(n))` (default 8): Atlas sets 8 and peaks at
  15 connections on an empty store, 24 with 16, all 105 projections current in 15 s either way **[verified]** (D-78).

*Tarol-Language*

### <a id="s84"></a>84. `tarol check` and `generate` take minutes: every reference walks the whole model

* **Met in:** after D-86 (28 model files, 10 700 lines, 2 700 of them tests).
* **What happens:** `tarol check` takes 2 min 41 s, `tarol generate` as long **[verified]** (Tarol 0.1.0-preview.31). A CPU
  profile puts 102 of 159 s in linking (`link` → `doLink` → `getCandidate` → `TarolScopeProvider.getScope`): `getScope`
  streams every node of every file (`streamAllContents`) and builds the descriptions anew for each reference it resolves, so
  the time grows with references × model size. Without the tests the check takes 1 min 11 s; without the risk register's seven
  type and characteristic references, still 2 min 30 s **[verified]**: no part of the model is the cause, its size is.
* **Suggestion:** build the scope once per build and reference type (an index of named declarations per file, kept by
  Langium's index manager or cached on the workspace), and filter that per reference; then the check should take seconds.
* **Meanwhile:** nothing in the model; every model change waited the two minutes.
* **Done:** Tarol 0.1.0-preview.32 (Tarol-Language #47): `tarol check` on Atlas's model takes 1.5 s instead of 2 min 26 s,
  `tarol generate` 1.6 s, and generates the same files (no diff) **[verified]**.

## Merged

The same defect written down twice. The number stays, since comments in the model and the code name it; the entry it
points to has what both said.

* <a id="s72"></a>**72** is [38](#s38): a Bool expected in a model test (D-69); it stood under Tarol-Svelte, the generator is Tarol-Language's.
* <a id="s79"></a>**79** is [37](#s37): a test without a required list input (D-80).
* <a id="s83"></a>**83** is [61](#s61): `<- null` on an optional value field in `emits` (D-84).
