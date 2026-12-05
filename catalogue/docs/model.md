# The domain model (milestone 1: apps)

Context `Landscape`, Tarol language v2. Generated with Tarol-Language's branch `claude/inspiring-newton-c8cinr` (its default branch, which has CLorat/Tarol-Language#4, plus D-33 `unique` and D-34 copied columns; switch back once they are merged), built against Tarol-Net 0.1.0-preview.13 with warnings as errors, its 29 model tests pass through the change pipeline,
and the typed client is generated with `tarol-codegen --strict` **[verified]**.

## Aggregates

| Aggregate | State | Lifecycle | Commands |
|---|---|---|---|
| **SoftwareSystem** (shown as "System") | name (unique), owner?, description?, protection needs (confidentiality, integrity, availability), documentation links | Planned → Live → Retiring → Retired (Planned and Live may retire directly) | Plan, Rename, ChangeOwner, Describe, Classify, PutLive, StartRetiring, Retire, Link/UnlinkDocumentation |
| **Component** | system, name (unique in the system), kind, description?, frameworks (framework + major), own protection needs? and reason | Active → Decommissioned | Add, Rename, Describe, ChangeKind, Move, Assess, Use/DropFramework, Decommission |
| **Link** | source, target (components), kind, purpose?, protocol?, port?, transport?, authentication?, account?; id derived from source + target + kind | New → Active ⇄ Removed | AddLink (finds or starts it by its key), ChangeLink, RemoveLink |
| **Framework** | name, category, website?, majors (version + end of support?) | none | Register, Rename, AddMajor, SetEndOfSupport, RemoveMajor |

Roles: **Viewer** reads everything, **Editor** runs every command. Every command is an event with actor and time; the
history of an item is its stream, shown through Tarol.Audit: the host audits the four aggregates (`AddAudit`,
`UseInMemoryAudit`) and maps `GET /api/history` (`MapAudit`) for the policy `history` (role `viewer` or `editor`, written in
the host: the model's roles name no policy). A system's page reads the history of the system, its components and their
links. Lifecycle steps are missing from it: an event without members writes no row (Tarol-Net 04).

## Decisions

**D-1 A link is its own aggregate, keyed by source, target and kind** (owner's decision, 2026-12-05, after weighing a value
object or an entity inside the component).
* No rule has to hold for a component and its links in one transaction: "no duplicate" is the key (`key source, target,
  kind` → `Id<Link>.Derive`: the same link is always the same stream), "not to itself" is a guard on the input, and "not
  to something retired" reads another aggregate either way. Small aggregates are the default, so the link stands alone.
* A list of links serves "what does it need" (filter source), "what needs it" (filter target), the users of a database or
  share and the system map's edges on the server, with today's language.
* Server flows (milestone 2) and firewall rules (later) can reference a link by its root id, as DDD wants.
* A removed link added again is the same stream, with its whole history.
* Costs: decommissioning a component doesn't remove its links (fan-out from one event to many streams, Tarol-Net N-8, is
  planned); until then they are findings (`link-of-decommissioned`). A component's history page merges two audit queries
  (the component's and its links').

**D-2 Majors are a record list, not entities.** The language generates entity *creation* events; for an event on
an existing entity (`emits Major.SupportEndSet at input.major`) the generator emits no entity id **[verified by reading]**
(`emit.ts`, `Raise(new …)` ignores `at`; to be confirmed by a test in step 2). Record lists with `add` / `update … where` /
`remove … where` are proven by the rentals example; a major has no life of its own and is named by its version.

