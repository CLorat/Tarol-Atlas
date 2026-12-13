# ADR-007: An organisation-driven landscape: processes, assets and their owners

* Status: **proposed** (2026-12-13). A thinking phase like ADR-006: what people should be able to do and see, and the
  model that carries it. Nothing is built until the owner answers Q-1 … Q-14 (§8).
* Asked by the owner (2026-12-13): "I want to rethink what systems is and how to incorporate process and make this tool not
  only IT driven but organisation driven. Say we have businesses like Transport and Warehousing as core. Those have
  processes, and those processes have asset needs: a person/role is an asset, an application is an asset, a trailer is an
  asset. And everything gets an owner. Then we have supporting processes like Training owned by HR, and those trainings
  are linked to roles. A trailer is an asset of the fleet garage and has a telematics box, which would then be in the system
  landscape. So a system can have an IT relation or not. The site has facilities, and those have requirements. Do
  regulations like ISO 27001 then apply, for example, to the server rooms on the site?" And: "I think the box in the trailer
  is an IT asset like devices, so IT is owner again, but the overall trailer is the garage's."
* Builds on: ADR-006 (landscape work; this ADR reopens its E-30 and the last sentence of E-34), catalogue D-22 (no
  findings), D-36 (compliance regimes), D-42 … D-45 (teams, owners, contact cards, My landscape), D-46 (impact page),
  D-50 … D-53 (Due inbox, open questions), D-56/D-57 (reviews), D-62 … D-64 (devices), D-66 … D-69 (subsystems), D-70 …
  D-73 (import).
* Numbering: experiences are **O-1 …** (ADR-006 uses E-), questions **Q-1 …**. ADR-005's questions are also called O-1 …;
  outside this file, write "ADR-007 O-n".

## 0. In one paragraph

Today Atlas starts from IT: systems, their components, hosts, network and devices, each with an owner team
**[verified by reading `catalogue/model/*.tarol`]**. The proposal puts **the business process** at the centre. Business
areas (core: Transport, Warehousing; supporting: HR, Fleet garage, Facility, IT, Purchasing) have processes. A process
**needs assets**: roles (drivers, forklift operators), systems, physical assets (trailers, forklifts), devices (telematics
boxes, scanners), facilities (a cold store, a server room) and information. Supporting processes **provide or look after**
those assets for others. Every asset has **exactly one owner team**. **Containment** ("fitted in") links assets but never
moves ownership: the telematics box is IT's, the trailer is the garage's, and the link between them is what tells each
owner what the other's change means. **Regulations** become requirements with a scope ("ISO 27001 physical entry → rooms
with purpose server room at sites in the ISMS scope"), shown as coverage lists and due dates, never as findings.

## 1. Who uses it, and what for

ADR-006 §1's people (operator, system owner, architect, security, manager) stay. New ones arrive, most of them not from IT:

