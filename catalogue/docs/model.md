# The domain model (milestone 1: apps)

Context `Landscape`, Tarol language v2. Generated with `@clorat/tarol` 0.1.0-preview.25 (`catalogue/package.json`, in lockstep with Tarol-Net), built against Tarol-Net 0.1.0-preview.25 with warnings as errors, its 75 model tests pass through the change pipeline,
and the typed client is generated with `tarol-codegen --strict` **[verified]**.

## Aggregates

| Aggregate | State | Lifecycle | Commands |
|---|---|---|---|
| **SoftwareSystem** (shown as "System") | name (unique), owner team? (D-43), description?, environment (production, QA/test, development; D-34), data held (classification?, categories, regimes; D-35, D-36), protection needs (confidentiality, integrity, availability), recovery objectives (RTO?, RPO?, reason?; D-30), DR site?, standby?, redundancy? (D-48), operations (monitoring tool and link, central logging, SIEM, alert team, support hours, who patches the OS, middleware and application; D-49), typed links (D-47) | Planned → Live → Sunset (state `Retiring`, D-19) → Retired; a plan may be dropped (Planned → Retired), a live system retires through sunset (D-20), once none of its components is active (D-21) | Plan, Rename, ChangeOwner, Describe, Classify, ChangeEnvironment, DescribeData, SetRecoveryObjectives, SetContinuity, SetOperations, PutLive, StartRetiring, Retire, Link/UnlinkDocumentation |
| **Subsystem** (D-66) | system (fixed), name (unique in the system, released when retired; never "(…)"), owner team? (D-43), description? | Active → Retired (frozen), once no active component belongs to it | Add, Rename, Change, Retire; a component's AssignComponentSubsystem, ClearComponentSubsystem |
| **Component** | system, subsystem? (D-67), name (unique in the system), kind, description?, frameworks (framework + major), own protection needs? and reason | Active → Decommissioned | Add, Rename, Describe, ChangeKind, Move, Assess, Use/DropFramework, Decommission |
| **Interface** (D-18; offered by a device, D-63) | offered by (a component or a device: `component?`, `device?` and the end's id `offeredBy`), name (unique in what offers it), protocol, port?, transport?, description?, exposure? (D-27) | Active → Removed | AddInterface, AddDeviceInterface, ChangeInterface, SetInterfaceExposure, RemoveInterface |
| **Link** (ends at devices, D-63) | source, target (each a component or a device: the end's id and `sourceComponent?`/`sourceDevice?`, `targetComponent?`/`targetDevice?`), interface (of the target, D-18), kind, purpose?, authentication?, account?; id derived from source + interface + kind | New → Active ⇄ Removed | AddLink (finds or starts it by its key), ChangeLink, RemoveLink |
| **Framework** | name, category, website?, majors (version + end of support?) | none | Register, Rename, AddMajor, SetEndOfSupport, RemoveMajor |
| **Account** (D-15) | name (unique), kind (service, API), system?, identity provider? (D-33), owner team? (D-43), description?, credential?, certificate?, rotation days?, rotated on? | Active ⇄ Disabled | Create, Rename, Change, SetCredential, RotateCredential, Disable, Enable |
| **Certificate** (D-16) | subject, kind (server, client, signing, authority), issuer?, serial?, expires, renewal (manual, automatic), owner team? (D-43), installed on (components) | Active → Withdrawn | Register, Change, Renew, SetInstallations, Withdraw |
| **Vendor** (D-17) | name (unique), roles, owner team? (D-43), contact?, support?, website?, contract (id, ends, notice period, SLA), DPA, certifications | Active ⇄ Former | Register, Rename, Change, SetContract, SetDataProcessingAgreement, SetCertifications, End, Resume |
| **Host** (D-23) | name (unique, released when decommissioned), kind (physical, virtual, cloud, appliance), operating system? (a framework and its major, D-4), owner team? (D-43), description?, site? (D-24), segment? (D-25), patch window? (D-32) | Active → Decommissioned (frozen), once no active component runs on it | Register, Rename, Change, Decommission; a component's AssignComponentHost, ClearComponentHost; AssignHostSite, ClearHostSite, AssignHostSegment, ClearHostSegment |
| **Site** (D-24) | name (unique, released when closed), kind (data centre, office, cloud region), location?, provider? (a vendor), owner team? (D-43), description? | Active → Closed (frozen), once no active host is at it | Open, Rename, Change, Close |
| **SiteConnection** (D-24; end devices D-38) | name (unique, released when ended), kind (site-to-site VPN, MPLS, leased line, cloud interconnect), site, peer (two different sites), provider?, bandwidth? (Mbit/s), redundant, contract id?, contract ends?, description? | Active → Ended (frozen) | Add, Rename, Change, End |
| **Segment** (D-25) | name (unique, released when retired), trust level (untrusted, DMZ, internal, restricted), VLAN?, address ranges (CIDRs), site?, owner team? (D-43), description? | Active → Retired (frozen), once no active host is in it | Add, Rename, Change, Retire; a host's AssignHostSegment, ClearHostSegment |
| **ClientNetwork** (D-26) | name (unique, released when retired), trust level, address pool (CIDRs), gateway (site and segment), MFA, identity provider? (D-33), reaches (segments, systems), provider?, clients?, owner team? (D-43), description? | Active → Retired (frozen) | Add, Rename, Change, MoveGateway, SetReach, Retire |
| **Note** (D-47) | about (any item's id), text, author, at | Pinned → Unpinned (frozen) | Pin, Change, Unpin |
| **Backup** (D-48) | system? or component?, what, site? or vendor?, frequency, kept days?, last restore test?, description? | Active → Retired (frozen) | Add, Change, RecordRestoreTest, Retire |
| **IdentityProvider** (D-29) | name (unique, released when retired), kind (Active Directory, Entra ID, other IdP, an application's own user store; fixed), product?, domain/tenant/issuer?, site? or cloud, MFA, takes users from (providers), trusts (providers), owner team? (D-43), description? | Active → Retired (frozen), once no active sign-in goes through it | Register, Rename, Change, SetFederation, Retire |
| **SignIn** (D-31) | system, identity provider, users (staff, customers, partners), protocol (OIDC, SAML, Kerberos, LDAP bind, local password), SSO, MFA, provisioning? (SCIM, AD/Entra groups, self-registration, by hand), description?, local (copied from the provider's kind); unique per system, provider and users until removed | Active → Removed (frozen) | Add, Change, Remove |
| **IdentityProvider** (D-29) | name (unique, released when retired), kind (Active Directory, Entra ID, other IdP, an application's own user store; fixed), product?, domain/tenant/issuer?, site? or cloud, MFA, takes users from (providers), trusts (providers), owner team? (D-43), description? | Active → Retired (frozen) | Register, Rename, Change, SetFederation, Retire |
| **MaintenanceWindow** (D-32, shown as "Patch window") | name (unique, released when retired), frequency (weekly, monthly, quarterly), weekday, week of the month?, days after?, start, hours, time zone, owner team? (D-43), description? | Active → Retired (frozen), once no active host is in it | Add, Rename, Change, Retire; a host's AssignHostPatchWindow, ClearHostPatchWindow |
| **NetworkDevice** (D-38) | name (unique, released when decommissioned), kind (firewall, core switch, access switch), vendor?, product?, operating system? (a framework and its major, D-4), owner team? (D-43), description?, site?, management segment?, patch window?, supported by? (a vendor), HA group? and role?, separated segments (a firewall's) | Active → Decommissioned (frozen) | Register, Rename, Change, AssignSite, AssignManagementSegment, AssignPatchWindow, SetSupport, JoinHaGroup, LeaveHaGroup, SetFirewallSegments, Decommission |
| **HaGroup** (D-39) | name (unique, released when dissolved), mode (active/passive, active/active, cluster, stack), owner team? (D-43), description? | Active → Dissolved (frozen), once no active device is a member | Form, Rename, Change, Dissolve |
| **DeviceConnection** (D-40) | device, peer (two different network devices), kind (uplink, port channel, stack link, HA sync link, inter-site trunk), speed? (Mbit/s), redundant, ports?, description? | Active → Removed (frozen) | Connect, Change, Remove; a host's ConnectHostToSwitch, DisconnectHostFromSwitch |
| **WirelessNetwork** (D-41) | SSID (unique ignoring case, released when retired), purpose (corporate, guest, IoT, production/OT), security (WPA3/WPA2-Enterprise, WPA3/WPA2-Personal, open with a captive portal), identity provider? (required for enterprise), segment, trust, sites, controller? (a network device) or cloud controller? (a vendor), the segments and systems it may reach, owner team? (D-43), description? | Active → Retired (frozen) | Add, Rename, Change, Move, SetSites, SetReach, SetController, Retire |
| **Device** (D-62; its subsystem D-68) | name (unique, released when decommissioned), kind (PLC, HMI, sensor or data logger, drive, camera, badge reader, printer, IoT, other; fixed), area (OT, IoT, printers: derived from the kind), vendor?, model?, firmware? (a framework and its major, D-4), quantity (1: a single device; more: a group), owner team? (D-43), description?, system?, site? and floor or room?, segment?, patch window? | Active → Decommissioned (frozen), once it offers no active interface | Register, Rename, Change, CountDevices, AssignSystem, ClearSystem, Place, ClearPlace, AssignSegment, ClearSegment, AssignWindow, ClearWindow, Decommission; AddDeviceInterface |
| **ComplianceRegime** (D-36) | name (unique, kept when retired), description?, owner team? (D-43) | Active ("In force") → Retired (frozen) | RegisterRegime, RenameRegime, ChangeRegime, RetireRegime |
| **DataRetention** (D-37) | system, data category (its key), kind (fixed months or until the purpose ends), months?, basis?, note?, deletion (automatic, manual, not deleted) | New → Recorded ⇄ Cleared | SetDataRetention, ChangeDataRetention, ClearDataRetention |
| **Team** (D-42) | name (unique, released when disbanded), description?, mail?, chat?, phone?, on-call note?, on-call schedule (address)?, members (people) | Active → Disbanded (frozen), once it owns no system that isn't retired | Form, Rename, Change, SetMembers, Disband |
| **Person** (D-42) | name, mail?, phone?, identity provider? (D-29), login? | Active → Left (frozen) | Add, Change, Leaves |

A system names its vendor (makes or provides it) and the vendors that support it (`SetSystemVendors`), a component its
vendor (`SetComponentVendor`) and its host (`AssignComponentHost`, `ClearComponentHost`), a host its site (`AssignHostSite`,
`ClearHostSite`), a link its account.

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

## Invariants (refused)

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

Nothing is reported: the catalogue has no findings (D-22). Decisions before D-22 that name a finding describe the catalogue
as it was then; the dropped codes are listed in `docs/port-notes.md`.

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
system's own guards raised the component's code. Fixed there (its D-33, CLorat/Tarol-Language#4); the model's tests name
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
a moment lets through, and no model test can reach it any more (since D-22 nothing reports either). The list's version went to 7 (its projection rebuilds). The
seed decommissions a retired system's components before retiring it and brings the projections up to date first, since it
runs before the hosted projections start (a list that has never run answers `Projection.Building`). On the seed:
0× component-of-retired-system (2 before), and the map has 8 arrows (the link to `legacy-sso` draws none) **[verified]**.
Tests: `ActiveComponentKeepsSystemInSunset`, `SystemRetiresOnceComponentsDecommissioned`; the end-to-end test "a system in
sunset is not retired while a component of it is active" (each fails once with the guard reversed) **[verified]**.

**D-22 The catalogue has no findings** (owner, 2026-12-10: "The owner doesn't want findings in the catalogue"). The
catalogue records the landscape and refuses what must not happen; it no longer reports states it allows. Removed: the
model's `model/findings.tarol` (11 findings) and their model tests, the host's `AddFindings`, `GET /api/findings` and the
findings-changed push (`AddUiEvents`, the message hub, the Tarol.Messaging.SignalR package), and in the app the Findings
page, the count per system on the map, the Findings section of a system's page, `findings.ts` and the party findings of
`parties.ts` (the 17 rules the model couldn't say). What replaces them:
* **Guards, unchanged**: frozen states, unique names, D-12, D-18's interface checks and the lifecycle D-19 … D-21 still
  refuse; they were never findings.
* **The lists show the facts a finding was computed from**: a certificate's expiry (red when past, amber within 30 days), a
  major's support (ended, ending, unknown, supported; column, filter and sort), a vendor's notice date and DPA, an
  account's rotation due date, the systems in sunset (tab), the states of a link's ends (Links list). A person filters for
  them instead of reading a finding.
* **No live reload**: without findings the push has nothing to say (Tarol-Net publishes `FindingsChanged` only for registered
  findings, and has no general "lists changed" event). Another person's change shows after Reload or after one's own
  change. The gap is upstream suggestion Tarol-Net 10 (`docs/upstream-suggestions.md`), not worked around in the host.
The finding codes, which are the prototype's, are listed in `docs/port-notes.md`. The Atlas prototype (`src/`, `ui/`) keeps
its checks; whether the one app has any is ADR-005's question. The upstream requests about findings (Language 06, 08, the
findings half of 10) are kept as history. Tests: the map and the detail end-to-end tests assert that no finding is shown
(each fails once with a finding put back) **[verified]**.

**D-23 A host is its own item; decommissioning one with active components on it is refused** (owner, 2026-12-12: "hosts, and a
component can be assigned to a host"). A host is the machine or VM components run on: a name (unique, case ignored, given
up when decommissioned so a rebuilt machine can take it, as a component's, D-13), its kind (physical server, virtual machine,
cloud instance, appliance), its operating system, an owner and a description. The operating system is a framework of the
category OperatingSystem and one of its majors (D-4 said so for milestone 2), so the Frameworks list's end of support covers
operating systems too and a framework's page lists the hosts that run it; that the framework is an operating system and has
the major is not checked (an optional `reads` has no fields to read). The field is `operatingSystem`, not `os`: the generated page labels a reference field by its name (Tarol-Language 07). A version without an operating system is refused
(`Host.OsVersionWithoutOs`). The model has no environment or location yet (the prototype's zones are network, not catalogue),
so a host has neither; they come with the network.
* **A component runs on at most one host**, or none (an external service, or not known). `AssignComponentHost` sets or
  changes it and refuses a decommissioned host (`Component.HostDecommissioned`, a guard on the read host as D-12's);
  `ClearComponentHost` removes it. Two commands, not one `SetComponentHost` with an optional host like `SetComponentVendor`:
  a guard can't read an optional reference's state ([upstream suggestion Tarol-Language 1](../../docs/upstream-suggestions.md)),
  and a decommissioned host must not get new components.
* **Decommissioning a host is refused while an active component runs on it** (`Host.ComponentsOnHost`: "Active components
  still run on the host; move them to another host or clear their host first."). Not a finding: the catalogue has none (D-22),
  and the model already refuses the same case for a system (D-21, `RetireSystem` asks the Components list). Vendors and
  certificates are not refused (a former vendor, a withdrawn certificate keep their references), but there the reference is
  history; a component running on a switched-off machine is a contradiction. The guard asks the Components list, so like
  D-21 a component assigned a moment ago may be missed; a decommissioned component may keep naming the host.
* The Components list (version 8) carries the host and its name; the Hosts list counts the active components on each host
  (a rollup) and copies the operating system's name. A host's page lists its components (a related list).
* The aggregate is `Host`; the hand-written host project's C# namespace moved from `Landscape.Host` to `Landscape.Hosting`
  (its project and assembly keep their names), because the type `Landscape.Host` and the namespace clash (CS0435), as D-7
  avoided for `System`.
Tests: `HostNameIsUniqueUntilDecommissioned`, `HostOsVersionNeedsOs`, `HostRunsAnOperatingSystem`, `ComponentRunsOnAHost`,
`NoComponentOnADecommissionedHost`, `ActiveComponentKeepsHostRunning`, `HostDecommissionedOnceItsComponentsAreGone`; each guard
and the name's release failed them once when reversed or removed **[verified]**. The seed has 11 hosts (one decommissioned),
three operating systems (Ubuntu, Red Hat Enterprise Linux, Windows Server) and 28 of its 29 components on a host; the
external `payflow` runs on none.

**D-24 Sites and site connections; a host is at a site; closing a site with active hosts is refused** (owner, 2026-12-12,
ADR-006 §2.5 E-20, P-9: "build the network, as far as people's questions need it"). The questions: "the VPN to Hamburg is
down: what is affected?", "which sites depend on which line, and on which provider?".
* **A site** is a data centre, an office or a cloud region: a name (unique, case ignored, given up when closed, D-13), its
  kind, its location (text: an address, a city, a region's name), its provider (a vendor: the colocation, the cloud; none for
  the organisation's own), an owner and a description. Closing it is refused while an active host is at it
  (`Site.HostsAtSite`), asked in the Hosts list as D-23 asks the Components list; its connections are not asked (one question
  per command, D-58): end them. A closed site is frozen.
* **A host is at one site**, or none where it isn't known. `AssignHostSite` refuses a closed site (`Host.SiteClosed`),
  `ClearHostSite` removes it: two commands for D-23's reason (Tarol-Language 1). The Hosts list (version 2) carries the site and
  its name; the Sites list counts the active hosts (a rollup). A component's site is its host's.
* **A site connection** joins two different sites (`SiteConnection.SameSite`, a field error at `peer`): a site-to-site VPN,
  MPLS, a leased line or a cloud interconnect, with its provider (a vendor of the new role Carrier, or any vendor), its
  bandwidth in Mbit/s, whether it is redundant (a second path of its own) and its contract (id and end; the vendor holds the
  notice and SLA). Its ends are `site` and `peer`; which is which says nothing, and they don't change: another pair is another
  connection. Its first site must be open (`SiteConnection.SiteClosed`); the peer's state is not checked, because a command
  can read one aggregate of a type by name ([Tarol-Language 4](../../docs/upstream-suggestions.md)). Ended connections keep
  their sites and provider as history, and are frozen.
* A remote-access (point-to-site) VPN is no site connection: its far end is a client network, not a site (E-21a, next).
* **What a connection carries** is computed in the browser (`ui/src/lib/network.ts`): the active links between active
  components whose hosts (active) are at its two sites, in either direction, their systems, and the other active connections
  between the same two sites ("Other paths"). Shown, never reported (D-22): a connection that carries links and has no other
  path is a column's empty cell, not a finding.
Tests: `SiteNameIsUniqueUntilClosed`, `HostIsAtASite`, `NoHostAtAClosedSite`, `ActiveHostKeepsSiteOpen`,
`SiteClosedOnceItsHostsAreGone`, `SiteConnectionJoinsTwoSites`, `SiteConnectionNeedsTwoSites`, `NoConnectionFromAClosedSite`,
`EndedSiteConnectionIsFrozen`; each guard, the frozen state and the name's release failed them once when reversed or removed
**[verified]**. The seed has three sites (Frankfurt DC at the colocation Mainhaus, the Hamburg warehouse, the Munich office),
every host at one (the scanner gateway moved to `wms-ham-01` in Hamburg), a site-to-site VPN Hamburg – Frankfurt and a
redundant MPLS line Munich – Frankfurt, both from the carrier Telekabel.

**D-25 Segments, a host's segment, and links across trust levels** (owner, 2026-12-12, ADR-006 §2.5 E-21). The security
question: "which links cross from a low-trust zone into a high one?", and the network view of the map.
* **A segment** is a zone or VLAN: a name (unique, case ignored, given up when retired), its trust level, its VLAN id
  (1–4094), its address ranges (a list of IPv4 or IPv6 CIDRs, checked by a pattern: `CidrTests`), the site it is at (none when
  it spans sites), an owner and a description. Retiring it is refused while an active host is in it (`Segment.HostsInSegment`,
  asked in the Hosts list as D-24); a retired segment is frozen. A segment's site and its hosts' sites are not checked to agree.
* **The trust levels are untrusted, DMZ, internal and restricted**, in this order (the owner's four; the prototype's six,
  `untrusted, partner, low, medium, high, restricted`, are mapped in the port notes). A partner network comes as a client
  network (E-21a).
* **A host sits in one segment**, or none: `AssignHostSegment` refuses a retired one (`Host.SegmentRetired`),
  `ClearHostSegment` removes it (two commands, D-23's reason). The Hosts list (version 3) carries the segment and its name.
  A component's segment is its host's.
* **A link crosses** from its source's segment to its target's (computed in the browser, `network.ts`): into higher trust,
  lower trust, the same level, or inside one segment; unknown when an end sits in no known segment (no host, or a host in no
  segment). The Links list has a column and filter "Crosses"; the Segments list counts the links into each segment from lower
  trust. Shown, never reported (D-22): it is a column, a badge and a dashed arrow, not a finding.
* **The network view** (the map's switch Systems / Network, `?view=network`): the active segments as areas, lowest trust
  first, the active hosts in them, one arrow per pair of hosts for the active links between their components, an arrow into
  higher trust dashed in amber with a ↑ badge; the arrows are listed below with the segments they join. Components on no host
  (an external service) are not drawn; hosts in no segment are drawn in an area of their own. The canvas draws systems or
  segments alike (`map/canvas.ts`: a `Look` gives each part's texts and colours).
Tests: `SegmentNameIsUniqueUntilRetired`, `HostSitsInASegment`, `NoHostInARetiredSegment`, `ActiveHostKeepsSegment`, and
`CidrTests` (10 cases: the model's tests can't name a validation failure, [Tarol-Language 6](../../docs/upstream-suggestions.md));
each guard, the frozen state, the name's release and the CIDR pattern failed them once when changed **[verified]**. The seed
has six segments: FRA DMZ (110), FRA Application (120, internal), FRA Database (130, restricted), FRA Management (199,
restricted, empty), HAM Warehouse LAN (20) and MUC Office LAN (30, with an IPv6 range); every host is in one.

**D-26 Remote access is a point-to-site VPN with grouped client networks** (owner, 2026-12-12: "remote access is just instead
of site to site: point to site, with grouped client networks"; ADR-006 E-21a). The question: "who can reach the very-high
database from home?"
* **A client network** is a named group of clients ("Admins", "Field staff", "Partner Nordwerk"): its address pool (CIDRs),
  the gateway it arrives at (an open site and an active segment, refused otherwise: `ClientNetwork.SiteClosed`,
  `ClientNetwork.SegmentRetired`; that the segment is at the site is not checked), whether its clients authenticate with MFA,
  its trust level (like a segment's), what it may reach (segments and systems; the ids of a list are not checked), the VPN's
  provider (a vendor), about how many clients, an owner and a description. Retired, it is history and frozen.
* It is no site connection: its far end is a group of clients, not a site (D-24). It is no segment either, but it behaves like
  one: **what it may reach** is computed in the browser (`network.ts`, `clientReach`): the active components on active hosts
  in the segments it names, and the active components of the systems it names. The Remote access list shows them with the
  highest protection need among them and the very-high components; Databases and shares get a column "Remote access" (the
  client networks that may reach each store); a segment's page lists the client networks that reach it or arrive there.
* **In the network view** a client network is an area of its own (first, lowest trust first) with one box for its clients
  (with or without MFA), and an arrow to each segment it may reach and to the hosts of each system it may reach; an arrow into
  higher trust is marked like a link's (D-25). Shown, never reported (D-22): a partner without MFA reaching the ERP is a row
  and an arrow, not a finding (the prototype's `vpn-no-mfa`).
Tests: `ClientNetworkArrivesAtAGateway`, `ClientNetworkNameIsUniqueUntilRetired`, `NoClientNetworkAtAClosedSite`,
`NoClientNetworkInARetiredSegment`; each guard, the frozen state and the name's release failed them once when reversed or
removed **[verified]**. The seed has three: Admins (MFA, internal, arriving in FRA Management, reaching management,
application and database), Field staff (MFA, reaching CRM and Warehouse) and Partner Nordwerk (no MFA, untrusted, reaching the
ERP).

**D-27 An interface says who can reach it: the internet, partners or only inside** (owner, 2026-12-12, ADR-006 E-23: "What do
we expose?" becomes one list).
* `exposure: Exposure?` on the interface, given when it is added or set later (`SetInterfaceExposure`); none recorded is
  internal only. It says what is meant; it is not checked against the segment the component's host sits in (no rule base,
  ADR-006). Optional, not required with a starting value, for two reasons found while building it **[verified]**: a field's
  starting value (`= Internal`) holds in the aggregate but not in the Interfaces list's row, which starts at the enum's first
  member (Internet), and `InterfaceAdded` can't become version 2 with `upcast from 1 { exposure <- Internal }`: an upcast takes
  no enum member ([Tarol-Language 7, 8](../../docs/upstream-suggestions.md)). An optional field added to a stored event reads
  old payloads as none (`EventJsonTests`). The same exposure set again is recorded again: two optionals can't be compared in
  `skip when` (Tarol-Language 9).
* **Exposed** (the app's page in the Network group, `#/exposed`): every active interface of an active component reachable
  from the internet or partners, widest first, with what it offers, its host, segment, trust level and site, its component's
  protection needs and the links to it. The Components screen's Interfaces have the model's tab "From the internet". The
  network view tags a host with the widest exposure of what runs on it (↗ Internet). Shown, never reported (D-22): the
  prototype's `over-exposed`, `exposure-violation`, `public-in-trusted-zone` are not ported.
* Not built: the impact page (E-1) doesn't exist yet, so "an affected path starts outside" has nowhere to show; the Exposed
  page and the network view carry it until then.
Tests: `InterfaceExposure`, `RemovedInterfaceKeepsItsExposure`, and `EventJsonTests` (an interface stored before reads with
none); the exposure's emission failed them when broken **[verified]**. The seed exposes the webshop's API and the payment
service to the internet and the ERP's API to partners.

**D-28 Required openings are derived, not recorded** (owner, 2026-12-12, ADR-006 E-22; no firewall rule base, routing or
IPAM). The app's page "Required openings" (Network group, `#/openings`, `ui/src/lib/openings.ts`) derives the firewall
openings the landscape needs, as the prototype's `RequiredFlows` does (`src/Tarol.Atlas.Analysis/Views.cs`):
* every active link between active components maps to its ends' endpoints: the active host a component runs on, or the
  component itself when it runs on none (an external service); one opening per source endpoint, target endpoint, protocol,
  port and transport (the target interface's), the links as its reason ("Needed by"); none on one endpoint;
* it goes **through a firewall** when its ends sit in different segments (the prototype's "filtered"); inside one segment it
  doesn't; with an end in no known segment it is not known. The trust crossing is shown as on Links (D-25);
* a client network (D-26) needs an opening from its pool to every active interface of what it may reach, its reason
  "remote access: <name>";
* the addresses are the segments' ranges and the client networks' pools: the catalogue has no IP addresses (no IPAM).
Not ported: the prototype's status against the rule base (allowed, missing, denied): there is no rule base (ADR-006). The
model has nothing new: the page reads the lists the snapshot already has. Unit tests in `openings.test.ts`; each rule failed
them once when broken **[verified]**.

**D-30 A system has recovery objectives; its components inherit the strictest along the links** (owner, 2026-12-12, ADR-006
§2.6 E-26, P-11: "Also a session for surviving a failure, but start with RTO/RPO. Patch windows, I guess."). The question:
"how long may it be down, how much data may it lose, and what does that ask of what it runs on?".
* **A system's RTO and RPO** (`recoveryTime`, `recoveryPoint`): how long it may be down, how much data (as time before the
  failure) it may lose. Each is optional (none: not agreed) and one of seven steps, strictest first: 15 min, 1 h, 4 h, 8 h,
  1 day, 3 days, 1 week (`RecoveryObjective`). Steps, not a free duration: an organisation agrees on a few tiers, and the
  lists sort, filter and compare them without parsing. A reason may go with them (`recoveryReason`). `SetSystemRecoveryObjectives`
  sets all three together, like ClassifySystem the needs (they are agreed together); the same values again are recorded
  again, because a skip can't compare two optionals (upstream Tarol-Language 9). A retired system is frozen (its error). The
  fields are named in words, not `rto`: a form labels an enum field by its name (upstream Tarol-Language 07); the lists head
  them RTO and RPO.
* **A component inherits the strictest RTO and RPO of every system that uses it**, along every chain of active links, as
  protection needs do (D-11): its own system's, and the effective objectives of the active components that use it. A shared
  database used by a 1-hour system must be back in an hour, whatever its own system says. On a tie its own system's stays.
  Unlike a protection need there is no own assessment of a component: an objective is what the business needs from the
  system, and a component can't need less than what uses it. Computed where it is shown (`recoveries` in
  `ui/src/lib/landscape.ts`), not stored, like D-11 and for the same reason; cycles end because an objective only becomes
  stricter. On the seed `crm-db` and `crm-api` need the Webshop's RPO of 15 min ("15 min (from Webshop)"), and `archive-share`
  the ERP's 4 h and 15 min **[verified]**.
* **Lists.** Systems (list version 4): RTO and RPO as columns and filters, strictest first, "(none)" for a system without.
  Components: the effective RTO and RPO, marked "(from <system>)" when another system sets them, and the filter "Objectives
  from". Hosts: the strictest RTO of the active components on the host (when the host is down, everything on it is), with
  the component that needs it. A system's page shows its objectives and reason and each component's effective ones.
* Shown, never reported (D-22): a component with a stricter objective than its host's other components, or a system without
  objectives, is a column value, not a finding.
Tests: `SystemHasRecoveryObjectives`, `RetiredSystemKeepsRecoveryObjectives`; the inheritance and the host's strictest RTO in
`landscape.test.ts` and `hosts.test.ts`, the lists and the form in `e2e/continuity.spec.ts`; each failed once when its rule
was reversed **[verified]**. The seed gives every live system objectives, from 1 h (Webshop, CRM, Integration Platform) to
1 week (Reporting); the retired intranet has none. Backups, a DR site and redundancy are the next steps of E-26.

**D-32 Patch windows are their own item; a host is patched in at most one** (owner, 2026-12-12, ADR-006 §2.6 E-26/E-27,
P-11: "… start with RTO/RPO. Patch windows, I guess."). The questions: "what goes down in window X?", "which critical systems
have all their hosts in one window?", "when is the next window?".
* **A maintenance (patch) window** (`MaintenanceWindow`, shown as "Patch window"): a name (unique, case ignored, given up when
  retired, D-13), a recurring schedule as readable fields, a time zone (IANA, `Europe/Berlin`; its pattern is checked, not
  that the zone exists), an owner and a description. The schedule: a frequency (weekly, monthly, quarterly), a weekday, for a
  monthly or quarterly window the week of the month (first … fourth, last) and optionally days after it, a start (`22:00`)
  and a duration in hours. "Every Tuesday 22:00, 4 h" is weekly on Tuesday; "the Saturday after the second Tuesday" is monthly,
  second Tuesday, 4 days after. Quarterly is in the first month of each quarter (January, April, July, October). Fields, not
  a cron text, so lists sort and filter them. A weekly window with a week of the month (`WeeklyHasNoWeek`) or a monthly one
  without (`WeekNeeded`) is refused. Retiring a window is refused while an active host is in it
  (`HostsInWindow`, asked in the Hosts list as D-25); a retired window is frozen.
* **A host is patched in at most one window**: `AssignHostPatchWindow` (not a retired window, `Host.WindowRetired`) and
  `ClearHostPatchWindow`, two commands for D-23's reason. The Hosts list (version 4) carries the window and its name.
* **The next coming** is computed in the browser (`ui/src/lib/windows.ts`) on the window's wall clock: the language has no
  recurring schedule and no time zones (upstream Tarol-Language 11). A window that spans a change of daylight saving time
  is taken as its hours on the wall clock. Shown as `2026-12-15 22:00–2026-12-16 02:00`, "(running)" while it runs.
* **Pages and columns** (no findings, D-22):
  * Patch windows (Operations): schedule, time zone, next window, hosts, the systems down in it, the systems that need them,
    and the strictest RTO among those down (D-30). A window's page lists its hosts.
  * What goes down: one row per window and system, either *down* (its active components run on the window's active hosts) or
    *needs what goes down* (it needs one of those components along any chain of active links: the map's "what needs it",
    `neighbourhood(…, 'neededBy')`, V3), with the components it goes through and its RTO.
  * Upcoming windows: every active window's comings in the next four weeks, earliest first.
  * Systems: "One window for all hosts" names the window when every active host the system runs on is in that same one (a
    host without a window makes it no), marked when the system's RTO is 4 h or stricter; "Patch windows of its hosts".
  * Hosts: the window and its next coming.
Tests: `PatchWindowScheduleIsReadable`, `HostIsPatchedInAWindow`, `NoHostInARetiredWindow`, `ActiveHostKeepsPatchWindow`
(each guard and the clear's skip failed them once when reversed); `windows.test.ts` (the schedule arithmetic, what goes down,
one window for all hosts; the offset, the link direction and the one-window rule each failed it once); `e2e/patch-windows.spec.ts`
**[verified]**. The seed has three windows: Tuesday night (weekly; web, app, integration and the Hamburg gateway), After Patch
Tuesday (databases, Windows, Oracle and the file shares) and Quarterly Saturday (ERP and archive); every host has one. The CRM
(RTO 1 h) runs on two hosts, both after Patch Tuesday, so "One window for all hosts" shows it.

**D-34 A system is labelled with its environment: production, QA/test or development** (owner, 2026-12-12: "a label if
the system is prod, qa/test, dev"; ADR-006 §2.6 E-28, reduced by the owner to a label). The question: "show me only
production", and "where does a test system reach into production?".
* **A label, not copies.** `environment` (`EnvironmentKind`: Production, QA/Test, Development) is a required field of the
  system. A test copy of the CRM is a system of its own ("CRM Test") with its own components, hosts and links; nothing ties
  it to the production CRM. ADR-006 E-28 proposed environments as copies of each system with their own components and hosts;
  the owner chose the label for now, so the model is not multiplied.
* **Required, from the plan on.** PlanSystem asks for it, and the event `Planned` carries it (version 2). A system stored
  before D-34 is production: `upcast from 1 { environment <- "Production" }` (an enum member can't be written in an upcast,
  upstream Tarol-Language 8; the member's name as a text works, unchecked). `ChangeSystemEnvironment` moves a system to
  another environment; the same one again records nothing (a skip); a retired system is frozen (its error).
* **Everywhere a facet.** Systems (list version 5): a column and filter. Components: their system's environment, as a column
  and filter. Hosts: the environments of the active components on the host, production first; a host shared by production
  and test shows both, marked. Links: the environments of both ends, "QA/Test → Production" marked where they differ, with
  the filters "Environment" (either end) and "Across environments". The map and the network view take an environment: only
  that environment's systems, or the hosts that run one of its active components, are drawn, with the links between them.
  The system's page names its environment.
* Shown, never reported (D-22): a test system calling a production database, or a host shared across environments, is a
  column value, not a finding.
Tests: `SystemHasEnvironment`, `RetiredSystemKeepsEnvironment`, the upcast in `EventJsonTests`; the rows and the map's and
network view's filters in `environments.test.ts`; the lists and the form in `e2e/environments.spec.ts`; each failed once when
its rule was reversed or removed **[verified]**. The seed: every existing system production; CRM Test and Webshop Test
(QA/Test) and Reporting Dev (Development) on two new hosts, Webshop Test publishing to production's `order-events` and
Reporting Dev reading production's `dwh`.

**D-35 A system says what data it holds; its components carry it along the links** (owner, 2026-12-12: "data sensitivity,
special compliance data with data retention"; ADR-006 §2.6 E-25). The questions: "where does personal data go?", "is it
protected as its data asks?", "is production data in test?".
* **What a system holds**, set together by `DescribeSystemData`: a **classification** (`DataClassification`: public, internal,
  confidential, strictly confidential; none: not classified yet), the **special categories** among its data
  (`DataCategory`: personal data, special categories of personal data (GDPR Art. 9), data of minors, financial data,
  payment card data, credentials and secrets, trade secrets; a new kind is a new member of the enum) and the **compliance
  regimes** it falls under (D-36). The regimes are stored unchecked (`reads` takes one id, as `supportBy`). A retired system
  is frozen. Systems list version 6: the three as columns and filters.
* **Data doesn't change the protection needs.** A class or a category suggests a confidentiality (confidential, personal,
  financial data, trade secrets: high; strictly confidential, special categories, minors, payment cards, credentials: very
  high; `suggestedConfidentiality` in `ui/src/lib/landscape.ts`). Where the system's (or a component's effective)
  confidentiality is lower, the column "Data suggests" shows "Very high (has High)", marked, with the filter "Confidentiality
  below data". Shown, never reported (D-22); the owner of the system decides.
* **Data flows along the links**, as protection needs do (D-11): every component holds its own system's categories and,
  along every chain of active links between active components, those of what it reads, consumes or calls (the target's data
  comes back to the source) and of what writes or publishes to it, or mounts it (the source's data reaches the target);
  `reads and writes` and `mounts` carry both ways. Each category keeps the systems it comes from: the Components list's
  "Data held" says "Personal data (from CRM, HR)", with the filters "Data categories" and "Data from", so "where does
  personal data go?" is one list. Computed where shown (`heldData`), like D-11 and D-30; the sets only grow, so cycles end.
* **Production data in test**: a system that isn't production (D-34) and holds personal data, special categories or data of
  minors shows them in the column "Personal data outside production".
* The system's page shows its data and each component's.

**D-36 A compliance regime is its own item** (owner, 2026-12-12: "Model them as their own items if the tarol-model skill allows
it cleanly"). It does: `ComplianceRegime` is an aggregate like Vendor (D-17), with a name (unique, case ignored, kept when
retired, D-13), a description and an owner; In force → Retired, frozen when retired; RegisterRegime, RenameRegime,
ChangeRegime, RetireRegime. The Compliance regimes page (a new menu group, Compliance) lists them with the systems under each
(a rollup `collect Systems.name by regimes`), and a regime's page lists them too. An enum was the other choice: fixed names,
no owner, no description, and a new regime would need a release; GDPR, PCI DSS, NIS2, an ISO 27001 scope and internal rules
differ per organisation. Retiring a regime doesn't remove it from the systems that name it (no fan-out, D-55).
Tests: `SystemHoldsData`, `RetiredSystemKeepsData`, `RegimeNameIsUnique`, `RetiredRegimeIsFrozen` (each failed once with
its frozen check or unique key removed); `data.test.ts` (the directions, chains, removed links, the suggestion, production
data in test; the flow's direction and the environment check each failed it once); `e2e/data.spec.ts` (the components'
"Data held" failed it once when it kept only own data) and an axe check of the regimes and a system's data **[verified]**.
The seed: GDPR, PCI DSS, NIS2 and ISO 27001 scope; every system's data, a new HR system with special categories, the
Webshop with payment card data under PCI DSS, CRM Test with a copy of the CRM's personal data.

**D-37 Retention is its own item per system and data category** (owner, 2026-12-12: "special compliance data with data
retention"; ADR-006 §2.6 E-25). The questions: "which systems hold personal data without a retention period?", "retention by
regime", and the record of processing activities.
* **`DataRetention`**, keyed by system and category like a link (D-1): how long the system keeps that category, as a number of
  months (`Fixed`, 1 … 1200) or **until the purpose ends** with a note that says when that is; the legal basis or reason; how
  it is deleted (automatic, manual, not deleted). `SetDataRetention` records it (New or Cleared → Recorded),
  `ChangeDataRetention` changes a recorded one, `ClearDataRetention` clears it; a cleared one comes back as itself with its
  history. A fixed period without months (`MonthsNeeded`) or "until the purpose ends" without a note (`PurposeNoteNeeded`)
  is refused at the field; a retired system's retention is refused (`DataRetention.SystemRetired`, its state read with
  `reads SoftwareSystem`). Its own aggregate rather than a list on the system: the language takes one statement per list
  per event, so "replace this category's entry" can't be one event (upstream Tarol-Language 13), and the keyed item gives the
  server's Retentions list, one row per recorded retention, for free.
* **The Retention page** (Compliance group): one row per category each system not retired holds, with its period, basis and
  deletion, or "Not recorded" (marked for personal data); a recorded retention of a category the system no longer holds stays,
  marked "no longer held". Filters: data category, personal data, "Retention recorded", regime, environment, deletion.
  Personal data and "Retention recorded: No" answer the first question; the regime filter the second; its CSV (System,
  Environment, Classification, Data category, Regimes, Kept, Legal basis or reason, Deletion) is the retention column of the
  record of processing activities. A system's page lists its retention per category.
* Shown, never reported (D-22).
Tests: `SystemKeepsDataForAPeriod`, `RetentionNeedsItsPeriod`, `RetiredSystemKeepsRetention` (each guard failed them once
when removed); `retention.test.ts` (cleared retentions and retired systems each failed it once); `e2e/retention.spec.ts`
(the "Retention recorded" filter failed it once) and an axe check of both pages **[verified]**. The seed records 12
retentions (ten years of books in the ERP and the archive, sick notes for a year in HR, card tokens for a month in the
Webshop, the Webshop's customer accounts until they are closed); the Warehouse, the Integration Platform and CRM Test hold
personal data without one.

**D-50 Due dates and gaps are to-do lists a person opens, not warnings the app raises** (owner, 2026-12-13, ADR-006 P-3:
"due dates and gaps, as to-do lists without severity"; "implement your recommendations"). D-22 stands: the catalogue has no
findings. A to-do list is a page someone opens and reads top to bottom: what comes due and when, what is incomplete. So
* no severity, no colour that means "bad", no badge or count in the menu or header, no code per kind of line, nothing that
  turns red by itself; an item's date or a protection need may order a list, and a passed date reads "12 days ago";
* every line says what to do ("Renew", "Rotate", "Plan migration") and links to where it is done;
* the lists are computed where they are shown, from what the landscape says, like every other page; nothing is stored,
  acknowledged or dismissed. A line goes away when the landscape changes (renewed, rotated, migrated, filled in).

**D-51 The Due inbox** (ADR-006 E-4, theme 2). One page (`#/due`, in the menu right under the map), sorted by date, what has
passed first. A line: when (the date, a patch window's wall-clock time, and "in 12 days" or "3 days ago"), what, what to do,
its owner team (D-43), and what it concerns, linked to the item's page. It covers what is in use:
* an active certificate's expiry: "Renew" (its team; the components it is installed on);
* an active account's next rotation, rotated on plus its rotation days: "Rotate" (its team; its system);
* a framework or operating system major's end of support, where active components or active hosts use it: "Plan migration"
  (the teams of their systems and of the hosts; the components and hosts);
* an active vendor's last day to give notice, the contract's end minus the notice period (`noticeBy`, as the Vendors list):
  "Renew or give notice" (its team; what it makes or supports);
* an active patch window's next coming (D-32): "Prepare patching" (its team; its hosts);
* an active backup's next restore test (D-48), 12 months after the last one, the rule of the Backups list: "Test a restore"
  (the team of the system it backs up; that system). A backup never tested has no date; the Backups list shows it.
Not covered, because the model has no date for it: a retention's review (D-37 records a period, not a review date). Filters: "Within" the next 30, 90 or 365
days or later (what has passed is in every horizon), kind, and "Owner team" (D-43, as on every list); the filters are in the
URL like every list. "Mine" needs the signed-in person: teams name their people (D-42), but who is signed in is mapped to a
person by My landscape (E-10), so until then the owner-team filter is the way to one's own lines. The computation is
`dueItems(snapshot, today)` in `ui/src/lib/due.ts`; each line carries its teams' ids, and `dueFor(items, teamIds)` gives My
landscape its "Due for me".
Tests: `due.test.ts` (the order, the owners and concerns, what is left out, the horizons, "due for me"; the active filter,
the horizon rule and the teams' names each failed it once), `e2e/due.spec.ts` (the horizon filter failed it once when broken) and an axe check
**[verified]**. The e2e assertions hold on any date: .NET 6 has passed, the weekly window always comes within a week. The system's page now loads in a chunk of its own, like the
map, and the framework packages build into a chunk of their own (Vite's code-splitting groups), so the app's chunk stays
well below Vite's 500 kB warning.

**D-52 Open questions: what the landscape doesn't say yet, answered in place** (ADR-006 E-12, theme 2; owner 2026-12-13, P-3
as D-50). Named to-do lists that help complete the landscape, never "health" or "findings". The overview (`#/questions`,
in the menu under Due) names each question with the number of its lines ("3 open", or "Answered everywhere") and links to
them; the list (`#/questions/list`) has one line per item and question, the question's detail, the systems it serves and
its highest protection need (C, I or A of what it serves; a component's effective needs, D-11), the most important first.
The questions, of what is in use (nothing retired or decommissioned):
* Which team owns this system? (a system not retired without an owner team, D-43) — answered by ChangeSystemOwner;
* Where does this component run? (an active component on no host) — AssignComponentHost, with the host picker;
* Where is this host? (an active host without a site, else without a segment) — AssignHostSite or AssignHostSegment;
* How does this link authenticate? (an active link between active components without authentication) — ChangeLink, which
  starts from the link's purpose and account so they are kept;
* How fast must this system be back? (no RTO or no RPO, D-30) — SetSystemRecoveryObjectives;
* How long is this personal data kept? (personal data held without a retention, D-37) — SetDataRetention for that category;
* How do people sign in to this system? (no active sign-in, D-31) — AddSignIn for the system;
* When does this move off an unsupported version? (an active component on a major past its end of support) — no single
  command: a migration to plan; its line links to the component.
"Answered in place": the line's Answer column has a button that opens the model's form of that command for the row
(`RowFix.svelte`: tarol-components' `CommandForm` with the row's id or inputs filled in and its current values), so the
validation and the server's errors are those of the Actions menu; a change reloads the landscape and the line goes away.
The button is named like the Actions menu (the command's message, else its name in words). The computation is
`questionRows` in `ui/src/lib/questions.ts`. No severity or colour (D-50): the need orders the lines and is shown as text.
Tests: `questions.test.ts` (what is asked of what, the order by need, the fix per question, the counts; asking retired
systems and dropping the order each failed it once), `e2e/questions.spec.ts` (the overview's counts and links, the order,
an answer in the row; it failed once without the row's button), an axe check of both pages and the row's form
**[verified]**. The system page and the map now load in chunks of their own, so the main chunk stays below Vite's 500 kB.

**D-53 Edit in place and bulk edit** (ADR-006 E-15, theme 2; owner 2026-12-13). A field is changed where it is read, by the
command the model already has for it, so the validation and the server's errors are the Actions menu's; the catalogue adds
no command and no rule.
* In a list row: a small pencil button after the value opens that command's form for the row, with the row's id and its
  current value filled in (`TableColumn.edit`, the `RowFix` of D-52, compact): Systems' owner team (ChangeSystemOwner) and
  environment (ChangeSystemEnvironment), not on a retired system; Components' host (AssignComponentHost) and Hosts' patch
  window (AssignHostPatchWindow), on active ones. The button is named "<command>: <item>".
* On a system's page: the environment, the owner team and the recovery objectives (SetSystemRecoveryObjectives), not on
  a retired system.
* Bulk: Systems, Components and Hosts have "Select rows". It shows a checkbox in each row's first cell and "Select all
  shown" (the rows the list shows after its filters and search). With rows selected, a bar offers the list's commands
  (systems: set the owner team or the environment; components: assign a host, offered only active hosts; hosts: set
  the patch window, offered active windows or none) and one value. "Apply to N" runs the command once per row, one after
  the other, each its own change through the generated client, so a row the model refuses doesn't stop the others. It
  then sums up "N changed, M refused" and lists each refused row with the model's message (a decommissioned component, a
  frozen host). The landscape reloads once at the end. `bulk.ts` (pure: options, outcome, summary, the run),
  `BulkEdit.svelte`, the selection in `LandscapeList.svelte`.
Selection is opt-in so that a list's cells keep their accessible names and columns when not selecting.
The Due inbox's and the open questions' list definitions (`todo-lists.ts`, with `due.ts` and `questions.ts`) and the bulk
bar (`BulkEdit.svelte`, `bulk.ts`) load in chunks of their own when first needed, as the map and the reports do: the main
chunk went from 493.9 kB to 473.0 kB (Vite's build, 2026-12-13) **[verified]**.
Tests: `bulk.test.ts` (outcomes from a success, a refusal and a field error; the summary; the run in order; the summary
taking every outcome as a success failed it once), `e2e/edit.spec.ts` (a value changed in its row; three components moved
to another host and back in bulk; two systems set to Development in bulk, the retired one refused with the model's
message; a system's page starting the recovery objectives' form from its values; without the row's current value and
with every outcome counted as a success all three failed once), axe checks of the bulk bar and the row's form
**[verified]**.

A system's page shows its connections twice: its context (ADR-005 V2; `src/lib/map/context.ts`, `SystemContext.svelte`,
laid out by the map's ELK worker) with its components in its box, the interfaces they offer as ports on their left edge,
and the components of other systems that reach it or that it reaches in theirs, each active link an arrow to the port of
the interface it attaches to; and per component a list of what it offers, what reaches it and what it reaches, each other
end linked to its page, with links to the map showing what needs the component and what it needs (V3). The Add link form names interfaces with their
component and what they offer (`ERP/erp-db:sql · Oracle Net 1521/TCP`); it asks no target.

**Screens (steps 4j, 4k; Tarol-Language D-43 … D-45, D-49).** The screens are grouped in the navigation: Landscape (systems,
components, frameworks, and the app's databases and shares through ScreenApp's `navGroups`), Operations (hosts, patch windows, accounts,
certificates, and the app's What goes down and Upcoming windows pages; D-32), Network (sites, site connections, segments, remote access, and the app's Exposed and Required openings pages; D-24 … D-28), Parties (vendors); the map stays above the groups. Tabs: systems in sunset, the firewall
rules (the active links) and the certificates in use; the three lists are computed pages, and ListScreen shows the model's
tabs over their rows. Related lists on the generated details: a component's interfaces, what it needs, what needs it and
its certificates; who reaches an interface; the links of an account; the accounts of a certificate; what a vendor makes or
provides (systems, components) and the systems it supports; a framework's users (the Components list's derived
`usesFrameworks`). Row commands: DropFramework on a component's frameworks, SetEndOfSupport and RemoveMajor on a
framework's majors. The system page is the catalogue's own (inherited needs, the connections diagram, history);
its changes come through tarol-components' `ScreenActions`.

**Rollups (step 4k, Tarol-Language D-50).** Columns computed by the server from the rows that refer to a row: a system's
active components (Systems), a certificate's active accounts (Certificates), what a vendor makes or provides and the
systems it supports (Vendors). The browser computes the rest, each because the language can't say its condition (the
doc comments in the model and [Language 10](upstream/tarol-language-10-rollups.md) say which): a link counts only while
both its components are active, and a rollup's condition can't read a copy. The Components list carries the own protection needs (Tarol-Net 0.1.0-preview.20:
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
interface doesn't remove its links and decommissioning a component doesn't remove its links: they stay as they are until
someone acts (since D-22 nothing reports them; a link's state and its ends' states are in the Links list). A cascade (a
`reactsTo … for each` on DecommissionComponent, say) would be the owner's decision.

Every new single reference is checked to exist when written (`reads X at input.x` on an optional input, Tarol-Net
0.1.0-preview.14's `[Read] Option<Id<X>>`, [request 06](upstream/tarol-net-06-read-optional.md)): a link's account, an
account's system and certificate, a system's and a component's vendor. None is fine; an unknown id is 422 `X.NotFound`
**[verified in the running host: no account 201, an unknown one 422 `Account.NotFound`]**. Lists of references (a
system's supporting vendors, a certificate's components) are not checked: `[Read]` takes one id.

**Copied names (Tarol-Language D-34).** The server's lists carry the referenced names: components `systemName`, links
`sourceName`, `sourceSystem` (a copy of the component list's copy), `targetName`, `targetSystem`; a rename re-copies them in
the same batch **[verified: renaming CRM shows "CRM Online" on its components' rows]**. The browser still derives most rows
from its snapshot, because protection inheritance needs the whole graph; the Links list uses the copies.

**D-29 An identity provider is its own item** (owner, 2026-12-12, ADR-006 §2.6 E-24, P-10: "at the end of the day we run
applications, so everything we do should support those"). The model said nothing about how people sign in: an account's
directory was free text. The first of three steps:
* **An identity provider** is an Active Directory (forest or domain), an Entra ID tenant, another IdP (Keycloak, Okta,
  Zitadel, ADFS: the product is text) or an application's own user store (kind "local"). Its kind is fixed (an AD doesn't
  become a user store; a new kind is a new item); its name is unique until it is retired, then it is history and frozen.
* **Where it runs:** a site (D-24), or the cloud (a service its vendor runs, at no site); both at once is refused
  (`IdentityProvider.CloudAtSite`). That the site is open is not checked: an optional reference's state can't be read
  (Tarol-Language suggestion 1). An application's own store has neither: it runs where its system runs.
* **MFA:** whether every sign-in through it asks for a second factor (Entra's conditional access, yes; AD, no).
* **Federation:** the providers it takes its users from (synchronised: Entra Connect from AD) and those whose sign-ins it
  accepts (trusts: Entra federated to ADFS on AD, an IdP trusting Entra), as two lists of providers. Their ids are not checked
  (a list of references can't be read), nor that a provider names itself (a guard can't name its own aggregate's id:
  Tarol-Language suggestion 10). A provider's page lists the providers that take their users from it and those that trust
  it, so what fails with it starts on its page; the Identity providers list shows both directions as columns.
* The model's tab "Own user stores" is the first answer to "which applications still have their own passwords?"; step 2
  (how users sign in to each system) makes it per system.
Tests: `IdentityProviderRunsAtASiteOrInTheCloud`, `NoCloudIdentityProviderAtASite`, `IdentityProviderNameIsUniqueUntilRetired`,
`IdentityProviderFederation`; the guard (in either command), the frozen state and the name's release failed them once when
reversed or removed **[verified]**. The seed has five: AD corp (Frankfurt DC), Entra ID (cloud, MFA, synchronised from and
federated to AD corp), Customer login (Keycloak 24 in Frankfurt, for the webshop's customers), and the own user stores of the
document archive and the ERP.

**D-31 A system's ways in are sign-ins of their own** (owner, 2026-12-12, ADR-006 E-24, P-10, step 2: "how users sign in to
each system"). A system may have more than one way in: staff through Entra ID, customers through a store of their own.
* **A sign-in** is one way in: a system, an identity provider, who signs in (staff, customers or partners), the protocol
  (OpenID Connect, SAML, Kerberos/Windows integrated, LDAP bind, local password), single sign-on yes/no, MFA yes/no and how
  users get access (SCIM, AD or Entra groups, self-registration, by hand). Staff and partners through one provider are two
  sign-ins.
* **Its own aggregate, not a list on the system**, for the reasons of D-1: no rule holds for a system and its sign-ins in one
  transaction; a list of sign-ins has columns, filters, a tab and a provider's related list with today's language, where
  a list of records on the system would be its row's JSON only (no filter, no `related`); and removing one is a change of its
  own with its history. One way in per system, provider and users (`unique (system, identityProvider, users)`, released when
  removed: `SignIn.SignInExists`); system, provider and users don't change (another is another way in).
* **Checks:** a retired system gets no new sign-in (`SignIn.SystemRetired`), nor does a retired provider give one
  (`SignIn.ProviderRetired`); a local password goes with an application's own user store only (`SignIn.PasswordNotLocal`,
  when added and changed: the sign-in keeps `local`, copied from the provider's kind, which doesn't change, D-29). A provider
  is retired once no active sign-in goes through it (`IdentityProvider.SignInsThrough`, asking the SignIns list, D-58).
* **MFA at a way in** is the sign-in's own or its provider's for every sign-in (Entra's conditional access): the lists show
  "Yes", "Yes (provider)" or "No". A system's **staff MFA** is "No" when one active staff sign-in has neither.
* **The questions as columns, tabs and filters, never findings (D-22):** "which applications still have their own
  passwords?" is the Sign-ins tab "Own passwords" and the Systems filter "Own passwords"; "which systems use AD corp?" the
  Sign-ins and Systems filters by provider and the provider's page ("Systems signing in through it"), the Identity providers
  list's "Systems signing in"; "which systems have no MFA for staff?" the Systems filter "Staff MFA". A system's page lists
  its ways in.
Tests: `SystemHasTwoWaysIn`, `SignInIsUniqueUntilRemoved`, `LocalPasswordOnlyWithOwnStore`, `NoSignInToRetiredSystem`,
`NoSignInThroughRetiredProvider`, `ProviderKeptWhileSystemsSignInThroughIt`; each guard, the frozen state and the key's
release failed them once when reversed or removed **[verified]**. The seed gives every system a way in (ten): staff through
Entra ID (Webshop's back office, ERP, CRM, Reporting) or AD corp (Warehouse, Integration Platform, Legacy Intranet), the
webshop's customers through Customer login, the ERP's partners and the archive's staff with their own passwords.

**D-33 Accounts and client networks name their identity provider** (owner, 2026-12-12, ADR-006 E-24, P-10, step 3: "all
service accounts in AD forest corp" and "everything that breaks if Entra is down" are answers, not searches).
* **An account is in an identity provider** (`identityProvider: IdentityProvider?`) in place of the directory's name as text
  (`DirectoryName` is gone). `Account.Created` and `Account.Changed` are version 2; a stored version 1 reads with no provider
  (`upcast from 1 { identityProvider <- null }`): a name can't become a reference. The catalogue's store is in memory and the
  seed names the providers, so nothing is lost here; the seed's five directory names became providers (AD corp, Entra ID,
  and three new ones: Payflow's merchant portal, other IdP in the cloud; the shop search's and the warehouse API's own keys,
  local stores). The Accounts list (version 3) has the provider's name as a column and filter.
* **A client network's clients sign in with an identity provider** (`identityProvider: IdentityProvider?`), the one that
  asks for their second factor when `mfa` is set (D-26). `ClientNetwork.Added` and `Changed` are version 2 with the same
  upcast; ClientNetworks list version 2. Seed: the admins and the field staff through Entra ID, the partner through AD corp.
  That the provider enforces MFA itself is not required: a VPN may ask for the second factor through RADIUS.
* **A provider's page is "what breaks if it is down"**: the systems signing in through it, the accounts in it, the
  remote access signing in through it, and the providers that take their users from it or trust it (related lists). The
  Identity providers list has the same as columns (systems, accounts, remote access), active ones only. Only the first step
  down the chain: a provider that trusts one that trusts this one isn't followed (the impact page, E-1, is still open).
Tests: `AccountInAnIdentityProvider`, `ClientNetworkSignsInThroughAProvider`, and `EventJsonTests` for the stored version 1
of each; the model tests failed once when the commands dropped the provider **[verified]**. The upcast tests pass without
the upcast too (a missing optional reads as none), so they guard the old payloads, not the upcaster.

**D-46 "What is affected?" starts from any item** (owner, 2026-12-13, ADR-006 P-2 theme 1 "answer in a minute", E-1:
"implement your recommendations"). One page (`#/impact`, `ui/src/lib/impact.ts`, `impact/ImpactPage.svelte`) answers what
goes down with an item, directly and down every chain of active links (the map's `neighbourhood(…, 'neededBy')`, V3, as
D-32's "What goes down"). The model has nothing new: the page reads the snapshot.
* **Starts.** A host, a site, a segment and a patch window take down the active components on their active hosts; a site
  connection cuts the active links between components at its two sites, unless another active connection joins them; a
  client network's clients lose what it reaches (D-26); an identity provider leaves no sign-in where it is the way in (D-31)
  and cuts the links that authenticate with its accounts (D-33); a framework's major takes down its users and, for an
  operating system, what runs on the hosts with it (patching restarts them); a system its components; a component itself.
  A network device (D-38): a firewall cuts the active links between two segments it separates, unless another active member
  of its HA group (D-39) stays up; the devices of all starts are taken together, so an HA pair is down only when both are
  (a patch window takes its firewalls too, so "both members in one window" shows here). Since D-40 a network device also
  takes down what runs on the hosts that lose connectivity with it (`whenDown`: on it, or behind a switch cut off with it),
  worked out over the devices of every start together like the firewalls: a patch window walks its switches, and an access
  switch with two uplinks is cut off only when both are down. A start kind is a resolver in a registry (`registerImpactStart(kind, resolver)`): items
  the model gains later plug in with what they take down, cut or switch off.
* **Where.** "What is affected?" beside every generated detail of those items (ScreenApp's `asides`; a link per major on
  a framework's page), at the top of a system's page, and over a list's rows shown (`?list=hosts&…&show=impact`, by
  ListScreen's own rule, as "Show on map").
* **The page.** A sentence first ("Patching host app-fra1-01 affects 2 systems, 1 of them with an RTO under 4 h"), then each
  affected system with how (down, loses a link, needs what goes down, no sign-in, unreachable remotely), what it goes
  through, its RTO, RPO, C, I, A and owner, the most critical first (the strictest RTO, then the highest availability need),
  then the chain on a small map (the map's graph with a `focus` set). The URL is the page (`?impact=host:<id>&impact=…`);
  "Copy link" and "Copy as text" (the sentence and a tab-separated table) share it. Shown, never reported (D-22).
Tests: `impact.test.ts` (every start kind, the chain, a redundant line, a firewall and its HA partner, a kind registered
later, the order; the link direction, the order, the other-line rule and the HA rule each failed it once), `e2e/impact.spec.ts` (from a host's page, a list's rows,
a system, a framework's major, a line, a firewall alone and its HA pair; copy; the order failed it once) and an accessibility check **[verified]**.

**D-38 A network device is its own item; a firewall says which segments it separates** (owner, 2026-12-13, ADR-006 E-31,
P-12: "Firewall also if they act as HA. Same switches, I guess core switches and 'normal', and how they are connected?").
* **A network device** is a firewall, a core switch or an access switch (a wireless controller, VPN gateway and router come
  with their steps): a name (unique, case ignored, given up when decommissioned, D-13), its maker and product, its operating
  system as a framework major (D-4, so the Network devices list shows its end of support as the Hosts list does), its site
  (D-24, open), the segment it is managed from (D-25, active), its patch window (D-32, active), the vendor supporting it
  under contract (D-17; a separate command, `SetDeviceSupport`, because a command reads one aggregate of a type,
  Tarol-Language 4), its HA group and role (D-39), and, for a firewall, the segments it separates (`SetFirewallSegments`,
  refused for any other kind: `NetworkDevice.NotAFirewall`; the ids of a list are not checked). Its kind doesn't change:
  another kind is another device. Placement has no "clear" commands yet: a device is moved, not unplaced.
* **The required openings (D-28) name what they pass**: the active firewalls that separate the source's or the target's
  segment, and for a client network the device it arrives at (instead of the firewalls of its gateway segment); the members
  of one HA group are one entry, "fw-fra (Active/passive)". An opening through a firewall with none recorded still says
  "Yes"; the Required openings page filters by firewall, and a device's row counts the openings that pass it.
* **What ends on a device**: a site connection names the firewall it ends on at its site and at its peer
  (`SetSiteConnectionDevices`; not checked to exist or be active: two references to one aggregate type, Tarol-Language 4),
  a client network the device its clients arrive at (`SetClientNetworkGatewayDevice`, checked to exist). The Site
  connections list (version 2) and the Client networks list (version 3) carry them; a device's page lists both.
* Not built in this step: a device's page doesn't list the openings through it (a generated page can't show a computed
  list; the device's row counts them and the Required openings page filters by firewall); patch windows don't yet count
  network devices in "what goes down".

**D-39 An HA group is its own item** (same request). "The firewall" a flow passes is often a pair; the pair has a name of
its own that openings, connections and people use ("fw-fra"), so it is an aggregate, not a field on the device: a name
(unique, released when dissolved), its mode (active/passive, active/active, cluster, a switch stack or virtual chassis),
an owner and a description. A device joins one group in a role (active, passive, member; `JoinHaGroup` refuses a dissolved
group) and leaves it; a group is dissolved once no active device is a member (`HaGroup.MembersInGroup`, counted in the
Network devices list). Whether the active members share one patch window or one site is a column of the HA groups list,
never a finding (D-22).
Tests: `NetworkDeviceNameIsUniqueUntilDecommissioned`, `NetworkDeviceOsVersionNeedsOs`, `NetworkDeviceIsPlaced`,
`NetworkDeviceNotInARetiredWindow`, `FirewallsFormAnHaPair`, `ActiveMemberKeepsHaGroup`, `OnlyAFirewallSeparatesSegments`,
`ConnectionsEndOnFirewalls`; each guard, the frozen state and the name's release failed them once when reversed or removed
**[verified]**. The seed has a FortiGate pair at each site (fw-fra, fw-ham, fw-muc; Munich's FortiOS 7.0 is out of
support; Hamburg's members share the window "Firewall A"), the VPN Hamburg – Frankfurt ending on fw-ham-1 and fw-fra-1,
and the client networks arriving at fw-fra-1.

**D-40 Devices are connected; a host names its switch; what loses connectivity is walked, not recorded** (owner,
2026-12-13, ADR-006 E-31, P-12, step 2: "Same switches, I guess core switches and 'normal', and how they are connected?").
* **A device connection** is a cable or bundle between two network devices: an uplink, a LAG or port channel, a stack link,
  an HA pair's sync link or a trunk between sites, with its speed, whether it is redundant (two cables of its own) and its
  ports. It joins `device` (the one that uplinks: the access switch, the firewall) and `peer`; its ends don't change. They
  must differ (`DeviceConnection.SameDevice`), and the first must be active (`DeviceConnection.DeviceDecommissioned`); the
  peer's state is not checked (Tarol-Language 4). A removed connection is history and frozen.
* **A host is connected to one switch** (`ConnectHostToSwitch`: an active device that is no firewall, `Host.NotASwitch`;
  `DisconnectHostFromSwitch`). The Hosts list (version 6, after the team in version 5, D-43) carries it. Core switches in a stack or virtual chassis are an HA
  group of mode Stack (D-39).
* **What loses connectivity if a device fails** (`ui/src/lib/devices.ts`, `whenDown`): without the device, the active
  devices that reach no active firewall or core switch over the active connections (the map's `neighbourhood` walk, from
  each such root), the active hosts connected to the device or to them, their active components and systems. The Network
  devices list shows it per device ("Cut off if it fails", "Systems cut off"; "Show on map" lights those systems), the
  devices each one uplinks to, and whether an access switch hangs on a single uplink: columns, never findings (D-22).
* **The network view** (option "Network devices", on by default) draws each site's active devices as an area, an arrow per
  active device connection (a firewall's uplink drawn from its core, so the core sits between the access switches and the
  firewalls), one from each firewall to the segments it separates and one from each host to its switch.
Tests: `AccessSwitchUplinksToCore`, `RemovedDeviceConnectionIsFrozen`, `HostIsConnectedToASwitch`; each guard and the
frozen state failed them once when reversed or removed **[verified]**. The seed has two core switches as a stack and two
or three access switches per site (25 connections), every host on an access switch; the scanner closet's acc-ham-1 hangs
on a single uplink to core-ham-1, so "core-ham-1 fails" cuts off wms-ham-01 and the Warehouse's scanner gateway.

**D-41 A wireless network is an SSID that drops its clients into a segment and reaches like a client network** (owner,
2026-12-13, ADR-006 E-32, P-12, step 3: "Yes, add wireless like your proposal").
* **A wireless network** has its SSID (unique ignoring case while it is active, `WirelessNetwork.SsidTaken`), a purpose,
  its security, the segment its clients drop into (an active one, `WirelessNetwork.SegmentRetired`), a trust level, the
  sites it is broadcast at and its controller: a wireless controller (a network device of the new kind
  `WirelessController`; its kind is not checked, Tarol-Language 4) or a cloud vendor. An enterprise SSID (WPA3/WPA2
  with 802.1X) names the identity provider its clients sign in through (D-29,
  `WirelessNetwork.EnterpriseNeedsIdentityProvider`). A retired one is history and frozen. No access points, no RF planning.
* **Paths and reachability as a client network's** (D-26): it may reach the segments and systems it names; the required
  openings (D-28) start at its segment's ranges (`Wi-Fi <SSID>`, reason `wireless: <SSID>`), and an opening into its own
  segment needs no firewall.
* **The Wireless list** answers "what can the guest Wi-Fi reach?" (May reach, Systems, Highest need reached, Very high),
  "which SSIDs use a shared password?" (the Sign-in column and filter: identity provider, shared password, open; the model's
  tab "WPA2 shared password") and "which wireless networks reach very-high protection needs?" (the Highest need filter):
  columns, never findings (D-22).
* **The network view** draws each active SSID as a box in its segment, with an arrow to what it may reach.
* "What loses connectivity if a device fails" (D-40) now counts only the devices that reached a firewall or core switch
  before the failure: a device connected to nothing is not lost through another one.
* **Its owner is a team** (D-43): the Wireless list has the owner team column and facet, and a team's page and the Teams
  list count its SSIDs.
Tests: `CorporateSsidSignsInThroughAnIdentityProvider`, `GuestSsidIsUniqueUntilRetired`, `SsidDropsIntoAnActiveSegment`;
each guard, the frozen state and the release failed them once when reversed or removed **[verified]**. The seed has the
controller wlc-fra-1 (on both Frankfurt cores), the segments Corporate WLAN, Guest WLAN and IoT WLAN, and the SSIDs Corp
(WPA3-Enterprise through Entra ID, every site, reaches CRM, ERP, Warehouse and Reporting), Guest (open with a captive
portal, a cloud controller, reaches nothing inside) and IoT (WPA2-Personal, the Hamburg scanners, reaches the Warehouse).

**D-42 Teams and people are their own items; a team names its members** (owner, 2026-12-13, ADR-006 P-4: "teams, with people
as members"; P-1, P-2: owners and operations first). The questions: "who owns this?", "whom do I call?", "what is mine?".
* **A team** has a name (unique until it is disbanded), a description, how to reach it (a shared mailbox, a chat channel, a
  phone number), how it is on call (a note in words, and the address of the rota where one is kept), and its members.
  Disbanded, it is history and frozen; it is disbanded once it owns no system that isn't retired (`Team.OwnsSystems`,
  asking the Systems list, D-58; what else it owns is not asked: one question per command).
* **A person is an item of their own, not a record in the team** (as a link is, D-1): one person is in several teams (Anna
  Berg in Platform and Security), and a person's page lists their teams (`related Teams by members`); a list of records
  would be the team row's JSON only, without a filter or a reverse question. A person has a name, a mail address, a phone
  number and, optionally, the account they sign in with: an identity provider (D-29) and a login name there. By that account
  or their mail the catalogue will know who is signed in (My landscape, E-10). Left, they are frozen; the teams keep them
  until their members are set again (the lists show active members only).
* **Personal data:** a person's mail and phone are work contact data the catalogue exists to show; they are not marked
  `pii` (which would seal them per subject and keep them out of the lists and the contact cards). Deleting a person who has
  left is not possible yet: the model's `retention` counts from the last event in any state, so it would delete active people
  too (upstream Tarol-Language 22); people who have left stay, frozen.
Tests: `TeamFormedWithMembers`, `TeamNameIsUniqueUntilDisbanded`, `TeamKeptWhileItOwnsSystems`, `PersonWhoLeftIsFrozen`;
the guard, both frozen states and the name's release failed them once when reversed or removed **[verified]**. The seed has
six teams (Platform, Network, Payments, CRM, Data & Analytics, Security) with fourteen people, two to three each; four sign
in at AD corp or Entra ID.

**D-43 Every owned item names its owner team, not an owner's name as text** (same decision). Systems, hosts, accounts,
certificates, vendors, sites, segments, client networks, network devices, HA groups, patch windows, identity providers and
compliance regimes had `owner: Owner?` (free text); each has `team: Team?` now, set where the text was set (the creating and
changing commands, `ChangeSystemOwner` for a system), its list has the team's name as a copied column and a filter, and a
team's page lists everything it owns (eleven `related` lists, one per kind; the app's Teams list counts them).
* **Stored events:** every event that carried `owner` is one version up with `upcast from n { team <- null }`: a text owner
  reads as no team; a name can't become a reference. The text is not kept: the seed's owners all mapped to teams
  (Platform Team, IT Operations, the Database Team, Workplace IT, Logistics IT and the People Team to Platform; the Network
  Team to Network; E-Commerce and Finance IT to Payments; Sales IT to CRM; the BI Team to Data & Analytics; IT and
  Information Security and the data protection officer to Security), and a second owner field beside the team would leave
  two answers to "who owns it?".
* **A cost of the language:** an event upcasts from its previous version only. Account, ClientNetwork and the system's
  Planned were at version 2 already; their version 1 upcasters (D-33, D-34) are gone, so a stored version 1 of those events
  no longer reads [verified: the generated `*V1ToV2` classes are removed]. The catalogue's store is in memory and the seed
  writes the current versions, so nothing breaks here; a persistent store would. Upstream suggestion Tarol-Language 14.
* **In the app:** every list that had an owner shows the owner team (linked to its page) and has an "Owner team" facet
  with "(no team)"; Accounts gained the column and the facet. The Teams list (members, mail, chat, phone, on call, and per
  kind the items in use it owns) and the People list (teams, mail, phone, where they sign in) are in a menu group "Teams".
Tests: `ItemsNameTheirOwnerTeam` (a system's owner, a host's team) and `EventJsonTests` for a stored owner text (account,
client network, a system planned with an environment); the model test failed once when `ChangeSystemOwner` dropped the team
**[verified]**.

**D-47 Typed links on systems and components; notes pinned to any item** (owner, 2026-12-13, ADR-006 E-3 and E-5).
* **Typed links.** A system's documentation links and now a component's carry what they lead to (`LinkTarget`):
  runbook, monitoring dashboard, logs, ticket queue, repository, documentation, other. `LinkSystemDocumentation` and the new
  `LinkComponentDocumentation` ("Add link") take it; an address is there once per item (`DocumentationLinkExists`). They show
  as buttons at the top of a system's page and beside a component's (the runbook first, opened in a new tab), and per
  affected system on the impact page (D-46). The Systems (version 7) and Components (version 9) lists carry them.
  The record's member is `target`, not `kind`: an event's field sets the state field of the same name, and a component has
  a `kind`. **Migration:** the documentation event gained a required field. Every store is in memory (the test site reseeds
  on each deploy), so its stored shape was reset in `tarol.lock.json` as D-8's was, not versioned: an upcast can't name an
  enum member (upstream Tarol-Language 8). The seed's links say their kind; one without says documentation.
* **Notes.** A note (`Note`) is pinned to any item by the item's id (`about`), with its text, author (the caller) and time
  (now): `PinNote`, `ChangeNote` (the one who changes it becomes its author), `UnpinNote`; an unpinned note is frozen. The
  app shows an item's pinned notes, the newest first, beside its generated page and on a system's page, with "Pin note" and
  "Unpin" for editors; a list whose rows have notes gets a last column "Note" (a pin, the text in the CSV); on the map a
  component with a note carries a pin and a system's container says "📌 note". Notes don't check that the item exists: the
  id may name any aggregate (no reference type covers "any").
Tests: `ComponentHasTypedLinks` (model), `NoteTests` (C#: a model test can't give a `Guid`, upstream Tarol-Language 21),
`notes.test.ts`, `e2e/links-notes.spec.ts`; the address guard, the frozen note, the unpinned filter and the links' order
each failed once when reversed **[verified]**. The seed has links on four systems and two components and three notes.

**D-48 Backups, the DR site and redundancy, set against the recovery objectives** (owner, 2026-12-13, ADR-006 §2.6 E-26,
"the rest of continuity"; P-11).
* **A backup** (`Backup`) backs up a system or one of its components, exactly one (`BackupOfNothing`), and is kept at a site
  (D-24) or by a vendor (D-17, a cloud backup service), at least one (`BackupNowhere`): what it holds, how often it is taken
  (continuous, every 15 min, hourly, every 4 h, daily, weekly, monthly), how many days it is kept, and the day a restore from
  it was last tested (`RecordRestoreTest`). Active → Retired (frozen). The Backups page (Operations) lists them.
* **A system's DR site and redundancy**: the site it fails over to, how that site stands by (hot, warm, cold) and how the
  system is redundant (active/active, active/passive, none), set together by `SetSystemContinuity`; the site must exist, that
  it is open isn't checked (an optional reference's state can't be read, upstream Tarol-Language 1). Systems list version 12 (after main's dates, subsystems and reviews).
* **The gaps are columns** (`ui/src/lib/continuity.ts`; never findings, D-22):
  * "Last restore test": a backup's, and per system the oldest of its and its components' backups, marked when older than
    12 months or never recorded;
  * "RPO stricter than backups": a backup taken less often than the RPO of what it backs up allows; a component's RPO is
    the one it inherits (D-30), so a share mounted by a 15-minute system needs backups every 15 minutes;
  * "No DR site for RTO under 4 h": an RTO of 15 min or 1 h and no DR site;
  * the DR site with its standby, and the redundancy, as columns and filters on Systems; a system's page lists its DR site,
    redundancy and backups.
* `Weekly` is a member of two enums now (`WindowFrequency`, `BackupFrequency`): the patch window's guards name
  `WindowFrequency.Weekly`.
Tests: `BackupBacksUpOneThingSomewhere`, `BackupRestoreIsTested`, `SystemHasADrSite`; `continuity.test.ts`;
`e2e/backups.spec.ts`. The "one of them" and "somewhere" guards, the frozen backup, the frequency comparison, the inherited
RPO, the DR rule and the 12 months each failed them once when reversed **[verified]**. The seed adds Offenbach DC, the DR
site of the Webshop (warm, active/active), the ERP (cold) and the Integration Platform (warm), and six backups with gaps: the
CRM's database is never restore-tested and backed up daily for the Webshop's 15 min, the ERP database's last restore test is
from August 2025, and the CRM (RTO 1 h) has no DR site.

**D-49 How a system is operated: monitoring, logging, alerts, support hours and who patches what** (owner, 2026-12-13,
ADR-006 §2.6 E-27, "operations"; P-11).
* **Fields on the system, set together** by `SetSystemOperations` (event `OperationsSet`): the monitoring tool (a name such
  as Grafana) and a link to its dashboard, whether the logs are collected centrally and whether they reach the SIEM (yes, no
  or not recorded), the team alerts go to, the support hours (24/7, extended, business hours) and the teams that patch the
  operating system, the middleware and the application. Every field is optional: empty is "not recorded", which a column
  shows apart from "no". Fields on the system, not on components: the owner asked for "systems or components", and one
  answer per system is what an on-call person needs first; a component that differs is left open.
* **Teams are teams** (D-42): alerts and patching name a team, shown with its contact card. That the teams exist isn't
  checked: a command reads one aggregate of a type (upstream Tarol-Language 4), and these are four.
* **The gaps are columns** (`ui/src/lib/operations.ts`; never findings, D-22): "Live, not monitored" (a live system with no
  monitoring tool) and "RTO under 4 h, business-hours support" (an RTO of 15 min or 1 h, supported only in business hours).
  Systems list version 13 has the columns Monitoring (the tool, linked), Central logging, SIEM, Alerts to, Support hours and
  Patched by,
  with filters for both gaps, SIEM, support hours and the alert team; a system's page has an Operations section.
Tests: `SystemHasOperations` (model), `operations.test.ts`, `e2e/operations.spec.ts`; the model test, both gap rules and the
e2e check each failed once when changed **[verified]**. The seed records operations for six systems with gaps: the CRM (RTO
1 h) has no monitoring and business-hours support only, Reporting no central logging, and the test, development and HR
systems record nothing.

**D-44 An owner team shows its contact card wherever it appears** (owner, 2026-12-13, ADR-006 E-2: "Whom do I call?" is
never a search). No model change: the card reads the Teams and People lists the snapshot already has.
* **Where:** every list cell of an owner team (the owner column of every list with an owner, D-43), the generated detail
  pages and their related lists (ScreenApp's `values` and `cells` for `team`), a system's page, the map's selected box, and
  the "What goes down" page (each system with its owner team: whom to tell before a patch window) and "What is affected?"
  (D-46: each affected system's owner team).
* **What:** the team's name, linked to its page, and a button "How to reach <team>" that opens the card: on call (the note
  and a link to the rota), the team's mail (a `mailto:` link), chat and phone (a `tel:` link), and the active members with
  their mail and phone, each linked to the person's page.
* **How:** a native `popover` (Escape and a click outside close it, it sits above the table's overflow), placed below its
  button when it opens; tarol-design has no popover (Tarol-Svelte suggestion 34).
Tests: `teams.test.ts` (the card's members: active only, sorted, with their contact), `cards.spec.ts` (a list cell, a
system's page, a generated detail page, the map, "What goes down", "What is affected?") and an axe check of an open card; the card's
member rule, the list cell and the detail field each failed their test once when removed **[verified]**.
**D-62 A device is its own item: a hybrid of component and host, a single device or a group** (owner, 2026-12-13, ADR-006
E-33, P-13: "I actually like devices. They are a hybrid of components and hosts. We are in prototyping, so breaking changes
are fine"). The questions: "What can reach the OT segment?", "Which device groups run firmware past end of support?", "What
stops if the SCADA server fails?", "Which printers are on floor 2 in Munich?".
* **Neither a host with a component on it nor a component kind.** A PLC is the machine and the thing that talks at once:
  modelled as a host plus a component, every PLC would be entered twice and kept in step; as a component kind, it would have
  no site, segment or patch window of its own and would have to belong to one system. So `Device` is an aggregate with what
  a host has (site, segment, patch window, an operating system as firmware) and what a component has (interfaces, links:
  D-63, a system it belongs to, a vendor). The aggregate's name `Device`; the network devices (D-38) keep theirs.
* **One item, one device or a group.** `quantity` is 1 for a single device and more for a group of identical ones: "Temperature
  loggers, hall 3", 120. OT and IoT devices are counted in groups, printers listed one by one (the owner's words in the
  discussion); a few special OT devices are single items, which the quantity allows. The kind decides the **area** (a
  derived column: PLC, HMI, sensor or logger, drive and camera are OT; badge reader and IoT device are IoT; printer is
  printers; other is other), and the area is the Devices screen's tabs (OT, Printers, IoT). Whether a kind is entered as a
  group or one by one is the area's default, not a field: a setting per kind can't be said (upstream suggestion Tarol-Language 20: a context setting takes a
  scalar only, and a form's default can't depend on another input), so the generated form asks the quantity every time.
  Cameras are OT (the seed's quality inspection on line 3) and badge readers IoT (the seed's IoT segment); the owner's list
  named both among OT devices, so the mapping is a choice to confirm.
* **Fields.** Name (unique, case ignored, released when decommissioned, D-13), kind (fixed: another kind is another device),
  vendor (D-17, the maker), model, firmware as a framework and major (D-4; a version without the framework is refused,
  `Device.FirmwareVersionWithoutFirmware`), quantity, owner team (D-43), description; placed by commands of their own, as a
  host's: the system it belongs to (not a retired one, `Device.SystemRetired`), the site (open, `Device.SiteClosed`) with its
  floor or room, the segment (active, `Device.SegmentRetired`) and the patch window (active, `Device.WindowRetired`). Two
  commands each (assign and clear), for D-23's reason. A device is decommissioned once it offers no active interface
  (`Device.InterfacesOffered`, asked in the Interfaces list, D-58); its links stay until removed (no fan-out, D-55).
* **Not refused, one question per command (D-58):** closing a site, retiring a segment or a patch window, or retiring a
  system still asks only the hosts or components; a device there is not counted. Clearing a device's place keeps its floor
  or room: `location <- null` on an optional value generates code that doesn't compile (upstream suggestion Tarol-Language
  17); a new place replaces it.
* **Not yet:** the wireless network a device uses (the SSIDs of E-32 are not on main yet).
Tests: `DeviceNameIsUniqueUntilDecommissioned`, `DeviceFirmwareVersionNeedsFirmware`, `DeviceGroupIsCounted`, `DeviceIsPlaced`,
`DeviceNotInARetiredSystem`, `DeviceOffersInterfaces`; the unique name, the site, the interfaces' guard failed them once when
removed or reversed **[verified]**. The seed: an OT area in the Hamburg hall (the system "Production line 3 (SCADA)" with a
SCADA server on `scada-ham-01`, PLCs ×6, HMIs ×4, temperature loggers ×120 on Messwerk LX 1, out of support since 2024,
cameras ×12, all in the restricted segment "HAM OT line 3"), six printers on floors in Munich and Hamburg behind the print
server of the system "Printing", and badge readers ×30 on the untrusted segment "MUC IoT", calling the access control of
"Building access"; two new teams, Production IT and Facilities.

**D-63 A link starts or ends at a component or a device; so does an interface's holder** (same decision; "links can start or end
at a device: that is the breaking part"). The language has no reference to one of several aggregates, and a key or a unique
name can't hold an optional, so neither "two optional ends" nor "a common endpoint" can be said as such. What the model says:
* **The end's id and its typed reference.** A link's `source` and `target` are the ends' ids (`Guid`), and
  `sourceComponent?`/`sourceDevice?`, `targetComponent?`/`targetDevice?` name them (exactly one of each pair). An
  interface has `offeredBy` (the id) and `component?`/`device?`. The key (`source, interface, kind`, D-1) and the unique name
  (`offeredBy, name`, D-18) use the id; the lists filter, copy names and relate by the typed references (`related Links by
  sourceDevice` on a device's page).
* **The id is derived, never typed in.** The model can't turn a reference into its id, so three rules are hand-written
  (`model/ends.tarol`, `net/Landscape/Landscape.Ends.cs`): `componentEnd`, `deviceEnd` and `endOf(component?, device?)`.
  AddLink, ChangeLink and RemoveLink take the typed source (`sourceComponent` or `sourceDevice`) and find the link by
  `endOf(…)`; AddInterface takes a component and AddDeviceInterface a device (`POST /api/device-interfaces`), each emitting
  its id. So a client can't make the id and the reference disagree. One source, not both and not none
  (`Link.OneSource`); not the source's own interface (`Link.SelfLink`, comparing the ids).
* **Why not the alternatives.** A common endpoint aggregate would make every component and device two items (the double
  bookkeeping D-62 avoids). A record end (`{ component?, device? }`) passes `tarol check` as a key but not the build: a derived
  id takes Guid, string, number and date parts only, and a record column has no filter or copy. Two link aggregates would
  double every list and question. The gap is upstream suggestion Tarol-Language 16 (a reference to one of several
  aggregates, `source: Component | Device`), which would remove the ids and the rules.
* **Stored events (breaking):** `Link.Started`, `Link.LinkAdded` and `Interface.InterfaceAdded` are version 2. A stored
  version 1 keeps the ids (the same JSON under the same name, or `rename component to offeredBy`), but its typed ends read as
  none: an upcast copies no field (upstream suggestion Tarol-Language 17). The store is in memory and the seed runs on every
  start, so nothing stored is lost here; with a durable store this would need a hand-written upcaster. Links list version 5,
  Interfaces list version 3. Since the key's parts keep their values, a component's link keeps its id.
* **The app** keys interfaces by `offeredBy`, so every walk over interfaces and links takes a device's in its stride (D-64).
Tests: `LinksStartOrEndAtADevice`, `LinkHasOneSource`, `DeviceOffersInterfaces` (a name once per device), the old link tests
(their source is now `sourceComponent`), and `EventJsonTests` for the stored version 1 of the three events; the one-source
guard failed `LinkHasOneSource` once when removed **[verified]**. On the seed, 12 of the 46 links start or end at a device
**[verified in the running host]**.

**D-45 My landscape is the start page; the signed-in person is found by their login, mail or name** (owner, 2026-12-13,
ADR-006 E-10, P-1, P-2). No model change.
* **Who is signed in:** the host says it (`GET /api/me`). Tarol-Net's `/me` gives the subject `sub` only, no name or mail
  (upstream Tarol-Net 13); the app reads both should they arrive. The app finds the first active person whose login at their identity provider (D-42) is the subject, else whose
  mail is the subject or the signed-in mail, else whose name is the subject or the signed-in name, case ignored
  (`me.ts`, `personFor`). The development sign-in's subject is `dev` (`Catalogue:Dev:User`), which matches nobody in the
  seed: the page says so and asks whose landscape to show; setting `Catalogue:Dev:User` (or the Staging test user) to a
  person's login, e.g. `anna.berg@example.com` or `CORP\aberg`, makes it theirs. A colleague's landscape is `#/me/<person>`.
* **What it shows:** the person's active teams, each with its contact card (D-44); everything those teams own that is in
  use, grouped by kind, each linked to its page; "Due for me", the Due inbox's lines (D-51) of
  those teams (`dueFor`) that come due in the next 90 days, what has passed included, each linked to where to act, with a
  link to the whole inbox; and the
  recent changes others made to those items, newest first: the audit history of the items, without the signed-in subject's
  own changes. The host audits the owned aggregates and the teams and people now, not only the first seven (`Program.cs`).
* **The start page:** ScreenApp's `home` is `/me`; the menu has "My landscape" above the landscape map.
Tests: `me.test.ts` (the matching order, nobody for `dev`, the landscape: active teams, items in use, each once) and
`me.spec.ts` (the start page, choosing a person, teams with their cards, the owned items and their links, "Due for me", the
changes by others), an axe check; the matching by login, the "in use" rule and the "Due for me" section each failed their
test once when removed **[verified]**.

**D-66 A subsystem is its own aggregate** (owner, 2026-12-13, ADR-006 E-34, P-14: "subsystems that lay a system out into
sub-parts … a bit like a bounded context, basically a layer down"; the name: "ok, we go with Subsystem"). A subsystem is a
bounded part of a system: the ERP's Finance, Logistics and HR. It has a name (unique in its system, case ignored, given up when
retired: `unique (system, name) … released in Retired`, as a component's, D-13), an owner team and a description, and it stays in
its system (no command changes `system`). Its own aggregate, not a field or a record list on the system: components and,
later, devices refer to it by id (a list column, a filter, a rollup); it has its own owner, history and lifecycle; and no rule
has to hold for a system and its subsystems in one commit (the same reasons as D-1). Its lifecycle is the one of segments and
sites, Active → Retired (frozen), not the system's four steps: a subsystem is a cut through a system, and the system's
lifecycle says when the whole goes live or away. `AddSubsystem` refuses a retired system (`Subsystem.SystemRetired`, D-12's
rule) and `RetireSubsystem` refuses while an active component belongs to it (`Subsystem.ComponentsInSubsystem`, counted in
the Components list, version 9, like D-21). The Systems list (version 8) counts a system's active subsystems; a system's page
lists them (`related Subsystems by system`). A team owns it (D-43), as it owns systems; a subsystem without one is the
system team's.

**D-67 A component belongs to at most one subsystem of its system; one in none is the system's core** (decided here; the
parent session recommended a required subsystem with a default "(core)" created for every system). `Component.subsystem` is
optional. A component without one is part of its system's core, which the app shows as the group "(core)": a system's page
groups every component under its subsystem or "(core)", the lists show "(core)" and filter by it, so the app has one shape
for every system. Why not a required subsystem with a stored "(core)":
* **The default can't be created with the system.** A command creates one aggregate, so `PlanSystem` can't start a "(core)"
  subsystem in its commit. A reaction to `SoftwareSystem.Planned` could, but runs after the commit through an outbox worker
  the host doesn't have: a component added right after planning the system would find no subsystem, and the seed (which runs
  before the host's workers start) would have to drive the outbox itself. Every split system would also get an empty
  "(core)" or need a rule to suppress it.
* **A stored core repeats the system.** Its team, description and lifecycle would be the system's own: two places for one
  fact, and a picker full of rows named "(core)".
* **The core is real in split systems too.** The ERP's database serves Finance, Logistics and HR alike; it belongs to the ERP,
  not to one of them. With an optional subsystem it stays in the core without an invented part.
No subsystem may be named "(core)": `SubsystemName` doesn't start with "(" (`SubsystemNameTests`; the model's tests can't name
a validation failure, upstream Tarol-Language 6). If the framework later starts a child aggregate with its parent, a required
subsystem can be revisited; nothing stored needs to change for that (an upcast of `SubsystemAssigned` would name the core).

**D-68 A component is placed in a subsystem of its own system; moving to another system lands it in that system's core**
(ADR-006 E-34). `AssignComponentSubsystem` reads the subsystem and refuses one of another system
(`Component.SubsystemOfOtherSystem`) or a retired one (`Component.SubsystemNotActive`); the same subsystem again is recorded
again (as a host's, D-23). `ClearComponentSubsystem` returns it to the core. `MoveComponent` (to another system, D-12) also
clears the subsystem in the same commit (`SubsystemAssigned` with none, only when it had one): a subsystem stays in its system,
so the component arrives in the target's core and is placed there with `AssignComponentSubsystem`. One command that moves and
places at once would need an optional subsystem input whose system it checks, which a guard can't read (upstream
Tarol-Language 1). No stored event changed shape: `component.subsystem_assigned` and the subsystem's events are new.
A subsystem has no protection needs, recovery objectives or data of its own: the app shows the strictest of its active
components (computed where shown, as D-11), and the system's needs still flow down to its components as before.
Tests: `SubsystemNameIsUniqueInItsSystem`, `RetiredSystemGetsNoSubsystem`, `ComponentIsPlacedInASubsystem`,
`ComponentReturnsToTheCore`, `SubsystemOfAnotherSystemIsRefused`, `RetiredSubsystemGetsNoComponent`,
`MovedComponentLeavesItsSubsystem`, `ActiveComponentKeepsSubsystem`, `RetiredSubsystemIsFrozen`; each guard and the move's
clearing failed them once when reversed, and `SubsystemNameTests` failed once without the pattern **[verified]**. The seed
splits the ERP (Finance, Logistics, HR; its database in the core), the Webshop (Catalogue, Checkout, Accounts; its database in
the core), the CRM (Sales, Service; its database in the core) and the Integration Platform (Broker, Adapters); the other
systems are all core. Four components were added so that every part has one: `erp-stock`, `erp-payroll`, `shop-accounts` and
`crm-service-desk`.
In the app (step 2): a system's page groups its components by subsystem, each group headed with its team, its number of
active components and its strictest C/I/A, the core last as "(core)"; a system without subsystems has one group, its core,
so every system's page has the same shape. A retired subsystem shows there only while a component still names it. The
Subsystems page lists each subsystem with its system, team, active components and the rollup of its active components: the
strictest C/I/A (their effective needs, D-11), RTO and RPO (D-30) and every data category they hold (D-35). Components has
a Subsystem column and both Components and Links a Subsystem facet whose values name the system, "ERP / Finance" and
"ERP / (core)" (a subsystem's name alone repeats across systems); a link is in a subsystem when either end is. "What is
affected?" (D-46) and "What goes down" (D-32) name the subsystems hit, "ERP / Finance, HR, (core)": those whose components
go down or are cut off, or need what does; a system that isn't split is named alone. A component is placed with a picker
that names each active subsystem with its system. A team's page and the Teams list count its subsystems (D-43).
Tests: `subsystems.test.ts` (the rollup, the grouping, the parts hit, the facets; each failed once with the strictest
objective, the core's order or its condition reversed) and `subsystems.spec.ts` on the seeded host **[verified]**.

**D-69 On the map a split system holds its subsystems as boxes, each collapsing on its own** (ADR-006 E-34). A system with
a subsystem draws a dashed box per subsystem and one for its core, "(core)", each with its components inside (ELK lays them
out as containers in the system's container); a system that isn't split draws its components as before, since a box
"(core)" that is the whole system would add nothing. A subsystem or the core is selected like a system: "Collapse the
subsystem" turns it into one box with its count ("Finance +3"), its arrows merged to the box and the links inside it no
longer drawn; a link between two parts of one system is drawn between their boxes. Collapsing the system wins over its
subsystems. Isolating a subsystem starts from its components. An empty subsystem, or one isolation doesn't reach, is not
drawn. The selection names it "ERP / Finance" and opens the subsystem's page (the system's for the core).
Tests: `landscape-graph.test.ts` (the groups, the merged arrows, isolation, the nested layout; the collapse's merging and the
isolation from a subsystem each failed once when removed) and the map test of `subsystems.spec.ts` **[verified]**.

Devices (D-62) join subsystems the same way (D-68, step 4): a device names at most one subsystem, `AssignDeviceSubsystem` and
`ClearDeviceSubsystem` as a component's. A device in a system takes a subsystem of that system (`Device.SubsystemOfOtherSystem`)
and an active one (`Device.SubsystemNotActive`); a device in no system joins the subsystem's system in the same commit (a
device's system is optional, D-62). `AssignDeviceSystem` to another system and `ClearDeviceSystem` clear its subsystem. The
Devices list (version 2) has the subsystem and its name, a subsystem's page lists its devices. `RetireSubsystem` asks the
Components list only (one question per command, D-58), so a subsystem with active devices but no active components can be
retired; its devices keep naming it, as a component keeps a decommissioned host. Tests: `DeviceIsPlacedInASubsystemOfItsSystem`,
`DeviceJoinsTheSubsystemsSystem`, `DeviceLeavesItsSubsystemWithItsSystem`, `RetiredSubsystemGetsNoDevice`; each failed once
with its rule reversed **[verified]**. The seed splits Production line 3 (SCADA) into Control (scada-server, the PLCs and
HMIs) and Monitoring (the temperature loggers and cameras).

**D-54 Planned dates: a system's go-live, sunset and retirement, a component's and a host's decommission** (owner,
2026-12-13: "implement your recommendations", ADR-006 E-7, P-5: "a roadmap first, no what-if plans yet"). The questions:
"what changes this quarter?", "what is late?".
* **On the items, not a plan.** A system has `goLiveOn`, `sunsetOn` and `retireOn` (`PlanSystemDates`, all three together,
  each may be empty); a component and a host have `decommissionOn` (`PlanComponentDecommission`, `PlanHostDecommission`).
  What-if plans (E-6) are not built: the owner chose a roadmap first.
* **In lifecycle order.** Where two are given, go-live ≤ sunset ≤ retirement (`SoftwareSystem.DatesOutOfOrder`, at the
  later field). A date already passed is accepted: it is a plan that slipped, and the roadmap says so. A retired system and
  a decommissioned host are frozen (their errors); a decommissioned component too.
* **The roadmap is computed, never reported** (D-22). The Roadmap page (`roadmap.ts`, `RoadmapTimeline.svelte`) lists every
  dated change: the planned dates above, the end of support of the framework and OS majors in use (an active component, or
  an active host running the OS; D-4, D-23), and the contract ends of active vendors. A row is *planned*, *done* (the step
  was taken) or *overdue* (its day passed without the step; a major still in use after its end of support; a contract of an
  active vendor past its end). Filters: change, status, owner team (D-43: the systems' and, for a host or a vendor, its own), environment
  (D-34), the highest protection need of the systems it concerns, system, quarter; CSV, saved views, "Show on map". Above the
  list, a timeline of the same rows: "Earlier", the current quarter and the seven after it, "Later". tarol-components has no
  timeline (upstream Tarol-Svelte 35), so it is the catalogue's own drawing, domain UI as the map (ADR-005 O-7).
* Lists: Systems version 9 (the five dates, after the team's 7 and the subsystems' 8), Components version 10 (after the
  subsystem's 9) and Hosts version 7 (the decommission date, after the team's 5 and the switch's 6).
Tests: `PlannedDatesFollowTheLifecycle`, `DecommissionDatesArePlanned`; `roadmap.test.ts` (status, quarters, majors in use,
contracts); `e2e/roadmap.spec.ts`; each failed once when its rule was reversed or removed **[verified]**. The seed: CRM and
CRM Test plan their sunset (2027-09-01) and retirement (2028-03-31), Reporting Dev its retirement, the Document Archive its
retirement on 2026-11-30, still in sunset (overdue); `archive-web`, `crm-web`, `crm-api`, `arch-fra1-01` and `win-fra1-01`
have decommission dates.

**D-55 A lifecycle step records its day, and the page offers what usually follows** (owner, same decision; ADR-006 E-8).
* `PutSystemLive` asks for `wentLiveOn`, `StartRetiringSystem` for `startedOn`: the day it happened, today or before, never
  ahead (`SoftwareSystem.DateInFuture`). The events carry it (`WentLive` and `RetirementStarted` version 2, `liveSince`,
  `sunsetSince`; a step stored before is upcast with no day). RetireSystem asks for none: it happens when the person retires
  it. The inputs are named by what they say ("Went live on", "Started on"): a form labels an input by its name.
* A system's page shows its planned and actual dates and, as a note, the step that usually follows (`lifecycle.ts`): plan a
  go-live date; put live (its go-live date passed); start the sunset (its sunset date passed); plan a retirement date (in
  sunset without one); retire (its retirement date passed), with the button that opens that form. In sunset it names the
  systems that still depend on it ("1 system still depends on it: ERP."). Shown from the state, not only right after the step:
  `ScreenActions` gives no word after a change (upstream Tarol-Svelte 36). Not a finding: a suggestion where the system
  stands (D-22).
Tests: `LifecycleStepsRecordTheirDay`; the order and day guards and the dependants each failed once **[verified]**; the
lifecycle rule in `roadmap.test.ts`; the page in `e2e/roadmap.spec.ts`. The seeder takes each system's `live-since` and
`sunset-since` from the file.

**D-56 A review campaign is its own item; it puts its systems under review and ends the reviews it leaves open** (owner,
2026-12-13: "implement your recommendations", ADR-006 E-11, P-6: "per system first"). Security asks owners to confirm their
systems by a date ("Yearly review 2027: all live production systems", due 31 March).
* **Name (unique), owner team (D-43), due day, scope, systems, started day.** The scope is what the person chose: an
  environment (D-34) and an owner team, each optional; the app turns it into the live systems it picks (`ScopeSystems`, "7
  live systems: …"), and the campaign keeps that list. A system that goes live later joins the next campaign. A campaign
  needs at least one system (`ReviewCampaign.NoSystems`). Open → Closed, frozen there (`CampaignClosed`).
* **The first reactions of the catalogue.** Starting a campaign puts each of its systems under review
  (`PutSystemUnderReview`, `reactsTo ReviewCampaign.Started for each s in event.systems`); closing it marks those still
  waiting "not reviewed" (`LapseSystemReview`, on `Closed`, which carries the list). Both are internal: no HTTP entry, run by
  the outbox worker shortly after the commit (`WithReactions(GeneratedReactions.Set)`, `AddReactionWorker()` in the host,
  Tarol.Sagas; the in-memory store keeps the outbox like the events). A redelivered start doesn't reopen an answered review
  (a skip when the system is already in that campaign), and a close lapses only its own campaign's reviews. The seeder runs
  the first reaction itself before the worker starts and records the file's answers; the worker's replay then skips.
* The Reviews list (version 1) counts the systems waiting, confirmed and handed back per campaign (rollups over three flags of
  the Systems list: a rollup's condition can't read an optional enum).

**D-57 A system's review: "Still right", a fix in place, or "Not mine"; reclassifying during it needs a reason** (same
decision).
* While a system waits (`underReview`), its page says so ("Waiting for review in Yearly review 2027, due 2027-03-31") with
  "Still right" and "Not mine". **Still right** (`ConfirmSystemReview`) records the reviewer (`currentUser`) and the day
  (`lastReviewedOn`); **not mine** (`DeclineSystemReview`) records who and why, which hands it back. A **fix in place** is
  any of the system's own changes, made on its page before confirming; they are in its history.
* **Reclassifying during a review needs a reason**: `ClassifySystem` takes an optional `reason` (`Classified` version 2,
  `classificationReason`), required while the system waits (`SoftwareSystem.ReasonRequired`). Outside a review it may be given.
* **Review interval by protection need** (computed where shown, `reviews.ts`): every 12 months, every 6 where a need is very
  high. The next review is due that long after the last confirmation, or now when it was never confirmed. The Review due
  list (Planning group) shows every system with its interval, last review, next due day (overdue and never confirmed
  marked, never a finding, D-22), campaign and answer, with filters and CSV.
* **A campaign's page** (`CampaignDetail.svelte`, `#/reviews/<id>`): the progress per owner team (waiting, still right, not
  mine, not reviewed; *late* when a team still waits after the due day), the checklist with each answer, and **what changed
  during the review**: the history of its systems from its start day (Tarol.Audit's `from`). Reference values in that
  history are shown as ids (upstream Tarol-Svelte 37).
* Systems list version 10 (team, subsystems, dates, review); a campaign is audited (`Add<ReviewCampaign>()`).
Tests: `CampaignHasSystemsAndClosesForGood`, `ReviewIsConfirmedOnce`, `NotMineHandsItBack`,
`ReclassifyingDuringAReviewNeedsAReason`, `ClosingACampaignLapsesItsWaitingReviews`; each guard and skip failed once when
reversed or removed **[verified]**; the reactions ran in the running host (start: 2 systems waiting; confirm one, close:
the other "not reviewed") **[verified]**; `reviews.test.ts`; `e2e/reviews.spec.ts` (a campaign started from the form and
closed, a fix with its reason and a confirmation). The seed: "Yearly review 2027" by Security over the live production
systems; Webshop and ERP confirmed, HR "not mine", the rest waiting.

**D-70 A spreadsheet is imported one kind at a time, matched by name, previewed before anything is written** (owner,
2026-12-13, ADR-006 E-17, P-7: "spreadsheet import early"). `#/import`, in the Landscape group. The owner chooses what the
file holds (people, teams, systems, components or hosts, in the order they name each other: a team its people, a system its
team, a component its system and host), gives a CSV file or pastes one, and maps its columns; the app guesses each field's
column from the headers (the field, its English or German label from the model, or a usual alias: `Anwendung`, `Owner`,
`C`/`I`/`A`, `Hostname`), and a choice is changed by hand. The German labels are written out in `plan.ts` (`germanFields`,
`germanChoices`) rather than read from the generated German messages, which share a module with the English texts the
main chunk loads (it would carry the whole German table, about 50 kB); `plan.test.ts` checks them against the model.
That once took the main chunk to 503 kB with CI green, since Vite only warns at 500 kB: the build now fails when any chunk
passes 500 kB (`budget()` in `vite.config.ts`), which it did once on that commit **[verified]**.
* **CSV as exported:** the separator is the one of `,`, `;` and tab that the header line uses most (a German Excel writes
  `;`); quoted fields may hold the separator, doubled quotes and line breaks; a byte order mark, CRLF and blank lines are
  read (`import/csv.ts`).
* **Matching:** a line is the item in use of the same name, case ignored (a component: its system and name; a retired name
  is free again, D-13), else a new one. An item in use only: a disbanded team, a person who left, a retired system or a
  decommissioned host is no one to name. A `name` that differs only in case is not a rename.
* **An empty cell keeps what is there.** A file that has no description for an item leaves its description alone; it does
  not clear it. Clearing a field is done on the item's page.
* **A choice** reads its member's name, its English or German label, any case and spacing (`Very high`, `sehr hoch`,
  `VeryHigh`), or an alias (`prod`, `1`…`3` for protection needs). **An item named** is found by its name; a team's
  members are names in one cell, separated by `;`, `,` or a line break.
* **The preview** is a list over the lines (the framework's ListScreen: search, a status filter, sort, CSV): the line
  number, the status (new, changed, unchanged, error) as a badge, the item, and for a changed item each field that changes
  (old → new), for a line in error what is wrong. Above it the counts ("2 new, 1 changed, 1 unchanged, 1 with errors").
  Nothing is written by the preview; applying it is D-71. The lists carry no descriptions, so the page reads the details
  of the matched items whose line gives one and compares it (until read, it counts as a change from "?").
Tests: `csv.test.ts` (separators, quotes, line breaks, BOM, padding), `plan.test.ts` (the mapping by header, the choices,
matching, the changes, the errors, duplicates, members, components by system), `e2e/import.spec.ts` (a German export:
mapping, the counts, a changed field, an error; a column unmapped plans again; the status filter) and an axe check; the
duplicate rule and the required-for-new rule each failed their tests once when removed **[verified]**.

**D-71 Applying an import runs the model's commands line by line, as the person; the first refusal stops it** (decided
here; the parent session's brief asked for "one draft, reviewable like any edit"). The catalogue has no drafts: every change
is a command with its actor and time (ADR-005), and a draft that holds staged events for review would be a framework feature
(Tarol-Net 12, below). So the preview is the review (D-70), and applying it is the person's own edits:
* **Who and where:** an editor (the role the forms need); a viewer sees the preview and is told so. "Apply n lines" runs the
  new and changed lines in the order of the file; unchanged lines and lines in error are left out.
* **What a line becomes:** a new line the kind's creating command (`AddPerson`, `FormTeam`, `PlanSystem`, `AddComponent`
  and `AssignComponentHost` when it names a host, `RegisterHost`); a changed line only the commands of the fields that
  change (`ChangeSystemOwner`, `ClassifySystem`, `ChangeSystemEnvironment`, `DescribeSystem`, `ChangeComponentKind`,
  `DescribeComponent`, `AssignComponentHost`, `ChangeTeam`, `SetTeamMembers`). The commands that set several fields at
  once (`ChangePerson`, `ChangeTeam`, `ChangeHost`) take what the line doesn't give from the item's details, read just
  before, so an import never clears what the file doesn't name (an empty cell keeps, D-70). `ClassifySystem` gets the
  reason "Imported from <file>", which a system under review requires (D-57).
* **An item changed since the preview is not overwritten** (the parent session's addition, 2026-12-13). The preview keeps,
  for each changing field of a matched line, the value it showed. Before a changed line runs, its item's details are read
  and compared; a field that no longer holds that value makes the line "Changed since the preview: <fields>", sends
  nothing for it and stops the run like a refusal. The landscape is read again, and the values the details gave take the
  place of the lists' for that item, because the lists may not hold the other change yet: a view read carries no
  `Tarol-Position` a list read could wait for (upstream Tarol-Net 14). The preview then shows the change from what is
  there now, and the file can be applied again. New lines are not checked this way: a name taken in between is refused by
  the backend (unique names), except a person's, whose name is not unique.
* **Each change is in the item's history** with the person who applied it; nothing marks it as imported beyond that reason.
* **The first refusal stops the run.** That line shows the backend's message and the request's reference; the lines after
  it show "Not applied"; the lines before it stay applied (no rollback across aggregates). The file can be applied again
  once fixed: the lines done match by name and read as unchanged, so only the rest is run. The app reads the landscape again
  after every change it commits (`App.svelte`), so the preview follows during the run.
Tests: `apply.test.ts` (what a new and a changed line send, what is left out, the stop at a refusal, a host changed with its
details, a component placed on its host, a team's members only when changed, the descriptions read), `e2e/import.spec.ts`
(an editor applies two lines, they read "Applied" and then "Unchanged", the People list shows the change; a viewer can't
apply); the stop, the details carried over and the count of lines to apply each failed a test once when broken
**[verified]**; the stale check: `apply.test.ts` (as shown: applied; changed in between: not sent, the run stops),
`plan.test.ts` (what the preview showed, the details' values over the list's), `e2e/import.spec.ts` (Paul Richter's phone
changed through the API while the preview is open: "Changed since the preview: Phone", the preview then from the new
number); it failed the unit and the browser test once when switched off **[verified]**. Creating a host, a system and a
component on the new host in the running app, and a changed host keeping
its operating system and owner team, were checked by hand **[verified]**.

**D-73 Excel workbooks (.xlsx) are read without a library** (the parent session's brief: "add XLSX only if you can do it
without a heavy dependency; measure it"). Measured on 2026-12-13, each bundled and minified (esbuild 0.24, browser, ESM):

| Reader | Minified | gzip | Notes |
|---|---|---|---|
| SheetJS `xlsx` 0.18.5 (npm) | 338 kB | 113 kB | the npm release is outdated: known advisories (prototype pollution, ReDoS), the fixed versions are published off npm only |
| `read-excel-file` 5 | 40 kB | 10.5 kB | reads values and dates; a dependency to keep up to date |
| own `import/xlsx.ts` | 3.1 kB | 1.5 kB | the browser's `DecompressionStream('deflate-raw')` inflates the zip's parts; the XML is scanned for its elements |

So the catalogue reads .xlsx itself: the zip's central directory, the workbook's sheets and their files
(`workbook.xml` and its relationships), the shared strings and each sheet's cells (shared and inline strings, numbers as
written, booleans as TRUE/FALSE, a formula's last value). A sheet is a table as a CSV's: its first row with a value is the
header, the rows below are the lines with **Excel's own row numbers** (an empty row skipped, so "line 4" is row 4 in
Excel). A workbook with several sheets takes the first with lines below its header, and the page offers the others.
Not read: dates and number formats (the import's fields are texts and choices; a date stays Excel's serial number),
merged cells, the old binary `.xls` (refused with "save it as .xlsx or CSV first"), and zip64 files (over 4 GB). The page
tells a zip from a CSV by its first bytes (`PK`), not by the file name. The module is in the import page's chunk, not the
main one.
Tests: `xlsx.test.ts` against workbooks written by LibreOffice (shared strings) and openpyxl (inline strings, two sheets,
an empty row, a line break, a boolean, a number) in `import/fixtures/`; `e2e/import.spec.ts` (an openpyxl workbook: the
hosts sheet taken, Excel's row numbers, a boolean refused as a kind, the other sheet chosen; an `.xls` refused); the shared
strings and the row numbers each failed a test once when broken **[verified]**.

**D-72 What is wrong with a line is a column of the preview, not a finding** (D-22). Each cell is checked with the rules
the backend declares for the command's field (`rules` from the OpenAPI document, `check` from tarol-svelte), so a cell
the backend would refuse reads the same code: `Length`, `Pattern`, `Email`. The import's own codes: `Required` (a field
that names the item, or a field a new item needs: a system's protection needs and environment, a component's and a host's
kind), `choice` (not one of the choices), `reference` (no such item in use) and `duplicate` (an earlier line of the file
names the same item). A line with any of them is "Error" and will not be applied; the other lines still will.

**D-58 Activity: the landscape-wide feed from the audit history, every aggregate audited** (ADR-006 E-14, theme 3 step 3).
* **Every aggregate is audited** (`Program.cs`, `AddAudit`): My landscape (D-45) brought most of them; interfaces, sign-ins,
  site and device connections, wireless networks and retention rules were still missing, so their changes were nowhere;
  devices and notes, which came later, are audited too. A note is named by its item and its first words.
  People are audited too; the history needs `viewer` or `editor`, who see the people list anyway.
* **The Activity page** (`#/activity`, Compliance group; `ActivityPage.svelte`, `ActivityFeed.svelte`, `activity.ts`): the
  changes newest first, one per event with its fields before → after, as on a system's page. Filters: **person** (the
  people with a login, then other actors seen, such as the seed), **team** (its members' logins), **kind** (stream type),
  **system** (the system and its components) and **period** (from, to; whole days, UTC). **Download CSV** exports the
  changes shown (when, who, kind, object, what happened, the fields with names and labels instead of ids and codes).
* **Tarol.Audit already answers a landscape-wide query** (`/api/history` without `target`, with `actor`, `streamType`,
  `from`, `to`), so no Tarol-Net change is needed for it. Two gaps, worked around correctly: `changeHistory` reads nothing
  for no targets (one placeholder target the read leaves out; upstream Tarol-Svelte 38), and `actor` is one id (a team is
  one request per member, merged newest first by `changeHistory`; upstream Tarol-Net 11).
* Objects without a name are named by what they join (a link "archive-web → archive-share", a sign-in "system → provider").
Tests: `activity.test.ts` (query, targets, team logins, person menu, CSV, names); `e2e/activity.spec.ts` (kind, system,
person and team filters; CSV); the team filter failed once when it ignored "on behalf of", the system filter when it read
every object, the CSV's enum labels before they were looked up **[verified]**. The team filter against the running host
signed in as a Security member: their "Still right" shows under Security, not under Platform **[verified]**.

**D-64 A device takes part in everything that travels along links, and is placed like a host** (same decision: "everything
that works for components works for devices, adapted where it makes sense"). Computed in the browser over the snapshot,
like D-11 and D-30, with a device as an end of its own (`activeEnds`, `nodes` in `ui/src/lib/landscape.ts`):
* **Inherited along the links:** protection needs (D-11), recovery objectives (D-30) and data categories (D-35) reach a
  device as they reach a component; a device has its system's, if it belongs to one, and no own assessment. The PLCs of
  line 3 are very highly available because the SCADA server that polls them is.
* **Where it is:** a device stands in for a host. Its site and segment place it for site connections (what a line carries),
  segments (their devices, "Temperature loggers, hall 3 ×120"; links from lower trust), remote access and wireless reach,
  required openings (D-28: a device is an endpoint of its own, in its own segment), exposure (D-27) and the firewalls'
  cuts on the impact page.
* **Going down:** a device goes down with its site, segment, system or patch window (its firmware is updated there), or as a
  start of its own ("What is affected?", D-46, `device`); what needs it along the links needs what goes down. The patch
  windows' "What goes down" lists a system down through its devices (Printing on Tuesday night, through its printers).
* **Drawn:** on the network view a device is a box in its segment, a group one box with its count (`×120`), its links arrows
  like a host's; on the map a system's devices are boxes in its container (in their subsystem's box when it is split, D-68,
  else its core), coloured as devices when coloured by kind.
* **The Devices list** (Operations): kind, quantity (`×120` or 1), site, floor or room, segment and trust, firmware and its
  end of support, system and subsystem (D-68; a facet "System / Subsystem"), owner team, interfaces, what reaches it (and from which segment), what it needs, inherited needs
  and objectives, patch window, vendor, model; filters for all of them and "Single or group"; the model's tabs OT,
  Printers, IoT. The four questions: "Which printers are on floor 2 in Munich?" (Printers, Site, Floor or room), "Which
  device groups run firmware past end of support?" (Firmware support: Ended, Group), "What can reach the OT segment?"
  (Segments: reached from HAM Warehouse LAN, into higher trust; the devices' "Reached by"; the openings into it), "What
  stops if the SCADA server fails?" (its "What is affected?": line 3 down, the Warehouse needing it).
* Shown, never reported (D-22): out-of-support firmware is a column and a filter.
Tests: `device-items.test.ts` (the rows, inheritance, data, openings, impact, patch windows, network view, map, segments;
breaking the device ends, the device endpoint, the device windows, the network view's devices or a segment taking its
devices down failed it once each) and `e2e/ot-devices.spec.ts` (the four questions and the network view; the floor filter
failed it once when broken) **[verified]**. The seed: the warehouse's scanner gateway reads the SCADA server (finished
pallets), so the OT segment is reached from the warehouse LAN.
**D-74 Reports: clean pages to print or attach, built from what the landscape records** (ADR-006 E-13, theme 3). A report
is facts at the top and tables of text (`reports.ts`), shown by one page (`ReportView.svelte`): the screen, the print and the
CSV per table show the same. Counted and shown, never rated (D-22). `#/reports` (Plan and review group) lists them:
* **Protection need and compliance** (`#/reports/protection`): the live systems' highest need per owner team, how many are
  classified and under a regime; each active regime with its live systems; every live system strictest first with C, I, A,
  environment, classification, special categories and regimes.
* **Continuity** (`#/reports/continuity`): the live systems by RTO tier (D-30), and each with its availability, RTO, RPO,
  the hosts and sites its active components run on, and "one site" as a column. Backups, a DR site and redundancy are not
  modelled yet; the report says so rather than guessing.
* **Review result** per campaign (`#/reports/review/<id>`, E-11): the campaign's facts and counts, progress per team, every
  system's answer with who confirmed and when, and why one was handed back. Who handed it back is on the system's page, not
  in the Systems list, so the report leaves it out.
* **Loading**: the reports and their functions load in a chunk of their own (`ReportPage.svelte`, `ReportsIndex.svelte`),
  so they cost the first load nothing under the 500 kB budget: the main chunk is 485 kB with them **[verified, build]**.
* **Printing**: the app's header, menu and the buttons are hidden by the report's own print styles (the shell has none,
  upstream Tarol-Svelte 40); table headers repeat on every page and rows don't break.
* **Next** (D-75, D-76): the roadmap outlook, the open questions per team and the system sheet. The inventory as a file is
  the Systems list's CSV already; "as of a date" needs E-9's history (ADR-006 P-19).
Tests: `reports.test.ts` (the three reports and CSV; counting a decommissioned component's host failed once);
`e2e/reports.spec.ts` (each report, print emulation, CSV; the print check failed once without the menu's print rule)
**[verified]**; the reports in the axe audit; screenshots `report-protection.png`, `report-review-print.png`.

**D-75 Reports: the roadmap outlook and the open questions per team** (ADR-006 E-13, the second set; same page as D-74).
* **Roadmap outlook** (`#/reports/roadmap`): what is overdue on the roadmap (D-54), and what is planned for this quarter and
  the three after it, with the counts of go-lives, retirements and ends of support among them.
* **Open questions per team** (`#/reports/questions`): per owner team, as to-dos (D-50), never as findings: what comes due
  within 90 days (the Due inbox, D-51), systems never reviewed or past their review interval (D-57), live systems without a
  data classification or without RTO and RPO, and lifecycle dates that passed (go-live, sunset, retirement, decommission;
  ends of support and contracts are already what comes due, so they are not counted twice). A table of counts per team
  and every question with its team, what to do, the item and its date.
Tests: `reports.test.ts` (the outlook's four quarters, overdue, the questions and their counts; the quarters failed once
with a wrong quarter notation, which the first draft had **[verified]**); `e2e/reports.spec.ts` (at most four quarters,
the overdue retirement, a question per kind); screenshot `report-questions.png`.

**D-76 A system sheet: one system on one page** (ADR-006 E-13, "one click per item: a system sheet"). `#/reports/system/<id>`,
opened by "System sheet" next to "What is affected?" on a system's page, on the same report page as D-74: its owner team,
environment, lifecycle, C, I, A, classification, regimes, RTO and RPO, last confirmation and planned dates; then its
active components with subsystem, host, site and frameworks; its active links both ways ("Uses", "Used by") with kind,
authentication and purpose; how users sign in; its active accounts; its retention rules. Printed, it is the page to attach
to a review or an audit.
Tests: `reports.test.ts` (facts and components; a decommissioned component counted failed once **[verified]**);
`e2e/reports.spec.ts` (from the Webshop's page to its sheet: owner, a component's site, a link); screenshot
`report-system-sheet-print.png`.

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
| Tarol-Net N-8 (planned there) | fan-out: a decommissioned component removes its links | possible since 0.1.0-preview.21 (D-55, over a list's rows); not used: a decommissioned component's links stay (reported as `link-of-decommissioned` until D-22), the owner's decision |
| [Tarol-Net 04](upstream/tarol-net-04-history.md) | the change log shows memberless events (lifecycle steps), is in the OpenAPI document, takes several targets | **done** in Tarol-Net 0.1.0-preview.13: lifecycle steps in the history, rows typed by the generated `AuditRow`, one request for up to 100 targets (written by hand: Tarol-Svelte 03, Tarol-Net 05) |
| [Tarol-Svelte 03](upstream/tarol-svelte-03-array-query.md) | an array query value sent as repeated keys | **done** in Tarol-Svelte 0.1.0-preview.14: the lists filter vendors by role, systems by supporting vendor, certificates by component on the server (`?roles=Support&roles=Hosting` **[verified]**); the history sends its targets as the generated array since Tarol-Net 0.1.0-preview.15 (`changeHistory`) |
| [Tarol-Net 05](upstream/tarol-net-05-openapi-details.md) | the history's `target` as an array, a copied column required in the row schema, items of a list of ids | item 3 (list-of-ids items) **done** in Tarol-Net 0.1.0-preview.14; item 1 (history `target` as an array) merged in CLorat/Tarol-Net#161, in the next preview; item 2 open |
| [Tarol-Net 06](upstream/tarol-net-06-read-optional.md) (N-21) | `[Read]` on an optional reference | **done** in Tarol-Net 0.1.0-preview.14 (CLorat/Tarol-Net#160, published) and Tarol-Language (`reads` at an optional input); the catalogue reads its optional references |
| Tarol-Language D-36 | `emits E from input`: an event takes the same-name inputs, written mappings win | **done**, on Tarol-Language main (CLorat/Tarol-Language#7): 38 `emits` use it, 102 `f <- input.f` lines gone; the generated code is byte-identical **[verified]** |
| Tarol-Language D-37 | `@clorat/tarol` on GitHub Packages: the CLI and the skill, in lockstep with Tarol-Net; `generate` writes the skill to `.claude/skills` | **done** in Tarol-Language (PR open), unreleased: the catalogue installs it from `package.json`; generated with a local pack, net/ and ui/ unchanged byte for byte, the skill written **[verified]**. After the first release: `npm install` to commit `package-lock.json`, and `npm ci && npm run model:verify` in CI |
| [Tarol-Language 06](upstream/tarol-language-06-findings.md) | findings declared in the model (`finding code severity about X when …`), evaluated by the server, typed in OpenAPI | **not used since D-22** (history below). **done** in Tarol-Language 0.1.0-preview.15 (D-39), but only 8 of the 23 catalogue findings can be written and built: see 08 |
| [Tarol-Language 08](upstream/tarol-language-08-findings-gaps.md) | what the catalogue's findings need from `finding`: a generator bug (a reference through a list item builds no C#), codes with keywords, `names` through a checked optional reference, durations from fields, months, generated rollups | **not used since D-22** (history below). **done** in Tarol-Language 0.1.0-preview.16 (Tarol-Language#15): 10 findings are in the model; 13 stay in the UI, each for a reason in the table above. findings.ts and parties.ts lose 87 lines of rules and gain 58 of mapping, the loader and its type 14 (−15 net), the bundle gains 0.9 kB raw (0.06 kB gzip: the typed findings route) |
| [Tarol-Language 09](upstream/tarol-language-09-related-by-two-columns.md) | two related lists of one list on a view (a component's needs and needed-by): one message id for both | **done** in 0.1.0-preview.20 (D-49, with Tarol-Svelte 15): a component's needed-by and a vendor's supported systems on their pages |
| [Tarol-Language 10](upstream/tarol-language-10-rollups.md) | rollup columns in lists and reverse questions in findings, generating Tarol-Net's `[Count]`/`[Collect]` (N-23): every column `lists.ts` computes from referring rows, the 6 findings that wait for it | **done** in 0.1.0-preview.20 (D-50): the Systems, Certificates and Vendors lists have their rollups; what is left (conditions over copies, collects of records, the six findings) in the request's status **[verified]**; still refused in 0.1.0-preview.21 **[verified]** |
| [Tarol-Svelte 05](upstream/tarol-svelte-05-change-history.md) | a `ChangeHistory` component and loader over Tarol.Audit: many targets, paging, grouping into events, labels from messages | **done** in Tarol-Svelte 0.1.0-preview.15; the system page uses `changeHistory` and `ChangeHistory` (`history.ts` and its test deleted, −217 lines; main chunk +2.9 kB gzip) |
| [Tarol-Language 07](upstream/tarol-language-07-field-labels.md) | texts for a field of an enum or reference type (`confidentiality`, `system`, `source`) | open; meanwhile 34 `field.*` texts in `ui/src/lib/messages.ts`, English only |
| [Tarol-Svelte 06](upstream/tarol-svelte-06-history-numbers.md) | the history groups a port's digits ("5,432") | open; shown as it is meanwhile |
| [Tarol-Svelte 04](upstream/tarol-svelte-04-generated-screens.md) | generated screens, navigation and command forms from the model's screens and the OpenAPI document, with overrides | open: prompt written for a separate session |
| [Tarol-Net 07](upstream/tarol-net-07-rollup-columns.md) | list columns computed from the rows that reference a row (count, collect): a system's active components, a component's needs and needed-by, a major's users | **done** in Tarol-Net 0.1.0-preview.16 (`[Count]`, `[Collect]`), written by the language since 0.1.0-preview.20; used in step 4k |
| Tarol-Language D-35 | frozen states: one `frozen in S raises E` per aggregate instead of a state guard per command, `unfreezes` on the commands that may run there | **done**, on Tarol-Language main (CLorat/Tarol-Language#7): SoftwareSystem, Component, Certificate and Link are frozen; 17 guards gone; 38 model tests, three fail without the system's frozen line **[verified]** |
| [Tarol-Svelte 02](upstream/tarol-svelte-02-graph.md) | a graph component: layered layout, boxes as links, arrows as a list | **done**: `Graph` and `graphLayout` in Tarol-Svelte 0.1.0-preview.13; `graph.ts` keeps only what an arrow stands for, the layout is gone. A box's border no longer shows its worst finding (the findings count is coloured instead) |
