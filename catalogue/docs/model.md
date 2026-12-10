# The domain model (milestone 1: apps)

Context `Landscape`, Tarol language v2. Generated with `@clorat/tarol` 0.1.0-preview.23 (`catalogue/package.json`, in lockstep with Tarol-Net), built against Tarol-Net 0.1.0-preview.23 with warnings as errors, its 50 model tests pass through the change pipeline,
and the typed client is generated with `tarol-codegen --strict` **[verified]**.

## Aggregates

| Aggregate | State | Lifecycle | Commands |
|---|---|---|---|
| **SoftwareSystem** (shown as "System") | name (unique), owner?, description?, protection needs (confidentiality, integrity, availability), documentation links | Planned → Live → Sunset (state `Retiring`, D-19) → Retired; a plan may be dropped (Planned → Retired), a live system retires through sunset (D-20), once none of its components is active (D-21) | Plan, Rename, ChangeOwner, Describe, Classify, PutLive, StartRetiring, Retire, Link/UnlinkDocumentation |
| **Component** | system, name (unique in the system), kind, description?, frameworks (framework + major), own protection needs? and reason | Active → Decommissioned | Add, Rename, Describe, ChangeKind, Move, Assess, Use/DropFramework, Decommission |
| **Interface** (D-18) | component, name (unique in the component), protocol, port?, transport?, description? | Active → Removed | AddInterface, ChangeInterface, RemoveInterface |
| **Link** | source, target (components), interface (of the target, D-18), kind, purpose?, authentication?, account?; id derived from source + interface + kind | New → Active ⇄ Removed | AddLink (finds or starts it by its key), ChangeLink, RemoveLink |
| **Framework** | name, category, website?, majors (version + end of support?) | none | Register, Rename, AddMajor, SetEndOfSupport, RemoveMajor |
| **Account** (D-15) | name (unique), kind (service, API), system?, directory?, owner?, description?, credential?, certificate?, rotation days?, rotated on? | Active ⇄ Disabled | Create, Rename, Change, SetCredential, RotateCredential, Disable, Enable |
| **Certificate** (D-16) | subject, kind (server, client, signing, authority), issuer?, serial?, expires, renewal (manual, automatic), owner?, installed on (components) | Active → Withdrawn | Register, Change, Renew, SetInstallations, Withdraw |
| **Vendor** (D-17) | name (unique), roles, owner?, contact?, support?, website?, contract (id, ends, notice period, SLA), DPA, certifications | Active ⇄ Former | Register, Rename, Change, SetContract, SetDataProcessingAgreement, SetCertifications, End, Resume |

A system names its vendor (makes or provides it) and the vendors that support it (`SetSystemVendors`), a component its
vendor (`SetComponentVendor`), a link its account.