| Person | Comes to the tool when… | Leaves happy when… |
|---|---|---|
| **Business area head** (Transport, Warehousing) | a budget round, an incident that stopped trucks, an audit question | they see their processes, what each needs and from whom, and what is at risk, in plain words |
| **Process owner** ("Line haul", "Inbound goods HAM") | a process is slow or stops, a new site opens, a customer asks for proof | they see what the process needs (people, vehicles, systems, rooms), who provides each piece, and what is short or due |
| **HR / training** | trainings expire, a new role is created, an auditor asks "are your drivers qualified?" | they see which roles need which training, how many holders per site, and what expires in the next 90 days |
| **Fleet garage** | a trailer goes to the workshop or is retired, an inspection is due, a box is offline | they see their fleets, inspections due, which IT devices sit in which vehicles, and whom to tell |
| **Facility management** | a room is rebuilt, a site opens, an audit of the server room | they see sites, buildings and rooms with their purpose, what is in each room and which requirements apply |
| **Compliance / ISMS** | a certification audit, a new regulation, a management review | they see each regulation's requirements, where they apply, the status per asset and what is due, as a report |
| **IT** (today's users) | as in ADR-006 | as in ADR-006, and they now see which business processes their systems and devices serve |

Today none of the new people find their work in the app: there is no process, no role, no vehicle and no room
**[verified by reading]**. Devices (D-62) and sites (D-24) are the only items a non-IT person would recognise.

## 2. The experience, by job

### 2.1 Business area heads and process owners: what the business needs

**O-1 Business areas and their processes.** A page per business area: core or supporting, its head (a team, optionally a
named accountable person), its processes and sub-processes as a tree ("Transport → Line haul → Trailer dispatch"), each
with its owner team. A landscape page shows all areas side by side, core on top, supporting below, with arrows "provides
to" (HR → Transport: qualified drivers).

**O-2 A process page: what it needs and who provides it.** One page per process:
* its needs, grouped by kind: roles ("Driver, 85 at HAM"), physical assets ("Reefer trailers HAM, 140"), systems
  ("Telematics platform", "TMS / Dispatch"), devices ("Hand scanners, inbound, 40"), facilities ("Cold store HAM-2") and
  information ("Delivery addresses");
* per need: the owner team of the asset (contact card, D-44), whether the process stops without it (**needed**) or only
  slows (**helpful**), and how many it needs where that matters;
* a sentence on top: "Line haul needs 4 kinds of asset from 4 teams: HR, Fleet garage, IT, Facility."

**O-3 Short of what it needs.** Where a need names a quantity and the asset knows what is available, the gap is a column,
not a finding (D-22): "Inbound goods HAM needs 12 qualified forklift operators; 10 hold a valid training, 6 expire within 90
days." The same for vehicles ("needs 140 trailers; 132 in service").

**O-4 What stops, from anywhere.** The impact page (E-1, D-46) learns three steps it can't take today: from a system to the
devices that belong to it, from a device to the asset it is fitted in, and from any asset to the processes that need it.
"Telematics platform down: 140 telematics boxes offline → 140 reefer trailers without tracking → Line haul **impaired**,
Customer ETA **stopped**." It also starts from a role ("Forklift operators HAM short"), a physical asset, a room and a
training.

**O-5 Who owns each piece of a process.** A process's needs as a matrix: rows are the needed assets, columns are the owner
teams, so "for Line haul to run, HR, the garage, IT and Facility each own a part" is one look. This is the first answer
an area head asks for, and the one an org chart can't give.

### 2.2 Supporting areas: look after what others need

**O-6 Roles and the trainings that qualify them (HR).** A role (Driver, Forklift operator, Dispatcher, Warehouse lead) has
an owner team, a head count per site and the trainings it requires. A training ("Forklift licence", "Driver CPC periodic
training", "ADR basic course", "Annual safety instruction") has an owner team (HR), a provider (a vendor, D-17), how long
it stays valid, and the roles it qualifies. Per role, training and site: how many hold it, how many expire in the next 90
days, as of which day, **imported from the HR system** (counts, not names; Q-2). Expiring trainings land in the Due inbox
(D-51) for HR: "Forklift licence: 6 at HAM expire by 31 March, renew".

**O-7 Physical assets and fleets (garage).** A physical asset is a vehicle, a trailer, a forklift, a conveyor, a rack: its
kind, maker and model, an owner team, a home site, and a **quantity**: by default a fleet ("Reefer trailers HAM, 140"),
single where it matters ("Crane 1, HAM-2"), like device groups (D-62). A fleet records how many are in service, in the
workshop and set aside, as of a day, imported from fleet management (Q-4). Inspections due (vehicle inspection, safety
check) come from requirements (O-10) and land in the Due inbox.

**O-8 Facilities: site, building, room (Facility).** A site (D-24) gets rooms, each with a building, a floor, a purpose
(server room, network room, cold store, warehouse hall, workshop, office, other) and an owner team (Facility). Hosts,
network devices and devices are placed in a room instead of a free-text location (D-62's `location`). A room's page shows
what is in it, which processes need it and which requirements apply.

**O-9 Fitted in: the link between owners.** A device can be **fitted in** a physical asset or a room: a telematics box in a
trailer, a scanner on a forklift, a PLC in a conveyor, a badge reader in a server-room door. Ownership never moves along
the link (§3.3). What the link does:
* **garage → IT:** a fleet shrinks ("10 trailers retired") or a fleet's count changes → IT's Due inbox: "10 telematics
  boxes in retired trailers: remove or reuse";
* **IT → garage and process:** the telematics platform or a box group is down → the garage sees which fleet is blind, the
  process owner sees the impact (O-4);
* **counts that don't match:** "140 boxes fitted in 142 trailers: 2 trailers without a box" is a column on both
  pages, not a finding;
* **reviews:** each owner confirms their own part (E-11): IT the boxes, the garage the trailers.

### 2.3 Compliance and ISMS: where a rule applies, and whether it is met

**O-10 Requirements with a scope.** A regulation or standard (the compliance regime of D-36, extended) has requirements.
Each requirement says **what kind of asset it applies to and which ones**, by a filter:

| Regime | Requirement | Applies to | Every |
|---|---|---|---|
| ISO/IEC 27001 (ISMS scope: sites HAM, FRA) | A.7.2 physical entry; A.7.5 physical and environmental threats; A.7.11 supporting utilities | rooms with purpose server room or network room, at the regime's sites | 12 months |
| Driver qualification (Directive 2003/59/EC, in Germany BKrFQG) | periodic training, 35 hours | role Driver | 5 years |
| §29 StVZO vehicle inspection | general inspection (HU); safety check (SP) for heavy vehicles | physical assets of kind truck, trailer | 12 / 6 months |
| ADR (dangerous goods) | driver certificate | role Driver, where the process "Dangerous goods transport" needs it | 5 years |
| GDP / HACCP | temperature monitoring and records | rooms with purpose cold store; fleets of kind reefer trailer | 12 months |
| DGUV (forklift) | operator training and yearly instruction | role Forklift operator | 12 months |

The regimes, numbers and intervals above are examples from general knowledge **[unverified]**; the owner's compliance team
enters the real ones. Each asset in scope then has a status (met, partly met, not met, not applicable with a reason, **not
assessed**), the day it was last checked, evidence (a link) and the next due day.

**O-11 Coverage, not findings.** Per regime and requirement: a coverage list of every asset in scope with its status, "not
assessed" included. "ISO 27001 applies at HAM and FRA: 3 server rooms in scope, 1 has no access control recorded" is a
list with a count. Next due days land in the Due inbox of the asset's owner (D-51). Nothing turns red on its own (D-22,
D-50).

**O-12 Does ISO 27001 apply to the server room?** The owner's question, answered by the model: ISO 27001 applies to what
the organisation puts **in its ISMS scope**. If a site is in the scope, the standard's physical controls (Annex A, theme 7)
apply to its rooms that hold information processing, so the server room is in scope and the cold store is not (it falls
under GDP/HACCP instead) **[unverified, general knowledge of ISO/IEC 27001:2022]**. In Atlas: the regime names the sites in
its scope; a requirement with "rooms, purpose server room" then lists exactly those rooms. A badge reader fitted in the
server-room door (O-9) shows as "access control: badge reader recorded".

### 2.4 Everyone

**O-13 My area.** My landscape (D-45) grows to every asset kind: a head sees their area, an owner team sees its roles,
fleets, rooms, systems and devices, with their due items, open questions and reviews.

**O-14 Import from the sources of truth.** HR (roles, head counts, training holders per site), fleet management (fleets
and counts by status) and the ERP or facility system (sites, rooms) are imported by the spreadsheet import (D-70 … D-73),
later by a scheduled pull. Atlas describes, links and checks; it doesn't replace those systems (Q-4).

**O-15 Reports.** A process sheet (like the system sheet, D-76) and a coverage report per regime (like D-74), each clean
to print or attach.

## 3. The model sketch

### 3.1 New items

| Item | What it is | Key fields | Owner |
|---|---|---|---|
| **BusinessArea** | Transport, Warehousing, HR, Fleet garage, Facility, IT, Purchasing | name, kind (core, supporting), description, accountable person (optional) | a team (required) |
| **Process** | "Line haul", "Inbound goods", "Driver training" | name, area, parent process (optional; one level of sub-processes, Q-11), description, operating hours, C/I/A and RTO/RPO as the prototype's `process` (optional) | a team (required) |
| **Need** | "Line haul needs Reefer trailers HAM" | process, the asset (one of the kinds in §3.2), necessity (needed, helpful), quantity (optional), site (optional) | follows the process |
| **Provision** | "Driver training provides qualified Drivers to Transport" | supporting process, asset, receiving area | follows the process |
| **Role** | Driver, Forklift operator, Dispatcher | name, description, head count per site (a list of records) | a team (required) |
| **Training** | "Forklift licence" | name, provider (vendor), valid for (days, Q-13), the roles it qualifies | a team (required; HR) |
| **Qualification** | holders of a training in a role at a site | role, training, site, holders, expiring in 90 days, next expiry, as of | follows the training; imported |
| **PhysicalAsset** | a fleet or a single vehicle, trailer, forklift, conveyor | name, kind, maker, model, quantity, in service / workshop / set aside counts, home site or room | a team (required) |
| **Room** | "HAM-2 server room", "HAM-2 cold store" | site, building, floor, name, purpose | a team (required; Facility) |
| **Requirement** | "ISO 27001 A.7.2 physical entry" | regime, code, title, applies to (asset kind), filter, interval, guidance | a team (required) |
| **Assessment** | the status of one requirement on one asset | requirement, asset, status, reason, checked on, evidence link, next due | the asset's owner |

### 3.2 What counts as an asset

"Asset" is **a word for the kinds a process can need**, not a new aggregate everything inherits from. The kinds are:

| Asset kind | Aggregate | Exists today? |
|---|---|---|
| Role | Role | new |
| System (IT) | SoftwareSystem, optionally narrowed to a Subsystem (ADR-006 P-22 survives here) | yes |
| Physical asset | PhysicalAsset | new |
| Device | Device (D-62) | yes |
| Facility | Site (D-24), Room | site yes, room new |
| Information | for now a data category (D-35) on a need; an information item of its own later | partly |

Why no common `Asset` aggregate: every kind has its own life (a role is staffed, a trailer is inspected, a system goes
live) and its own commands, and the catalogue already has 29 aggregates with events stored **[verified by reading]**. A supertype would rewrite all
of them for little gain. What they share (an owner team, a name, a lifecycle, due items, reviews, notes) is shared today
already through conventions (D-43, D-47, D-51, D-57). The price is that "a process needs one of six kinds" has no type in
the language: a need names its asset as an id beside typed optional references, as a link does for its ends (D-63;
upstream Tarol-Language 16, §6).

### 3.3 The ownership and containment rule

1. **Every asset has exactly one owner team.** New kinds require it. Existing items have `team: Team?` (D-43); making it
   required breaks every create event, and an upcast can't invent a team. So existing items keep it optional, and "no
   owner" is an open question (D-52) until the owner says otherwise (Q-6).
2. **Containment never moves ownership.** "Fitted in" (a device in a physical asset or a room) and "part of" (a room in a
   site, a component in a subsystem, a sub-process in a process) link items; each keeps its own owner. The telematics box
   is a Device owned by IT, fitted in Reefer trailers HAM owned by the garage, belonging to the system Telematics platform
   owned by IT.
3. **The link carries the consequences, not the authority.** A change on one side becomes a due item or an impact line on
   the other side's owner (O-9). Nobody changes the other owner's asset; each confirms their own in reviews.
4. **A need is the process owner's statement**, not the asset owner's commitment. The asset owner sees "needed by" on
   their page (and in the impact page), but doesn't have to approve it. (A service-level agreement between areas is out
   of scope; Q-14.)

### 3.4 "System" stays the IT word

SoftwareSystem → Subsystem → Component stays as built (D-66 … D-69); the code already says *Software*System
**[verified by reading `system.tarol`]**. ADR-006 P-14 and E-34 said "the system is the overarching one, where we also put
processes in"; that moves **up**: processes and business areas are above systems, and a process needs systems (optionally
narrowed to subsystems). An item is in the **IT landscape** if it has an IT relation: it is a system, component, host or
network item, or a device (a device talks over links, D-63). A trailer is not in the IT landscape; it reaches it only
through its box. The map (M5) and the network view stay IT views; the organisation gets its own views (O-1, O-5).