**D-3 A component names a major by its version** (`.NET` + `"8"`), not by an id. Readable in lists and in the text format;
majors never get renamed. Whether the framework has that major is a finding (it can't be refused yet, see L-01).

**D-4 Database engines, brokers and (in milestone 2) operating systems are frameworks** with a category. A database's
"engine + major version" is the framework major it uses (`PostgreSQL 16`), so "who is still on PostgreSQL 12?" and the
end-of-support finding work the same for every technology.

**D-5 Retiring is not refused by what depends on it.** A system retires even while components still need it; the
dependants are reported. Refusing would need reading other aggregates in a decision, and in practice the retirement date
is decided first and the findings drive the clean-up.

**D-6 Tenancy is Tarol's default (per tenant):** one tenant per organisation.

## Invariants (refused) and findings (reported)

Refused, inside one aggregate: a change to a retired system or a decommissioned component; a duplicate documentation
address or framework major (`UseFramework` again is no change); an active link added again (`LinkState.NotAllowed`); a
link from a component to itself; a change to a removed link; a name taken (D-13: a system's in the landscape, a
component's in its system, a framework's; claimed in the commit, case ignored); an unknown major; a lifecycle step out of order; a reference
to a system, component or framework that doesn't exist (`reads … at input.x`: the pipeline loads it). Reading another
aggregate: a new component in a retired system, or one moved into it (D-12).

Reported (computed over the read models, application code):

| Code | Severity | When |
|---|---|---|
| `component-of-retired-system` | warning | an active component's system is retired |
| `component-of-retiring-system` | info | an active component's system is retiring |
| `link-to-retired` | warning | an active component needs a decommissioned component or one of a retired system |
| `link-of-decommissioned` | warning | an active link's source is decommissioned (until N-8 removes them) |
| `link-to-retiring` | info | an active component of another system needs a component of a retiring system |
| `major-out-of-support` | warning | an active component uses a major past its end of support |
| `major-support-ending` | info | … within 180 days |
| `unknown-major` | error | a component uses a major its framework doesn't list |
| `unused-database`, `unused-share` | warning | an active database or share no active component needs |
| `database-without-engine` | info | a database uses no framework of category database engine |

On the seed (2026-12-05): 2× component-of-retired-system, 3× component-of-retiring-system, 1× link-to-retired,
1× link-to-retiring, 12× major-out-of-support, 1× unused-share **[verified]**: `ui/src/lib/findings.ts` over the seeded
host gives exactly the counts written here by hand before. Each rule has a unit test (`findings.test.ts`). The findings are
shown on the system map (a count per system) and on a system's page.

**D-7 The aggregate is `SoftwareSystem`, not `System`** (the C4 model's term): a C# type `System` hides the `System` namespace
in every file of the context, generated and hand-written. Commands, lists and screens keep "System" (`PlanSystem`, `Systems`).

**D-8 A system is classified by its protection needs, not by one criticality** (owner, 2026-12-05). Confidentiality,
integrity and availability, each `Normal`, `High` or `VeryHigh`: the prototype's `cia { c …; i …; a … }` levels, so its
findings (`cia-zone`, `cia-spof`, `vendor-without-dpa` …) port without a mapping. `ClassifySystem` sets all three: they are
judged together. A database or share shows its system's confidentiality and integrity (its data needs them). Not yet: needs
inherited from business processes and lowering them only with a reason (the prototype's `cia-reason`); they come with
processes. The stored-shape lock was reset for this change: nothing is stored durably yet (in-memory store, no deployment).
From the first deployment on, a change like this is a new event version with an upcast.

**D-9 A database or share inherits the highest protection needs of the systems it serves; its own assessment wins**
(owner, 2026-12-05). The systems it serves are its own and those of the active components with an active link to it. Per
dimension the highest need counts. `AssessComponent` sets a component's own needs, any of the three, and requires a reason
(`AssessmentReasonMissing`). A need left empty stays inherited; all empty removes the assessment. The inheritance is computed
where it is shown (now the browser, `ui/src/lib/landscape.ts`), not stored: it changes whenever a link or a system's
classification does, and no event of the store says so. The prototype's `cia-lowered` reports a lowering *without* a reason and keeps the inherited need; here `AssessComponent`
refuses that (`AssessmentReasonMissing`), so the finding cannot occur. A system's page shows a lowered need as
"Normal (own, from High)" with the reason beside it, the prototype's explanation of where a need comes from.

**D-10 Every component inherits protection needs the same way** (owner, 2026-12-05): a service, web app, queue or external
service inherits like a store (D-9), and its own assessment wins. The components list shows C, I and A, marked "(own)"
where the assessment set them, and filters by them; the systems served and the reason are on the stores list and on a
system's page.

**D-11 Inheritance follows every chain of links** (owner, 2026-12-05). A component inherits, per dimension, the highest of
its own system's need and the *effective* needs of the active components that use it, so a need travels down every chain:
if Webshop needs very high availability and calls `crm-api`, which uses `crm-db`, then `crm-db` needs it too. An own
assessment replaces what the component inherits *and what it passes on*: a share lowered to normal availability passes on
normal (the prototype builds on effective values the same way). Cycles end: needs only rise and have three levels. The
systems a component serves are its own and those of everything that uses it, directly or through others. On the seed this
raises two needs over D-10's one link: `crm-db` availability normal → very high, `broker` integrity high → very high
**[verified]**. Computed in `protections` (`ui/src/lib/landscape.ts`).

**D-12 A retired system gets no new components** (owner, 2026-12-05). `AddComponent` and `MoveComponent` read the system
and refuse a retired one (`Component.SystemRetired`): a guard on a read aggregate, Tarol-Language request 02 (merged). A
retiring system still gets components. D-5 stands: retiring is not refused by what depends on it, so components that were
there before stay, and `component-of-retired-system` reports them. The seeder adds a system's components before its
lifecycle steps. Two aggregates now declare `SystemRetired`; Tarol-Language resolved a plain name to the first one, so the
system's own guards raised the component's code. Fixed there (its D-32, CLorat/Tarol-Language#4); the model's tests name
`SoftwareSystem.SystemRetired` and `Component.SystemRetired`.

**D-13 Names are unique, case ignored** (owner, 2026-12-05: Tarol-Language request 03 and Tarol-Net request 01).
`unique name ignoring case` on the system and the framework, `unique (system, name) ignoring case … released in
Decommissioned` on the component (Tarol-Language D-33 → Tarol-Net `[Unique]`, claimed in the commit with the events). A
retired system keeps its name: its history and the findings about its components still use it; a decommissioned component
gives its name up, so a replacement can take it. The `duplicate-name` finding is gone. Answer: 409
`SoftwareSystem.NameTaken`, `Component.NameTakenInSystem`, `Framework.NameTaken` **[verified in the running host and by
model tests]**.

**D-14 A link says where it reaches the target and how it authenticates** (owner, 2026-12-05: "links should also contain
the port they target and … tcp, udp … a link may reference a service account, or what it uses for auth; user delegation
would also be possible, but most of the time API accounts"). Optional, because a mount or a library use is no network flow:
`port` (1–65535) and `transport` (TCP, UDP) are what a firewall rule opens; `protocol` stays the application protocol
(HTTPS, PostgreSQL, AMQP) and no longer carries `TCP/5432`. `authentication` is an API account, a service account, user
delegation or none (anonymous); `account` names the account as the organisation does (`svc-webshop`), a value for now. A
service account as its own aggregate (owner, rotation, the links that use it) is the next step once accounts need their own
facts; the value then becomes a reference. The seed's 28 links have them. The Links list shows them, with the copied names
of both ends (below), and filters by transport and authentication.

**Copied names (Tarol-Language D-34).** The server's lists carry the referenced names: components `systemName`, links
`sourceName`, `sourceSystem` (a copy of the component list's copy), `targetName`, `targetSystem`; a rename re-copies them in
the same batch **[verified: renaming CRM shows "CRM Online" on its components' rows]**. The browser still derives most rows
from its snapshot, because protection inheritance and the findings need the whole graph; the Links list uses the copies.

## Upstream requests (`upstream/`)

| Request | Need | Status here |
|---|---|---|
| [Tarol-Language 01](upstream/tarol-language-01-references.md) | enum keys, reference columns, reads, test events | **done**: merged in CLorat/Tarol-Language#1 |
| [Tarol-Language 02](upstream/tarol-language-02-read-fields-in-guards.md) | guards read a `reads` aggregate's fields | **done**: merged in CLorat/Tarol-Language#3; used by D-12 |
| [Tarol-Net 01](upstream/tarol-net-01-unique-keys.md), [Tarol-Language 03](upstream/tarol-language-03-unique.md) | unique names | **done**: Tarol-Net 0.1.0-preview.13 `[Unique]`, Tarol-Language D-33; D-13 here, `duplicate-name` finding removed |
| [Tarol-Language 04](upstream/tarol-language-04-list-columns.md) | a list of values as a list column | **done**: merged in CLorat/Tarol-Language#5, set filters from the request with Tarol-Net 0.1.0-preview.13; "frameworks by major" is still derived in the browser |
| [Tarol-Language 05](upstream/tarol-language-05-reserved-names.md) | refuse type names that hide a .NET namespace | **done**: merged in CLorat/Tarol-Language#2; D-7 stays (`SoftwareSystem`) |
| [Tarol-Net 02](upstream/tarol-net-02-json-fast-path.md) | value objects written as `{"value":…}` by a context's fast path | **done**: TVAL011 in Tarol-Net 0.1.0-preview.13, generated contexts by Tarol-Language D-31 |
| [Tarol-Svelte 01](upstream/tarol-svelte-01-list-screen.md) | a list screen: rows in memory, client sort, clearable filters, CSV | **done**: `ListScreen` in Tarol-Svelte 0.1.0-preview.13; the stop-gaps are gone, `LandscapeList.svelte` adds the catalogue's cells (link, status mark) |
| [Tarol-Net 03](upstream/tarol-net-03-reference-columns.md) | a list column that takes a value of a referenced aggregate (a component's system name) | **done**: `[From<TRow>]` in Tarol-Net 0.1.0-preview.13, `system.name` in Tarol-Language D-34; used by the Links list |
| Tarol-Net N-8 (planned there) | fan-out: a decommissioned component removes its links | `link-of-decommissioned` finding meanwhile |
| [Tarol-Net 04](upstream/tarol-net-04-history.md) | the change log shows memberless events (lifecycle steps), is in the OpenAPI document, takes several targets | **done** in Tarol-Net 0.1.0-preview.13: lifecycle steps in the history, rows typed by the generated `AuditRow`, one request for up to 100 targets (written by hand: Tarol-Svelte 03, Tarol-Net 05) |
| [Tarol-Svelte 03](upstream/tarol-svelte-03-array-query.md) | an array query value sent as repeated keys | open; `history.ts` writes `target=a&target=b` itself, set filters can't be sent |
| [Tarol-Net 05](upstream/tarol-net-05-openapi-details.md) | the history's `target` as an array, a copied column required in the row schema | open; small |
| [Tarol-Svelte 02](upstream/tarol-svelte-02-graph.md) | a graph component: layered layout, boxes as links, arrows as a list | **done**: `Graph` and `graphLayout` in Tarol-Svelte 0.1.0-preview.13; `graph.ts` keeps only what an arrow stands for, the layout is gone. A box's border no longer shows its worst finding (the findings count is coloured instead) |