Roles: **Viewer** reads everything, **Editor** runs every command. Every command is an event with actor and time; the
history of an item is its stream, shown through Tarol.Audit: the host audits the seven aggregates (`AddAudit`,
`UseInMemoryAudit`) and maps `GET /api/history` (`MapAudit`) for the policy `history` (role `viewer` or `editor`, written in
the host: the model's roles name no policy). A system's page reads the history of the system, its components and their
links (with the account, certificate and vendor names, not their ids).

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

**D-5 Retiring is not refused by what depends on it** (replaced for the system's own components by D-21). A system retires
even while components still need it; the dependants are reported. Refusing would need reading other aggregates in a decision, and in practice the retirement date
is decided first and the findings drive the clean-up.

**D-6 Tenancy is Tarol's default (per tenant):** one tenant per organisation.

## Invariants (refused) and findings (reported)

Refused, inside one aggregate: a change to a retired system or a decommissioned component; a duplicate documentation
address or framework major (`UseFramework` again is no change); an active link added again (`LinkState.NotAllowed`); a
link from a component to itself; a change to a removed link; a name taken (D-13: a system's in the landscape, a
component's in its system, a framework's; claimed in the commit, case ignored); an unknown major; a lifecycle step out of order; a reference
to a system, component or framework that doesn't exist (`reads … at input.x`: the pipeline loads it). Reading another
aggregate: a new component in a retired system, or one moved into it (D-12).

A retired system, a decommissioned component, a withdrawn certificate and a removed link are **frozen** (Tarol-Language
D-35): `frozen in Retired raises SystemRetired` refuses every command there first, before a skip or a transition, so a
command added later can't forget it. `AddLink` re-adds a removed link and says so (`unfreezes`). This replaced 17
per-command state guards; `UnlinkSystemDocumentation` and `DropFramework`, which had none, are now refused there too
(`RetiredSystemIsFrozen`). A disabled account and a former vendor are not frozen: they may still be renamed and edited,
only rotating a credential or changing a contract is refused **[verified by model tests]**.

Reported. **Server** (S): declared in `model/findings.tarol`, evaluated by the server at `GET /api/findings` with today as a
parameter, and tested in the model's tests (`then finding … at …`). **UI** (U): computed over the read models in
`ui/src/lib/findings.ts` and `parties.ts`, because the model can't say them yet (the last column of each says why):

| Code | Severity | When | Where |
|---|---|---|---|
| `component-of-retired-system` | warning | an active component's system is retired (since D-21 only what the guard's lag lets through) | S |
| `component-of-retiring-system` | info | an active component's system is in sunset | S |
| `link-to-retired` | warning | an active component needs a decommissioned component or one of a retired system | S |
| `link-of-decommissioned` | warning | an active link's source is decommissioned (until N-8 removes them) | S |
| `link-to-retiring` | info | an active component of another system needs a component of a system in sunset | S |
| `major-out-of-support` | warning | an active component uses a major past its end of support | U: a date in the referenced framework's majors |
| `major-support-ending` | info | … within 180 days | U: the same |
| `unknown-major` | error | a component uses a major its framework doesn't list | U: the referenced framework's majors |
| `unused-database`, `unused-share` | warning | an active database or share no active component needs | U: a reverse question whose condition reads the source's state (a copy; D-50 can't) |
| `database-without-engine` | info | a database uses no framework of category database engine | U: a reference in a list's element |
| `account-rotation-overdue` | warning | an active account's last change plus its rotation days is past | S |
| `account-unused` | info | an active account no active link of two active components uses | U: a reverse question whose condition reads both ends' state (copies) |
| `shared-account` | warning | active links of more than one system use the same account | U: counts distinct source systems, not links |
| `link-with-disabled-account` | warning | an active link names a disabled account | S |
| `account-kind-mismatch` | info | a link says "API account" for a service account or the other way round | S |
| `certificate-expired` | error | an active certificate is past its expiry; one per system it is installed in | U: "in use" reads the installed components' state (a list's elements), one per system |
| `certificate-expiring` | warning (manual renewal), info (automatic) | … within 30 days | U: the same |
| `certificate-unused` | info | an active certificate, not an authority, installed on no active component and used by no active account | U: the state of the components in its `installedOn` (a reference in a list's element) |
| `link-to-removed-interface` | warning | an active link attaches to an interface its target no longer offers (D-18) | S |
| `interface-unused` | info | an active interface of an active component that no active link of an active source reaches | U: a reverse question whose condition reads the source's state (a copy) |
| `contract-expired` | warning | an active vendor's contract has ended | S |
| `contract-notice` | warning | the last day to give notice (end minus notice period, calendar months like the prototype) is within 90 days | U: a notice period written as text (`3m`) |
| `vendor-without-dpa` | warning | a vendor that sees data (SaaS, hosting, support, contractor, or no role given) of a system or component with high or very high confidentiality has no data processing agreement | U: transitive over systems and components |
| `vendor-former` | warning | a live system or active component still names a former vendor | S for components; U for systems (one code, one aggregate: N-24) |
| `saas-without-vendor` | warning | an active external component has no vendor, and neither has its system | U: the system's `supportBy` is a list |

On the seed (2026-12-05): 2× component-of-retired-system, 3× component-of-retiring-system, 1× link-to-retired,
1× link-to-retiring, 12× major-out-of-support, 1× unused-share **[verified]**: `ui/src/lib/findings.ts` over the seeded
host gives exactly the counts written here by hand before, and the same counts since 10 of the rules moved to the server
(the map's and the detail's end-to-end tests; without the server's findings they fail) **[verified]**. With D-15 … D-17
the seed adds 2× account-rotation-overdue (`svc-shop-api`, `svc-wms`), 1× certificate-expired (`archive.corp.example`),
4× certificate-expiring (`*.corp.example` on CRM, ERP, Reporting, Warehouse), 1× contract-expired (Archivium),
2× contract-notice (Payflow, Rhein IT Services), 1× vendor-without-dpa (Rhein IT Services: CRM, ERP), 1× vendor-former
(Klartext Consulting on Reporting) **[verified in the running app]**; their rules are tested in `parties.test.ts`. All
findings are also one list (Findings). The findings are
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

**D-15 A service or API account is its own item** (owner, 2026-12-05: "make service accounts their own item"). It answers
whose it is (its system and owner), where it lives (directory), how it proves itself (password, secret, certificate,
keytab, managed identity) and when the secret was last changed and must be again (rotation days). A link's `account` is a
reference now (D-14's value is gone); a certificate credential names its certificate and no other credential does
(`CertificateMissing`, `CertificateNotUsed`); a rotation is recorded on the day it happened, never ahead
(`RotationInFuture`), and not on a disabled account. The secret is never stored. The stored shape of `link_added` and
`link_changed` changed (`account` from a value to an id): the lock was reset as for D-8, nothing is stored durably yet.

**D-16 A certificate is its own item** (owner, same request): subject, kind, issuer, expiry, how it is renewed and the
components it is installed on, so one wildcard certificate on four systems expires once and is reported on each.
`RenewCertificate` must move the expiry later (`ExpiryNotLater`); a withdrawn certificate is installed nowhere.

**D-17 A vendor (supplier) is its own item** (owner, same request), as the prototype's vendor: roles (maker, SaaS provider,
hosting, support, supplier, contractor), the contract (end, notice period as `30d`/`6w`/`3m`/`1y`, SLA), whether a data
processing agreement is signed, certifications. A former vendor keeps its history. Which systems and components a vendor
makes or supports is on the system and the component, so the vendor's list derives it.

**D-18 A link attaches to an interface of its target** (owner, 2026-12-06: "the components of a system will have the
connections, and those should be linked to the other part. and they should 'attach' to the kind of connection point";
"we still need to say link uses this point, cause we want to derive firewall rules from it"). A component offers
interfaces, each a name unique in the component (`https`, `sql`), the application protocol and, for a network flow, port and
transport. A link names the interface it reaches instead of its own protocol, port and transport (D-14's three fields move
to the interface), so one firewall rule per active link follows from the Links list: source, target, the interface's
protocol, port and transport (copied columns). AddLink takes no target: the link's target is the interface's component
(`target <- Interface.component`, since step 4j; before, a target of another component was refused with
`Link.InterfaceOfOtherComponent`, an error that can't happen any more), and the interface must be active
(`Link.InterfaceNotActive`); a component that is decommissioned gets no new
interface (`Interface.InterfaceOfDecommissioned`). The link's key is source + interface + kind (the target follows from the
interface). The stored shapes of `link.started`, `link_added` and `link_changed` changed: the owner chose to reset Link's
entries in the lock, as for D-8; nothing is stored durably yet. The seed has 17 interfaces; every one is reached, so
`interface-unused` reports none on it **[verified by reading the seed]**.

**D-19 Retiring is shown as Sunset** (owner, 2026-12-10: "maybe we go with Sunset that keeps everything and then whenever
components have been retired we can retire the system"). The state, the tab and the findings read "Sunset" / "Auslaufend"
(before: "Retiring" / "Wird abgelöst"), and StartRetiringSystem is labelled "Start sunset" / "Auslaufen lassen". A system
in sunset keeps running and keeps everything: its components, links and documentation. Only the texts change: the state
stays `Retiring` in the events and the API, and the finding codes stay the prototype's (`component-of-retiring-system`,
`link-to-retiring`; docs/port-notes.md).

**D-20 A live system is retired through sunset** (owner, same request). RetireSystem runs from Sunset, or from Planned to
drop a plan; from Live it is refused (`SoftwareSystemState.NotAllowed`, test `LiveSystemRetiresThroughSunset`). The
seed's retired system goes Live → Sunset → Retired. The second half of the request is D-21.

**D-21 A system is retired once none of its components is active** (owner, same request: "whenever components have been
retired we can retire the system"; replaces D-5 for the system's own components). RetireSystem's guard asks the Components
list, `not any(Components where system == this and state == Active)`, and refuses with `SoftwareSystem.ComponentsActive`
("Components of the system are still active; decommission them first."); it needs Tarol 0.1.0-preview.23 (Tarol-Language
D-58, Tarol-Net N-37). Components of other systems that still need it are not asked: they stay reported
(`link-to-retiring`, `link-to-retired`), as D-5 says. The count is read from the list, so a component decommissioned or
added a moment ago may be counted or missed; `component-of-retired-system` stays (the prototype's code) and reports what such
a moment lets through, and no model test can reach it any more. The list's version went to 7 (its projection rebuilds). The
seed decommissions a retired system's components before retiring it and brings the projections up to date first, since it
runs before the hosted projections start (a list that has never run answers `Projection.Building`). On the seed:
0× component-of-retired-system (2 before), and the map has 8 arrows (the link to `legacy-sso` draws none) **[verified]**.
Tests: `ActiveComponentKeepsSystemInSunset`, `SystemRetiresOnceComponentsDecommissioned`; the end-to-end test "a system in
sunset is not retired while a component of it is active" (each fails once with the guard reversed) **[verified]**.

A system's page shows its connections twice: a diagram (`ConnectionsDiagram.svelte`, laid out by `connections.ts`) with
its components as boxes, the interfaces they offer as points on their left edge, the components of other systems that
reach it on the left and those it reaches on the right, each active link a line from its source to the interface it
attaches to (a line that skips a column runs in a lane above the boxes); and per component a list of what it offers,
what reaches it and what it reaches, each other end linked to its page. The Add link form names interfaces with their
component and what they offer (`ERP/erp-db:sql · Oracle Net 1521/TCP`); it asks no target.

**Screens (steps 4j, 4k; Tarol-Language D-43 … D-45, D-49).** The screens are grouped in the navigation: Landscape (systems,
components, frameworks, and the app's databases and shares through ScreenApp's `navGroups`), Operations (accounts,
certificates), Parties (vendors); the map and the findings stay above the groups. Tabs: systems in sunset, the firewall
rules (the active links) and the certificates in use; the three lists are computed pages, and ListScreen shows the model's
tabs over their rows. Related lists on the generated details: a component's interfaces, what it needs, what needs it and
its certificates; who reaches an interface; the links of an account; the accounts of a certificate; what a vendor makes or
provides (systems, components) and the systems it supports; a framework's users (the Components list's derived
`usesFrameworks`). Row commands: DropFramework on a component's frameworks, SetEndOfSupport and RemoveMajor on a
framework's majors. The system page is the catalogue's own (inherited needs, the connections diagram, findings, history);
its changes come through tarol-components' `ScreenActions`. The findings page stays the catalogue's: `Findings` (with
`extra`) has no filters, system column or CSV, and keys a finding by its item (upstream Svelte 20).

**Rollups (step 4k, Tarol-Language D-50).** Columns computed by the server from the rows that refer to a row: a system's
active components (Systems), a certificate's active accounts (Certificates), what a vendor makes or provides and the
systems it supports (Vendors). The browser computes the rest, each because the language can't say its condition (the
doc comments in the model and [Language 10](upstream/tarol-language-10-rollups.md) say which): a link counts only while
both its components are active, and a rollup's condition can't read a copy. The six reverse-question findings stay in the
UI for the same reasons (table above). The Components list carries the own protection needs (Tarol-Net 0.1.0-preview.20:
an optional enum column leaves the enum alone), so the browser reads no component's details.

**What the model says about its screens (step 4l, preview.21).** A system's state field is its "Lifecycle"
("Lebenszyklus"), every other aggregate's its "State" ("Status") (`states en … de …`, D-51); the catalogue's own lists read
the same `field.<Aggregate>.state` texts. A generated detail is headed by its view's `title` (D-52): the name, a
certificate's subject; a link has no member that names it and keeps the screen's title. The menu's groups are in the
model's order, Landscape, Operations, Parties (`navigation order`, D-53).

**Search (step 4l, D-54).** `searchable title name` on systems, components, interfaces, frameworks, accounts and vendors, a
certificate by its subject; the required kinds (and an interface's protocol) weigh less. The optional members (owner,
description, issuer, contact) can't be searched (`tarol check`, N-34), a vendor's roles are a list of an enum, and the
model has no personal data. The host keeps the index in memory like the store (`AddSearch(s => s.AddLandscape())
.UseInMemorySearch()`, `GET /api/search`); the header's search box opens a hit's page. It finds names only: an address
finding its zone (network-aware search) stays the catalogue's own next step.

**Fan-out (D-55): none.** The model has no reaction. Retiring a system doesn't decommission its components, removing an
interface doesn't remove its links and decommissioning a component doesn't remove its links: the catalogue reports them
(`component-of-retired-system`, `link-to-removed-interface`, `link-of-decommissioned`) until someone acts, as the
prototype does. A cascade (a `reactsTo … for each` on DecommissionComponent, say) would be the owner's decision and would
change what is reported.

Every new single reference is checked to exist when written (`reads X at input.x` on an optional input, Tarol-Net
0.1.0-preview.14's `[Read] Option<Id<X>>`, [request 06](upstream/tarol-net-06-read-optional.md)): a link's account, an
account's system and certificate, a system's and a component's vendor. None is fine; an unknown id is 422 `X.NotFound`
**[verified in the running host: no account 201, an unknown one 422 `Account.NotFound`]**. Lists of references (a
system's supporting vendors, a certificate's components) are not checked: `[Read]` takes one id.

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
| Tarol-Net N-8 (planned there) | fan-out: a decommissioned component removes its links | possible since 0.1.0-preview.21 (D-55, over a list's rows); not used: the catalogue reports `link-of-decommissioned` instead (above), the owner's decision |
| [Tarol-Net 04](upstream/tarol-net-04-history.md) | the change log shows memberless events (lifecycle steps), is in the OpenAPI document, takes several targets | **done** in Tarol-Net 0.1.0-preview.13: lifecycle steps in the history, rows typed by the generated `AuditRow`, one request for up to 100 targets (written by hand: Tarol-Svelte 03, Tarol-Net 05) |
| [Tarol-Svelte 03](upstream/tarol-svelte-03-array-query.md) | an array query value sent as repeated keys | **done** in Tarol-Svelte 0.1.0-preview.14: the lists filter vendors by role, systems by supporting vendor, certificates by component on the server (`?roles=Support&roles=Hosting` **[verified]**); the history sends its targets as the generated array since Tarol-Net 0.1.0-preview.15 (`changeHistory`) |
| [Tarol-Net 05](upstream/tarol-net-05-openapi-details.md) | the history's `target` as an array, a copied column required in the row schema, items of a list of ids | item 3 (list-of-ids items) **done** in Tarol-Net 0.1.0-preview.14; item 1 (history `target` as an array) merged in CLorat/Tarol-Net#161, in the next preview; item 2 open |
| [Tarol-Net 06](upstream/tarol-net-06-read-optional.md) (N-21) | `[Read]` on an optional reference | **done** in Tarol-Net 0.1.0-preview.14 (CLorat/Tarol-Net#160, published) and Tarol-Language (`reads` at an optional input); the catalogue reads its optional references |
| Tarol-Language D-36 | `emits E from input`: an event takes the same-name inputs, written mappings win | **done**, on Tarol-Language main (CLorat/Tarol-Language#7): 38 `emits` use it, 102 `f <- input.f` lines gone; the generated code is byte-identical **[verified]** |
| Tarol-Language D-37 | `@clorat/tarol` on GitHub Packages: the CLI and the skill, in lockstep with Tarol-Net; `generate` writes the skill to `.claude/skills` | **done** in Tarol-Language (PR open), unreleased: the catalogue installs it from `package.json`; generated with a local pack, net/ and ui/ unchanged byte for byte, the skill written **[verified]**. After the first release: `npm install` to commit `package-lock.json`, and `npm ci && npm run model:verify` in CI |
| [Tarol-Language 06](upstream/tarol-language-06-findings.md) | findings declared in the model (`finding code severity about X when …`), evaluated by the server, typed in OpenAPI | **done** in Tarol-Language 0.1.0-preview.15 (D-39), but only 8 of the 23 catalogue findings can be written and built: see 08 |
| [Tarol-Language 08](upstream/tarol-language-08-findings-gaps.md) | what the catalogue's findings need from `finding`: a generator bug (a reference through a list item builds no C#), codes with keywords, `names` through a checked optional reference, durations from fields, months, generated rollups | **done** in Tarol-Language 0.1.0-preview.16 (Tarol-Language#15): 10 findings are in the model; 13 stay in the UI, each for a reason in the table above. findings.ts and parties.ts lose 87 lines of rules and gain 58 of mapping, the loader and its type 14 (−15 net), the bundle gains 0.9 kB raw (0.06 kB gzip: the typed findings route) |
| [Tarol-Language 09](upstream/tarol-language-09-related-by-two-columns.md) | two related lists of one list on a view (a component's needs and needed-by): one message id for both | **done** in 0.1.0-preview.20 (D-49, with Tarol-Svelte 15): a component's needed-by and a vendor's supported systems on their pages |
| [Tarol-Language 10](upstream/tarol-language-10-rollups.md) | rollup columns in lists and reverse questions in findings, generating Tarol-Net's `[Count]`/`[Collect]` (N-23): every column `lists.ts` computes from referring rows, the 6 findings that wait for it | **done** in 0.1.0-preview.20 (D-50): the Systems, Certificates and Vendors lists have their rollups; what is left (conditions over copies, collects of records, the six findings) in the request's status **[verified]**; still refused in 0.1.0-preview.21 **[verified]** |
| [Tarol-Svelte 05](upstream/tarol-svelte-05-change-history.md) | a `ChangeHistory` component and loader over Tarol.Audit: many targets, paging, grouping into events, labels from messages | **done** in Tarol-Svelte 0.1.0-preview.15; the system page uses `changeHistory` and `ChangeHistory` (`history.ts` and its test deleted, −217 lines; main chunk +2.9 kB gzip) |
| [Tarol-Language 07](upstream/tarol-language-07-field-labels.md) | texts for a field of an enum or reference type (`confidentiality`, `system`, `source`) | open; meanwhile 34 `field.*` texts in `ui/src/lib/messages.ts`, English only |
| [Tarol-Svelte 06](upstream/tarol-svelte-06-history-numbers.md) | the history groups a port's digits ("5,432") | open; shown as it is meanwhile |
| [Tarol-Svelte 04](upstream/tarol-svelte-04-generated-screens.md) | generated screens, navigation and command forms from the model's screens and the OpenAPI document, with overrides | open: prompt written for a separate session |
| [Tarol-Net 07](upstream/tarol-net-07-rollup-columns.md) | list columns computed from the rows that reference a row (count, collect): a system's active components, a component's needs and needed-by, a major's users | **done** in Tarol-Net 0.1.0-preview.16 (`[Count]`, `[Collect]`), written by the language since 0.1.0-preview.20; used in step 4k |
| Tarol-Language D-35 | frozen states: one `frozen in S raises E` per aggregate instead of a state guard per command, `unfreezes` on the commands that may run there | **done**, on Tarol-Language main (CLorat/Tarol-Language#7): SoftwareSystem, Component, Certificate and Link are frozen; 17 guards gone; 38 model tests, three fail without the system's frozen line **[verified]** |
| [Tarol-Svelte 02](upstream/tarol-svelte-02-graph.md) | a graph component: layered layout, boxes as links, arrows as a list | **done**: `Graph` and `graphLayout` in Tarol-Svelte 0.1.0-preview.13; `graph.ts` keeps only what an arrow stands for, the layout is gone. A box's border no longer shows its worst finding (the findings count is coloured instead) |