### 3.5 Regulations: requirements with a scope

* `ComplianceRegime` (D-36) gains its **scope sites** (the ISMS scope; empty: everywhere) and has requirements.
* A **requirement's scope** is data: an asset kind and at most one filter from a fixed set (room purpose; physical-asset
  kind; a role; a system's data category or regime as today; a device kind). A free query language is not proposed: a
  fixed set is enough for the examples and can be read by a person.
* Which assets match is **computed in the browser**, like the catalogue's lists and the impact page today (D-46,
  `impact.ts`). An **Assessment** exists only once someone records one; the coverage list joins matching assets with their
  assessments, and a missing one reads "not assessed". So applying a regime creates nothing, and no fan-out over rows is
  needed (the language can't do one by a condition, N-8 in `cannot-say.md`).
* Today a system names its regimes (`regimes: List<ComplianceRegime>`, D-36). That stays: it is a system's own scope
  statement ("this system is under PCI DSS"), and a requirement can filter on it.

### 3.6 How it connects to what exists

| Exists | Changes |
|---|---|
| Team, Person (D-42) | a team names its business area (optional): the org structure. Person stays as today (members, contact) |
| SoftwareSystem, Subsystem, Component | unchanged; "Needed by" (processes) on their pages; ADR-006 E-30's "Processes ask" column (P-21) |
| Device (D-62) | `fittedInAsset: PhysicalAsset?`, `fittedInRoom: Room?` (at most one); `location` text replaced by a room plus a text for where in it (event version up, upcast keeps the text) |
| Host, NetworkDevice | `room: Room?` beside the site |
| Site (D-24) | rooms below it; closing a site with active rooms is refused (as with hosts) |
| ComplianceRegime (D-36) | scope sites, requirements |
| SignIn's user group (D-31: staff, customers, partners) | stays; a staff sign-in may later name roles |
| Impact page (D-46) | new start kinds (role, physical asset, room, training, process) and three steps (system → its devices, device → what it is fitted in, asset → processes that need it), registered like today's (`registerImpactStart`) |
| Due inbox, open questions (D-51, D-52) | new sources: training expiries, inspection and requirement due days, fitted-in consequences; new questions: "no owner", "process without needs", "role without training", "server room with nothing recorded for A.7.2" |
| Reviews (D-56, D-57) | per system today; per asset kind next (Q-10) |
| Import (D-70 … D-73) | new kinds: roles and head counts, qualifications, fleets, rooms |

### 3.7 What breaks

Breaking is fine while prototyping (owner, ADR-006 P-13); every stored event is upcast, never rewritten:
* **ADR-006 E-30 and its P-20 … P-25** (open PR #78) are largely replaced (§7).
* **D-62's free-text location** on a device becomes a room plus a text (event version up).
* **The sentence "processes attach to the system"** (ADR-006 E-34, P-14) is reversed: processes are above systems.
* Nothing else changes shape; new items arrive beside the old ones.

## 4. Migration from today's catalogue

1. **Areas and processes over today's systems.** Create business areas and processes, and record which systems each
   process needs (narrowed to subsystems where it helps). Nothing existing changes; the example landscape gets Transport,
   Warehousing, HR, Fleet garage, Facility and IT.
2. **Teams into areas.** Each team names its area. Items without an owner show as open questions.
3. **Rooms.** Per site, rooms are created from the distinct texts of devices' `location` (a one-off import line per text);
   hosts and network devices are placed by hand or by import.
4. **Roles, trainings, fleets, physical assets** arrive by import (O-14), then needs are recorded by process owners.
5. **Fitted in.** Device groups get their container (telematics boxes → reefer trailers).
6. **Requirements.** Today's regimes get scope sites and their first requirements; assessments start empty ("not
   assessed").

Each step is usable on its own: after step 1 the impact page already says which processes stop.

## 5. What matters most

| Experience | Area head | Process owner | HR | Garage | Facility | Compliance | IT | Size |
|---|---|---|---|---|---|---|---|---|
| O-1 business areas, processes | ●●● | ●● | ● | ● | ● | ● | ● | M |
| O-2 process page, needs | ●●● | ●●● | ● | ● | ● | ● | ●● | M |
| O-3 short of what it needs | ●● | ●●● | ●● | ●● | | | | S (after O-6/O-7) |
| O-4 what stops, from anywhere | ●●● | ●●● | | ● | ● | ● | ●●● | M |
| O-5 who owns each piece | ●●● | ●● | ● | ● | ● | ● | ● | S |
| O-6 roles and trainings | ● | ●● | ●●● | | | ●● | | M |
| O-7 physical assets, fleets | ● | ●● | | ●●● | | ● | | M |
| O-8 rooms | | ● | | | ●●● | ●● | ●● | S–M |
| O-9 fitted in | ● | ●● | | ●●● | ●● | ● | ●●● | M |
| O-10 requirements with a scope | ● | ● | ●● | ●● | ●● | ●●● | ● | L |
| O-11 coverage, due days | ● | ● | ●● | ●● | ●● | ●●● | ● | M |
| O-12 ISO 27001 on rooms | | | | | ●● | ●●● | ●● | S (after O-8, O-10) |
| O-13 my area | ●● | ●● | ●● | ●● | ●● | ● | ●● | S–M |
| O-14 import from sources | ● | ● | ●●● | ●●● | ●● | | ● | M |
| O-15 process sheet, coverage report | ●●● | ●● | | | | ●●● | | S–M |

## 6. What the Tarol language can and can't say for this

Checked against the `tarol-model` skill and its `reference/cannot-say.md` **[verified by reading]**:

| Need | Can it be said? | Do instead | Upstream |
|---|---|---|---|
| a need, an assessment or a "fitted in" pointing at one of several kinds | no union reference | the asset's id (`asset: Guid`) beside typed optional references, derived by hand-written rules, as Link does (D-63) | Tarol-Language 16 (exists; this adds three more users) |
| "processes that need this role" on a role's page | yes, when the need is its own aggregate (a list of Need filtered by the role); not as a list of references on Process (a reverse question by a list, N-23) | Need as its own aggregate, not `Process.roles: List<Role>` | — |
| "trainings for this role" with `Training.qualifies: List<Role>` | no reverse question by a list (N-23) | the role names its trainings (`Role.trainings`), or a small TrainingRole aggregate | — |
| what stops when the telematics platform is down (system → device → asset → process) | no transitive rollup (N-23) | the impact page computes it in the browser, as today | — |
| "140 boxes in 142 trailers" | no `sum` rollup across aggregates (N-23) | computed in the browser | — |
| a coverage list: every asset in scope, assessed or not | no list over pairs that keeps missing rows | computed in the browser from two lists | **Tarol-Language 24** (new) |
| a requirement's scope stored as data | yes as fields; matching assets by it is not a list filter | computed in the browser | part of 24 |
| intervals of 12 months or 5 years | no calendar months (`cannot-say.md`: not filed) | days (`days(365)`, `days(1826)`), next due day shown as a date | **Tarol-Language 25** (new) |
| counts imported from HR and fleet management that nobody edits by hand | no "mastered elsewhere" field | a role `Importer` with its own commands; the UI shows the as-of day | **Tarol-Language 26** (new) |
| a role's head count per site | yes, a record list | — | — |
| closing a site with active hosts **and** active rooms | a guard asks one list (`cannot-say.md`) | one guard plus an open question for the other | Tarol-Language 23 (open in PR #78) |
| the area → process → sub-process tree | the data yes; no tree list in the UI | a hand-written tree | **Tarol-Svelte 44** (new) |
| who owns each piece of a process (assets × owner teams) | no matrix view | a hand-written matrix | **Tarol-Svelte 45** (new) |

No new Tarol-Net request is needed for the first themes. The numbers are the next free ones on `main`; Tarol-Language 23 is
taken by the open PR #78. The requests are written out in `docs/upstream-suggestions.md`.

## 7. Effect on the owner's open questions

**PR #72, P-16 … P-19 (plans and compare): unaffected.** A plan is a list of the app's commands (P-16 recommendation), so
plans cover the new items without extra work, and compare from the audit (P-19) covers every aggregate. They can be
decided independently.

**PR #78, P-20 … P-25 (processes, capabilities, user groups): largely superseded.**

| # | Question in #78 | After ADR-007 |
|---|---|---|
| P-20 | capabilities: flat or two levels | **superseded**: business area → process → sub-process takes the place of the capability map. Capabilities ("what" rather than "how") can come later as a label on processes (Q-12) |
| P-21 | do process needs flow down to systems | **survives**: a process's C/I/A and RTO/RPO shown as "Processes ask" beside a system's own needs; recommendation unchanged (show first, flow later) |
| P-22 | where a process attaches | **survives, generalised**: a process needs assets; for systems, optionally narrowed to subsystems |
| P-23 | when an outage stops a process | **survives**: needed (stops) or helpful (impaired) is a field of every need, not only of systems |
| P-24 | user groups as items | **superseded for staff**: roles replace staff user groups. Customers and partners stay the user group of a sign-in (D-31) |
| P-25 | order of the steps | **superseded** by §9 |

Recommendation: close #78 without merging once this ADR is decided, carrying P-21 … P-23 over as decided here (Q-9), and
keep its Tarol-Language 23.

## 8. Questions for the owner

| # | Question | Options | Recommendation |
|---|---|---|---|
| Q-1 | The umbrella word | **"Asset" for what a process needs, "System" stays IT-only** / "System" as the general word for anything / no umbrella word | **Asset, and System stays IT**: in logistics "system" means software to most people; the code already says SoftwareSystem; and "asset" is the word ISO 27001 and fleet management use. The UI says "Assets" where kinds mix (a process's needs, the Due inbox) and the kind's own name elsewhere |
| Q-2 | People | **roles and head counts only** / named people with qualifications | **roles and counts first**: named staff with qualifications is personal data under GDPR and, in Germany, needs the works council (it can be used to monitor performance); HR's system already holds it. Counts per role, training and site answer every question in §2. Named people stay what they are today: team members and contacts (D-42) |
| Q-3 | Granularity of physical assets | single items / **grouped fleets by default, single where it matters** | **grouped by default**, as device groups (D-62): 140 trailers are one row with counts by status; a crane or a special vehicle is single. Single trailers would make Atlas a fleet register |
| Q-4 | Boundary | **Atlas describes, links and checks; HR, fleet management, ERP and facility systems stay the source of truth, imported** / Atlas becomes the register | **describe, link, check**: Atlas's value is the links between owners, which no single source system has. Imported values show where they came from and as of when |
| Q-5 | Requirements: where to start | **a few standards first (ISO 27001 physical controls, driver qualification, vehicle inspection)** / a general catalogue first | **a few first**, with the general mechanism (§3.5) from the start, so a new standard is data, not code. The three cover a room, a role and a physical asset, so all scope kinds are tried |
| Q-6 | Owner required on existing items | **keep optional, "no owner" an open question** / required, items without one refused on their next change | **open question first**: required would break every create event, and an upcast can't pick a team. New kinds require an owner from day one |
| Q-7 | Business area and team | **business area its own item; a team names its area** / an area is a top-level team (teams in a tree) | **own item**: an area is what the business is organised by and has a head and processes; teams change more often. A team tree can come later if the org chart needs more levels |
| Q-8 | Needs with quantity and site | **optional quantity and site on a need** / no quantity | **optional**: "needs 12 qualified forklift operators at HAM" is what O-3 answers; without it a need is only a line |
| Q-9 | Carry #78's P-21 … P-23 over | **as recommended there (show first; systems narrowed to subsystems; needed/helpful on every need)** / reopen | **carry over** as written in §7 |
| Q-10 | Reviews for the new kinds | **per asset kind, owner confirms their own** / reviews stay per system | **per asset kind**, after the kinds exist: the garage confirms its fleets, Facility its rooms, HR its roles. Same mechanism as D-56/D-57 |
| Q-11 | Depth of processes | **two levels (process → sub-process)** / any depth | **two levels**, as ADR-006 P-20 argued for capabilities: deeper trees are rarely kept up to date |
| Q-12 | Capabilities (#78 P-20) | **later, as a label on processes** / now, as their own items / drop | **later**: area → process answers the questions in §2; a capability map is a planning view that can be added on top |
| Q-13 | Validity and intervals | **days now, months and years once the language has them (Tarol-Language 25)** / hand-written month arithmetic now | **days now**: a 12-month inspection as 365 days is off by a day in a leap year, visible and harmless for a to-do list |
| Q-14 | Agreements between areas | **out of scope: a need is the process owner's statement** / service levels between areas (internal SLAs) | **out of scope for now**; the "provides" link (Provision) makes it possible later |

## 9. Proposed order

Four themes, each usable on its own:

1. **"What the business needs" (areas and processes):** O-1, O-2 (systems and devices as the first asset kinds, since they
   exist), O-4 for systems and devices, O-5, Q-9's "Processes ask". The impact page then names processes, which is the
   quickest answer for area heads and operators alike.
2. **"Who provides it" (supporting areas):** O-6 roles and trainings, O-7 physical assets and fleets, O-8 rooms, O-9 fitted
   in, O-3 short of, O-14 import for the new kinds. The telematics example works end to end after this theme.
3. **"Where rules apply" (compliance):** O-10, O-11, O-12: requirements with a scope, assessments, coverage lists and due
   days; ISO 27001 physical controls, driver qualification and vehicle inspection as the first data.
4. **"Everyone's part" (owners):** O-13 my area, reviews per asset kind (Q-10), O-15 reports.

Each step is built like the features of ADR-006: one or two PRs, model and tests first, merged when green, deployed, with
screenshots.

## 10. Not proposed

* A common `Asset` aggregate that every item inherits from (§3.2).
* Named staff, their trainings and certificates (Q-2).
* Single trailers with their workshop status, maintenance plans or mileage: fleet management does that (Q-3, Q-4).
* A free query language for requirement scopes (§3.5).
* Internal service levels between areas (Q-14).
* Findings of any kind (D-22).
