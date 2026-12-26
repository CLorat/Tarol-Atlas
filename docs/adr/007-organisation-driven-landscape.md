# ADR-007: An organisation-driven landscape: processes, assets and their owners

* Status: **proposed** (2026-12-13). This is the design for the **second product cycle**, built step by step from an empty
  `main`. The owner's answers to Q-1 … Q-25 (§9) are still open; steps that need none were built on its recommendations.
* Built since it was written (see [decisions](../decisions.md)): steps 1 … 5 of §10, ISO/IEC 27001 clauses 4 and 5: the
  skeleton with organisation, sites, teams and people (#84, D-3 … D-5); business areas typed core, supporting or management
  after the DQS whitepaper on process orientation in ISO/IEC 27001:2022, one level of processes, the process landscape and
  issues (#85, D-6, D-9, D-10); interested parties and their requirements (#86, D-11); scopes with their statement (#87,
  D-12); policies, management roles and the Due list (#88, D-13, following Q-21 and Q-23).
* **Taken out by the owner (D-24):** issues (4.1) and people, until the assets are settled. Management roles lead the teams,
  approve the policies and chair the reviews; who holds a role comes later. Where this ADR names a person or an issue, it
  reads as a role or as not yet built.
* **Changed by the owner since (D-14, #89):** scopes are **integrated**, not one per management system, and **standards are
  requirements** (ISO/IEC 27001, ISO 9001, EU GDP recorded like laws, addressed by the management system or not); policies
  and roles name the requirements they answer instead of scopes. O-2 … O-5, O-16 … O-18, §3.1, §3.5, §3.6 and Q-19 were
  reworked to agree with it. The step plan after step 5 is kept in [docs/plan.md](../plan.md), which follows §10's order.
* Asked by the owner (2026-12-13): "I want to rethink what systems is and how to incorporate process and make this tool not
  only IT driven but organisation driven. Say we have businesses like Transport and Warehousing as core. Those have
  processes, and those processes have asset needs: a person/role is an asset, an application is an asset, a trailer is an
  asset. And everything gets an owner. Then we have supporting processes like Training owned by HR, and those trainings
  are linked to roles. A trailer is an asset of the fleet garage and has a telematics box, which would then be in the system
  landscape. So a system can have an IT relation or not. The site has facilities, and those have requirements. Do
  regulations like ISO 27001 then apply, for example, to the server rooms on the site?" And: "I think the box in the trailer
  is an IT asset like devices, so IT is owner again, but the overall trailer is the garage's."
* Added by the owner the same day: the cycle starts **the way an ISMS starts**, with context, scope and policy (ISO/IEC
  27001 clauses 4 and 5). Business areas and sites are the organisation's building blocks; a **scope** is a decision that
  picks from them (§2.0, §3.6).
* The first cycle, an IT landscape catalogue, is frozen on the branch
  [`legacy/v1`](https://github.com/CLorat/Tarol-Atlas-Legacy/tree/main) (see [docs/legacy.md](../legacy.md)). It is a
  **reference to reuse from deliberately**, not a base: §7 says what this cycle takes over and in which step. Decision
  numbers like "D-43" below are `legacy/v1`'s, in its
  [`catalogue/docs/model.md`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/docs/model.md); "ADR-006" is
  its [landscape-work ADR](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/docs/adr/006-landscape-work.md).
* Numbering: experiences are **O-1 …**, questions **Q-1 …**. (`legacy/v1`'s ADR-005 also numbered questions O-1 …; outside
  this file, write "ADR-007 O-n".)

## 0. In one paragraph

The cycle starts where a management system starts: **the organisation and its context** (business areas, sites, internal
and external issues, interested parties and their requirements), then **scopes** chosen from areas and sites, integrated
across the standards (D-14), then **policies and responsible roles**. On that ground it builds the operational picture.
`legacy/v1` started from IT: systems, components, hosts, network, identity and devices, each with an owner team
**[verified by reading its `catalogue/model/*.tarol`]**. This cycle puts **the business process** at the centre. Business
areas (core: Transport, Warehousing; supporting: HR, Fleet garage, Facility, IT, Purchasing) have processes. A process
**needs assets**: roles (drivers, forklift operators), applications, physical assets (trailers, forklifts), devices
(telematics boxes, scanners), facilities (a cold store, a server room) and information. Supporting processes **provide or
look after** those assets for others. Every asset has **exactly one owner team**. **Containment** ("fitted in") links
assets but never moves ownership: the telematics box is IT's, the trailer is the garage's, and the link between them tells
each owner what the other's change means. **Laws and standards** are requirements, and their clauses and controls apply to
assets by a filter ("ISO 27001 physical entry → rooms with purpose server room at sites in scope"), shown as coverage lists and due dates, never as findings.

## 1. Who uses it, and what for

| Person | Comes to the tool when… | Leaves happy when… |
|---|---|---|
| **Business area head** (Transport, Warehousing) | a budget round, an incident that stopped trucks, an audit question | they see their processes, what each needs and from whom, and what is at risk, in plain words |
| **Process owner** ("Line haul", "Inbound goods HAM") | a process is slow or stops, a new site opens, a customer asks for proof | they see what the process needs (people, vehicles, applications, rooms), who provides each piece, and what is short or due |
| **HR / training** | trainings expire, a new role is created, an auditor asks "are your drivers qualified?" | they see which roles need which training, how many hold it per site, and what expires in the next 90 days |
| **Fleet garage** | a trailer goes to the workshop or is retired, an inspection is due, a box is offline | they see their fleets, the inspections due, which IT devices sit in which vehicles, and whom to tell |
| **Facility management** | a room is rebuilt, a site opens, an audit of the server room | they see sites, buildings and rooms with their purpose, what is in each room and which requirements apply |
| **Top management / ISMS or QMS manager** | a certification is planned, a customer asks for a certificate, the yearly management review | they see the organisation's context, what each scope covers and excludes and why, which policies are approved and which are past review, and who is responsible for what |
| **Compliance / ISMS** | a certification audit, a new regulation, a management review | they see each regulation's requirements, where they apply, the status per asset and what is due, as a report |
| **IT** | an application or device changes, something is down | they see which processes their applications and devices serve, and whom a change or an outage touches |
| **Operator / on-call** (any area) | something is down | within a minute they know which processes stop, whom to call and what to do |

## 2. The experience, by job

### 2.0 Context, scope and policy: where it starts (ISO/IEC 27001 clauses 4 and 5)

**O-1 The organisation and its context (4.1).** The organisation's building blocks: its business areas (core, supporting)
and sites. Beside them, **issues**: internal ("Paper-based dispatch at FRA", "IT run by two people") and external ("Customer
X requires ISO 27001 by 2028", "NIS2 applies to us as a transport company", "Driver shortage"). Each issue has a kind
(internal, external), a description, its effect, the business areas it touches and an owner team. The list is the input to
a management review, never a finding.

**O-2 Interested parties and their requirements (4.2).** Customers, regulators, insurers, the works council, staff,
partners, suppliers, owners. Each party has a kind, a name, an owner team (who talks to them), and its **requirements**:
"Customer X: ISO 27001 certificate for the warehouse at HAM" (source: contract), "BAG: driver qualification" (source: law,
BKrFQG), "Insurer: fire protection in the server room" (source: contract), "Works council: no performance monitoring of
staff from telematics" (source: agreement). Each requirement has a source (law or regulation, contract, standard or
guideline, other) with its reference, the business areas and sites it applies to, the team that meets it, and whether the
management system addresses it (D-11). **Standards are requirements too** (D-14): "ISO/IEC 27001" is a requirement with source
standard, asked for by Customer X, applying to HAM and FRA. These are the **seed of the requirements catalogue** (O-16): a
standard's clauses and controls come beneath it (Q-19), so "why do we do this control?" traces back to who asked for it.

**O-3 Scopes (4.3).** A scope is the organisation's decision about what its management system covers, **integrated**
across the standards it follows, not one per standard (D-14); an organisation may still keep several (a group-wide one and
one for a pharma warehouse). It picks from the building blocks: business areas and sites in, later processes (Q-25);
**exclusions with a reason** ("Site FRA office: no information processing beyond office IT, covered by the group");
**interfaces and dependencies** ("Data centre run by vendor Y", "Payroll outsourced to Z", "Line haul partly run by partner
carriers"). An active area or open site it neither covers nor leaves out is *undecided*, a to-do. A scope has an owner team
and, once Q-24 is built, a version, who approved it and when. A **printable scope statement** is one click: the standards it
follows (its standard requirements), what is in, what is out and why, what is undecided, the interfaces, and the
requirements it takes in, by source (D-12, D-14).

**O-4 Policies (5.2).** A policy ("Information security policy", "Quality policy", "Access control policy", "Vehicle use
policy") has an owner team, an approver (a person), a version, the approval day, a review interval, the requirements it
answers (D-14) and a link to the document (the text stays in the document system, Q-23). States: draft, approved, withdrawn. **Past its
review day it is a Due item** for its owner ("Information security policy: review due since 1 March").

**O-5 Roles with responsibilities and authorities (5.3).** A role has responsibilities and authorities as short lines
("approves exceptions to the access policy", "reports ISMS performance to management"). Governance roles (CISO, ISMS
manager, data protection officer, dangerous goods officer, quality manager) name the person who holds them and their
deputy; operational roles (Driver, Forklift operator) carry counts instead (O-12, Q-2). A role names the requirements it answers (D-14).
"Who is responsible for what in the ISMS?" is one page, and a governance role without a holder is an open question.

### 2.1 Business area heads and process owners: what the business needs

**O-6 Business areas and their processes.** A page per business area: core or supporting, its head (a team, optionally a
named accountable person), its processes and sub-processes as a tree ("Transport → Line haul → Trailer dispatch"), each
with its owner team. A landscape page shows all areas side by side, core on top, supporting below, with arrows "provides
to" (HR → Transport: qualified drivers).

**O-7 A process page: what it needs and who provides it.** One page per process:
* its needs, grouped by kind: roles ("Driver, 85 at HAM"), physical assets ("Reefer trailers HAM, 140"), applications
  ("Telematics platform", "TMS / Dispatch"), devices ("Hand scanners, inbound, 40"), facilities ("Cold store HAM-2") and
  information ("Delivery addresses");
* per need: the owner team of the asset with its contact card, whether the process stops without it (**needed**) or only
  slows (**helpful**), and how many it needs where that matters;
* a sentence on top: "Line haul needs 4 kinds of asset from 4 teams: HR, Fleet garage, IT, Facility."

**O-8 Short of what it needs.** Where a need names a quantity and the asset knows what is available, the gap is a column,
not a finding: "Inbound goods HAM needs 12 qualified forklift operators; 10 hold a valid training, 6 expire within 90
days." The same for vehicles ("needs 140 trailers; 132 in service").

**O-9 What stops, from anywhere.** An impact page, started from any asset, walks to the processes that need it:
"Telematics platform down: 140 telematics boxes offline → 140 reefer trailers without tracking → Line haul **impaired**,
Customer ETA **stopped**." It starts from an application, a device, a physical asset, a role ("Forklift operators HAM
short"), a room and a training. `legacy/v1`'s impact page walked IT chains the same way (D-46,
[`impact.ts`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/ui/src/lib/impact.ts)).

**O-10 Who owns each piece of a process.** A process's needs as a matrix: rows are the needed assets, columns the owner
teams, so "for Line haul to run, HR, the garage, IT and Facility each own a part" is one look. This is the first answer an
area head asks for, and the one an org chart can't give.

**O-11 What a process asks of its applications.** A process may record protection needs (C/I/A) and recovery objectives
(RTO, RPO), as the prototype's `process` did. An application then shows "Processes ask: High" beside its own
classification, with a filter for "asks more than recorded" (from the closed PR #78, P-21; Q-10).

### 2.2 Supporting areas: look after what others need

**O-12 Roles and the trainings that qualify them (HR).** A role (Driver, Forklift operator, Dispatcher, Warehouse lead) has
an owner team, a head count per site and the trainings it requires. A training ("Forklift licence", "Driver CPC periodic
training", "ADR basic course", "Annual safety instruction") has an owner team (HR), a provider, how long it stays valid,
and the roles it qualifies. Per role, training and site: how many hold it, how many expire in the next 90 days, as of which
day, **imported from the HR system** (counts, not names; Q-2). Expiring trainings land in HR's Due inbox: "Forklift
licence: 6 at HAM expire by 31 March, renew".

**O-13 Physical assets and fleets (garage).** A physical asset is a vehicle, a trailer, a forklift, a conveyor, a rack: its
kind, maker and model, an owner team, a home site, and a **quantity**: by default a fleet ("Reefer trailers HAM, 140"),
single where it matters ("Crane 1, HAM-2"), like `legacy/v1`'s device groups (D-62). A fleet records how many are in
service, in the workshop and set aside, as of a day, imported from fleet management (Q-3, Q-4). Inspections due come from
requirements (O-16) and land in the Due inbox.

**O-14 Facilities: site, building, room (Facility).** A site has rooms, each with a building, a floor, a purpose (server
room, network room, cold store, warehouse hall, workshop, office, other) and an owner team (Facility). Devices are placed in
a room. A room's page shows what is in it, which processes need it and which requirements apply.

**O-15 Fitted in: the link between owners.** A device can be **fitted in** a physical asset or a room: a telematics box in a
trailer, a scanner on a forklift, a PLC in a conveyor, a badge reader in a server-room door. Ownership never moves along
the link (§3.3). What the link does:
* **garage → IT:** a fleet shrinks ("10 trailers retired") → IT's Due inbox: "10 telematics boxes in retired trailers:
  remove or reuse";
* **IT → garage and process:** the telematics platform or a box group is down → the garage sees which fleet is blind, the
  process owner sees the impact (O-9);
* **counts that don't match:** "140 boxes fitted in 142 trailers: 2 trailers without a box" is a column on both pages;
* **reviews:** each owner confirms their own part (O-20): IT the boxes, the garage the trailers.

### 2.3 Compliance and ISMS: where a rule applies, and whether it is met

**O-16 Requirements down to assets.** A law or standard is a requirement (O-2, D-14) that applies to business areas and
sites. Beneath it come its clauses and controls (Q-19). Each says **what kind of asset it applies to and which ones**, by a
filter, within the areas and sites of the requirement above it that a scope covers:

| Law or standard (a requirement) | Clause or control beneath it | Applies to | Every |
|---|---|---|---|
| ISO/IEC 27001 (applies to HAM, FRA; both in scope) | A.7.2 physical entry; A.7.5 physical and environmental threats; A.7.11 supporting utilities | rooms with purpose server room or network room, at those sites | 12 months |
| Driver qualification (Directive 2003/59/EC, in Germany BKrFQG) | periodic training, 35 hours | role Driver | 5 years |
| §29 StVZO vehicle inspection | general inspection (HU); safety check (SP) for heavy vehicles | physical assets of kind truck, trailer | 12 / 6 months |
| ADR (dangerous goods) | driver certificate | role Driver, where the process "Dangerous goods transport" needs it | 5 years |
| GDP / HACCP | temperature monitoring and records | rooms with purpose cold store; fleets of kind reefer trailer | 12 months |
| DGUV (forklift) | operator training and yearly instruction | role Forklift operator | 12 months |

The laws, standards, numbers and intervals above are examples from general knowledge **[unverified]**; the owner's compliance team
enters the real ones. Each asset in scope then has a status (met, partly met, not met, not applicable with a reason, **not
assessed**), the day it was last checked, evidence (a link) and the next due day.

**O-17 Coverage, not findings.** Per requirement and control: a coverage list of every asset in scope with its status, "not
assessed" included. "ISO 27001 applies at HAM and FRA: 3 server rooms in scope, 1 has no access control recorded" is a
list with a count. Next due days land in the Due inbox of the asset's owner. Nothing turns red on its own (`legacy/v1`
D-22, D-50).

**O-18 Does ISO 27001 apply to the server room?** The owner's question, answered by the model: ISO 27001 applies to what
the organisation puts **in its ISMS scope**. If a site is in the scope, the standard's physical controls (Annex A, theme 7)
apply to its rooms that hold information processing, so the server room is in scope and the cold store is not (it falls
under GDP/HACCP instead) **[unverified, general knowledge of ISO/IEC 27001:2022]**. In Atlas: the requirement ISO/IEC 27001 applies to sites
HAM and FRA, and the scope (O-3) covers them; a control beneath it with "rooms, purpose server room" then lists exactly those
rooms at those sites, and a site the scope leaves out shows its reason instead. A badge reader fitted in the
server-room door (O-15) shows as "access control: badge reader recorded".

### 2.4 Everyone

**O-19 My area and the Due inbox.** A start page per person: their team's areas, processes and assets, what is due for them
(trainings, inspections, requirement checks, fitted-in consequences), open questions ("process without needs", "role
without training", "asset without owner") and reviews waiting. Built on `legacy/v1`'s My landscape, Due inbox and open
questions (D-45, D-51, D-52).

**O-20 Review campaigns per owner.** Compliance starts a campaign; each owner team confirms its own assets ("Still right",
a fix in place, "Not mine"), as `legacy/v1` did per system (D-56, D-57), now for every asset kind.

**O-21 Import from the sources of truth.** HR (roles, head counts, training holders per site), fleet management (fleets and
counts by status) and the ERP or facility system (sites, rooms) are imported from spreadsheets first (as `legacy/v1`'s
D-70 … D-73), later by a scheduled pull. Atlas describes, links and checks; it doesn't replace those systems (Q-4).

**O-22 Reports.** A process sheet and a coverage report per standard, each clean to print or attach (as `legacy/v1`'s D-74,
D-76).

**O-23 Activity, plans and compare (later).** A feed of who changed what (`legacy/v1` D-58). Later, plans as change sets
and comparing two points in time, as the closed PR #72 proposed (Q-17, Q-18).

## 3. The model sketch

### 3.1 Items

| Item | What it is | Key fields | Owner |
|---|---|---|---|
| **Team**, **Person** | who owns and whom to call | as `legacy/v1` D-42: contact, on-call, members; a team names its business area | — |
| **Organisation** | the company itself (one per installation, Q-20) | name, description, legal form, the scope statements' header | a team (management) |
| **BusinessArea** | Transport, Warehousing, HR, Fleet garage, Facility, IT, Purchasing; Management | name, kind (core, supporting, management; D-6), description, accountable person (optional) | a team |
| **Issue** (4.1) | "Driver shortage", "NIS2 applies" | kind (internal, external), description, effect, business areas, state (open, closed) | a team |
| **InterestedParty** (4.2) | Customer X, BAG, insurer, works council | kind (customer, regulator, insurer, works council, staff, partner, supplier, owner), name, description | a team |
| **PartyRequirement** (4.2) | "Customer X: ISO 27001 certificate for HAM" | party, title, description, source (law or regulation, contract, standard or guideline, other), reference, business areas and sites it applies to, team that meets it, addressed by the management system (yes/no); a standard is one of them (D-11, D-14); from step 13 its clauses and controls beneath it (Q-19) | follows the party |
| **Scope** (4.3) | "Nordwind Logistik", integrated across the standards (D-14) | name, statement text, business areas and sites covered, areas and sites left out (each with a reason), interfaces and dependencies (counterpart, kind, description), processes (later, Q-25), version and approval (Q-24); the requirements it takes in are derived: those in force and addressed that apply to an area or site in scope (D-12, D-14) | a team |
| **Policy** (5.2) | "Information security policy" | title, version, approver (a person), approved on, review interval (days), requirements it answers (D-14), document link, state (draft, in force, withdrawn) | a team |
| **Process** | "Line haul", "Inbound goods", "Driver training" | name, area, parent process (optional; one level of sub-processes, Q-12), description, operating hours, C/I/A and RTO/RPO (optional, O-11) | a team |
| **Need** | "Line haul needs Reefer trailers HAM" | process, the asset (one of the kinds in §3.2), necessity (needed, helpful), quantity (optional), site (optional) | follows the process |
| **Provision** | "Driver training provides qualified Drivers to Transport" | supporting process, asset, receiving area | follows the process |
| **Role** (5.3) | CISO, ISMS manager, DPO; Driver, Forklift operator | name, kind (governance, operational), responsibilities and authorities (lines), requirements it answers (D-14); governance: holder and deputy (persons); operational: head count per site (records), required trainings | a team |
| **Training** | "Forklift licence" | name, provider, valid for (days, Q-14) | a team (HR) |
| **Qualification** | holders of a training in a role at a site | role, training, site, holders, expiring in 90 days, next expiry, as of | follows the training; imported |
| **Application** | an IT system ("Telematics platform", "TMS") | name, description, C/I/A, lifecycle, environment; later its parts (Q-5) | a team |
| **PhysicalAsset** | a fleet or a single vehicle, trailer, forklift, conveyor | name, kind, maker, model, quantity, in service / workshop / set aside counts, home site or room | a team |
| **Device** | a telematics box group, scanners, a PLC, a badge reader | as `legacy/v1` D-62 (kind, vendor, model, firmware, quantity), its application, its room, fitted in a physical asset or a room | a team |
| **Site**, **Room** | "HAM", "HAM-2 server room", "HAM-2 cold store" | site: name, kind, location; room: site, building, floor, name, purpose | a team (Facility) |
| **Requirement** beneath a requirement (step 13, Q-19) | "ISO 27001 A.7.2 physical entry" | the requirement above it (a standard or law), code, title, applies to (asset kind), filter, interval, guidance | a team |
| **Assessment** | the status of one requirement on one asset | requirement, asset, status, reason, checked on, evidence link | the asset's owner |

### 3.2 What counts as an asset

"Asset" is **a word for the kinds a process can need**, not an aggregate everything inherits from:

| Asset kind | Item | In the IT landscape? |
|---|---|---|
| Role | Role | no |
| Application | Application (later with parts, Q-5) | yes |
| Physical asset | PhysicalAsset | no; reaches it only through a device fitted in it |
| Device | Device | yes (it talks over a network) |
| Facility | Site, Room | no; a server room holds IT |
| Information | for now a data category on a need; an information item later (Q-11) | — |

Why no common `Asset` aggregate: every kind has its own life (a role is staffed, a trailer inspected, an application goes
live) and its own commands. What they share (an owner team, a name, a lifecycle, due items, reviews, notes) is shared by
convention, as in `legacy/v1` (D-43, D-47, D-51, D-57). The price: "a need points at one of six kinds" has no type in the
language. A need names its asset by id beside typed optional references, as `legacy/v1`'s
[Link](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/link.tarol) does for a component or a device
(D-63; §6).

### 3.3 The ownership and containment rule

1. **Every asset has exactly one owner team, required from the first event.** A new product can require it from day one;
   `legacy/v1` had to keep it optional (D-43) because it added owners late.
2. **Containment never moves ownership.** "Fitted in" (a device in a physical asset or a room) and "part of" (a room in a
   site, a sub-process in a process) link items; each keeps its own owner. The telematics box is a Device owned by IT,
   fitted in Reefer trailers HAM owned by the garage, belonging to the application Telematics platform owned by IT.
3. **The link carries the consequences, not the authority.** A change on one side becomes a due item or an impact line for
   the other side's owner (O-15). Nobody changes another owner's asset; each confirms their own in reviews.
4. **A need is the process owner's statement**, not the asset owner's commitment. The asset owner sees "needed by" on their
   page and in the impact page, but doesn't approve it. Service levels between areas are out of scope (Q-16).

### 3.4 "System": the IT word, and the name in the UI

In `legacy/v1` "System" (SoftwareSystem → Subsystem → Component) was the top of the model, and ADR-006 said processes go
into the system. Here processes and business areas are on top, and an application is one asset kind. Q-1 asks for the
word: **Application** in the UI (what a dispatcher calls the TMS), "IT system" where IT talks about it. An item is in the
**IT landscape** if it has an IT relation (an application or a device); a trailer reaches it only through its box. An IT
map, as `legacy/v1` had, is a later view (Q-5); the organisation gets its own views first (O-6, O-10).

### 3.5 Requirements: from a law or standard down to assets

* A **law or standard is a requirement** (D-14): it applies to business areas and sites, and the management system addresses
  it or not. A scope takes in the requirements in force and addressed that apply to an area or site it covers (D-12). Its
  **clauses and controls** come beneath it (Q-19, [docs/plan.md](../plan.md) step 13); where they apply is the areas and
  sites of the requirement above, within the scope.
* A **control's asset filter** is data: an asset kind and at most one filter from a fixed set (room purpose; physical-asset
  kind; a role; a device kind; an application's data category or classification). No free query language: a fixed set is
  enough for the examples and a person can read it.
* Which assets match is **computed in the browser**, like `legacy/v1`'s lists and impact page. An **Assessment** exists only
  once someone records one; the coverage list joins matching assets with their assessments, and a missing one reads "not
  assessed". So recording a standard creates nothing, and no fan-out over rows is needed (the language can't do one by a
  condition: N-8 in [`cannot-say.md`](../../.claude/skills/tarol-model/reference/cannot-say.md)).

### 3.6 Business area and scope: building blocks and decisions

| | Business area, site | Scope |
|---|---|---|
| What it is | how the organisation is built: Transport, Warehousing, HR; HAM, FRA | a decision about what the management system covers |
| How many | each area and site once | usually one, integrated across the standards (D-14); an organisation may keep more (a group-wide one and one for a pharma warehouse) |
| Changes when | the organisation changes (a new site, a reorganisation) | management decides (a new certificate, an extension, an audit finding) |
| Holds | processes, teams, assets | a selection of areas and sites (later processes), exclusions with reasons, interfaces to outsourced and partner-run parts; it takes in the addressed requirements, standards among them, that apply to what it covers |
| Owned by | the area head, Facility | the management system's owner (ISMS or quality manager) |
| Printed as | an org overview | the scope statement an auditor reads |

So a site is never "an ISO 27001 site": it is a site that the scope covers and that the requirement ISO/IEC 27001 applies
to. FRA's office can be left out of the scope with a reason, and a standard can apply to HAM only (the pharma warehouse for
EU GDP) while the scope covers both. Controls (O-16) apply within that, which is how "does ISO 27001 apply to the server
room?" gets its answer (O-18).

## 4. Questions the model answers

| Question | From |
|---|---|
| Telematics platform down: what stops? → 140 trailers lose tracking → Line haul impaired, Customer ETA stopped | application → its devices → what they are fitted in → processes that need it |
| Forklift training expiring for 6 people: what is short? → Inbound goods HAM short of qualified operators | qualification → role → needs with quantity |
| Which sites does ISO 27001 apply to, and which server rooms have no access control recorded? | the standard's areas and sites, covered by the scope → control filter → rooms → assessments, badge readers fitted in |
| Who owns each piece of Line haul? | needs → assets → owner teams |
| What is in the scope, what is left out and why, which standards it follows, and who asked for them? | scope → areas, sites, exclusions, interfaces → party requirements |
| Which policies are past their review, and who holds the ISMS roles? | policies → review day; roles → holders |
| A trailer fleet shrinks by 10: what does IT do? | fitted in → device group → IT's Due inbox |

## 5. What matters most

| Experience | Area head | Process owner | HR | Garage | Facility | Compliance | IT | Size |
|---|---|---|---|---|---|---|---|---|
| O-1 organisation, context issues | ●● | ● | | | | ●●● | ● | S |
| O-2 interested parties, requirements | ●● | ● | ● | ● | ● | ●●● | ● | S–M |
| O-3 scopes, scope statement | ●● | | | | ● | ●●● | ●● | M |
| O-4 policies | ● | | ● | | | ●●● | ●● | S |
| O-5 roles with responsibilities | ●● | ● | ●● | | | ●●● | ● | S |
| O-6 business areas, processes | ●●● | ●● | ● | ● | ● | ● | ● | M |
| O-7 process page, needs | ●●● | ●●● | ● | ● | ● | ● | ●● | M |
| O-8 short of what it needs | ●● | ●●● | ●● | ●● | | | | S (after O-12/O-13) |
| O-9 what stops, from anywhere | ●●● | ●●● | | ● | ● | ● | ●●● | M |
| O-10 who owns each piece | ●●● | ●● | ● | ● | ● | ● | ● | S |
| O-11 processes ask | ● | ●● | | | | ●● | ●● | S |
| O-12 roles and trainings | ● | ●● | ●●● | | | ●● | | M |
| O-13 physical assets, fleets | ● | ●● | | ●●● | | ● | | M |
| O-14 sites and rooms | | ● | | | ●●● | ●● | ●● | S–M |
| O-15 fitted in | ● | ●● | | ●●● | ●● | ● | ●●● | M |
| O-16 requirements with a scope | ● | ● | ●● | ●● | ●● | ●●● | ● | L |
| O-17 coverage, due days | ● | ● | ●● | ●● | ●● | ●●● | ● | M |
| O-18 ISO 27001 on rooms | | | | | ●● | ●●● | ●● | S (after O-14, O-16) |
| O-19 my area, Due inbox | ●● | ●● | ●● | ●● | ●● | ● | ●● | M |
| O-20 reviews per owner | ● | ●● | ●● | ●● | ●● | ●●● | ●● | M |
| O-21 import from sources | ● | ● | ●●● | ●●● | ●● | | ● | M |
| O-22 process sheet, coverage report | ●●● | ●● | | | | ●●● | | S–M |
| O-23 activity, plans, compare | ● | ● | | | | ●● | ●● | M–L |

## 6. What the Tarol language can and can't say for this

Checked against the `tarol-model` skill and its
[`reference/cannot-say.md`](../../.claude/skills/tarol-model/reference/cannot-say.md) **[verified by reading]**:

| Need | Can it be said? | Do instead | Upstream |
|---|---|---|---|
| a need, an assessment or a "fitted in" pointing at one of several kinds | no union reference | the asset's id (`asset: Guid`) beside typed optional references, derived by hand-written rules, as `legacy/v1`'s Link (D-63) | Tarol-Language 16 (on `legacy/v1`; this adds three more users) |
| "processes that need this role" on a role's page | yes, with Need as its own aggregate (a list of Need filtered by role); not as `Process.roles: List<Role>` (a reverse question by a list, N-23) | Need as its own aggregate | — |
| "trainings for this role" | not as `Training.qualifies: List<Role>` (N-23) | the role names its trainings (`Role.trainings`) | — |
| what stops when the platform is down (application → device → asset → process) | no transitive rollup (N-23) | the impact page computes it in the browser | — |
| "140 boxes in 142 trailers" | no `sum` rollup across aggregates (N-23) | computed in the browser | — |
| closing a site with active rooms **and** active devices | a guard asks one list | one guard, the other as an open question | **Tarol-Language 23** (new; first written in the closed PR #78) |
| a coverage list: every asset in scope, assessed or not | no list over pairs that keeps missing rows; no list filter read from another aggregate's fields | computed in the browser from two lists | **Tarol-Language 24** (new) |
| intervals of 12 months or 5 years | no calendar months (`cannot-say.md`: not filed) | days (365, 1826), the next due day shown as a date | **Tarol-Language 25** (new) |
| counts imported from HR and fleet management that nobody edits by hand | no field "mastered elsewhere" | an importing role with its own commands; the UI shows the as-of day | **Tarol-Language 26** (new) |
| "which scopes include this site / area" with `Scope.sites: List<Site>` | no reverse question by a list (N-23) | the site's page computes it in the browser from the scopes | — |
| a scope's exclusions and interfaces | yes, record lists on the scope | — | — |
| a scope or policy changing what is in or out only as a new version | the data yes (a version field, a draft state); no "versioned document" construct | a Draft → Approved cycle per version, the earlier version read from the change history | — |
| a policy past its review day as a Due item | a derived date yes (`approvedOn + days(n)`); due lists are computed in the browser, as in `legacy/v1` | — | — |
| the printable scope statement | no print layout in Tarol-Svelte | a hand-written report page, as `legacy/v1`'s reports | Tarol-Svelte 40 (on `legacy/v1`) |
| the area → process → sub-process tree | the data yes; no tree list in the UI | a hand-written tree | **Tarol-Svelte 44** (new) |
| who owns each piece of a process (assets × owner teams) | no matrix view | a hand-written matrix | **Tarol-Svelte 45** (new) |

No new Tarol-Net request is needed for the first steps. The numbers follow `legacy/v1`'s
[list](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/docs/upstream-suggestions.md) (Tarol-Language up to 22,
Tarol-Svelte up to 43). This cycle's [docs/upstream-suggestions.md](../upstream-suggestions.md) reserves them and the
build step that first meets a gap writes it out there; what each will ask for:

## 7. What this cycle takes over from `legacy/v1`, and in which step

Taken over means: read the `legacy/v1` part, take what still fits into a new model or page, and record it in
[docs/legacy.md](../legacy.md). Nothing is copied wholesale.

| From `legacy/v1` | What is taken | Step (§10) |
|---|---|---|
| [`catalogue/`](https://github.com/CLorat/Tarol-Atlas-Legacy/tree/main/catalogue) project layout, the model generator (`npm run model:generate`), the host, the CI jobs | the skeleton: Tarol-Net host, Tarol-Svelte app, generator, .NET and web jobs, Playwright | 1 |
| [`team.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/team.tarol), `TeamCard.svelte` (D-42, D-44) | Team and Person, the contact card | 1 |
| ADR-006's owner rule (D-43) | an owner team on every item, **required** here | 1 onward  |
| the prototype's `process` (its C/I/A, RTO/RPO) and the closed PR #78 (P-21 … P-23) | process fields, needed/helpful, "Processes ask" | 6, 7 |
| [`system.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/system.tarol) (D-8, D-34, D-35) | the application's core: name, owner, C/I/A, lifecycle, environment, data classification | 7 |
| [`site.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/site.tarol) (D-24) | Site, without site connections; rooms follow in step 8 | 1 |
| [`device.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/device.tarol) (D-62) | Device and device groups; links and network later | 9 |
| [`link.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/link.tarol) (D-63) | the pattern for a reference to one of several kinds (Need, fitted in, Assessment) | 7, 9, 13 |
| [`impact.ts`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/ui/src/lib/impact.ts) (D-46) | the walk and its start-kind registry, re-pointed at needs and fitted in | 10 |
| `TeamCard.svelte`, [`due.ts`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/ui/src/lib/due.ts) (D-44, D-51) | holders of governance roles on contact cards; the first Due source: policies past review | 5 |
| [`due.ts`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/ui/src/lib/due.ts), [`questions.ts`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/ui/src/lib/questions.ts) (D-50 … D-52) | the Due inbox and open questions as to-do lists | 11 |
| [`ui/src/lib/import`](https://github.com/CLorat/Tarol-Atlas-Legacy/tree/main/catalogue/ui/src/lib/import) (D-70 … D-73) | CSV/XLSX import, column mapping, preview, apply as commands | 12 |
| [`data.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/data.tarol) (D-36), [`reports.ts`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/ui/src/lib/reports.ts) (D-74) | the regime as the seed of requirements with a source; the report layout for the scope statement | 3, 4 |
| [`data.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/data.tarol) (D-36) | ComplianceRegime, grown into standard requirements with clauses and controls beneath them, and assessments | 13 |
| [`review.tarol`](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/catalogue/model/review.tarol), My landscape, reports, activity, notes (D-45, D-47, D-56 … D-58, D-74 … D-76) | reviews per asset kind, My area, process sheet and coverage report, the activity feed, notes | 14, 15 |
| hosts, components, subsystems, network, identity, continuity, operations, roadmap (D-23 … D-41, D-48, D-49, D-54, D-66 … D-69) | **not yet**: IT depth comes back when an IT process needs it (Q-5) | later |

## 8. What changes against `legacy/v1`'s thinking

* **The cycle starts with context, scope and policy**, as an ISMS does; `legacy/v1` had a regime as a label on a system and
  no scope, policy or interested party.
* **Processes are above applications**, not inside the system (reverses ADR-006 E-34's "the system is the overarching one,
  where we also put processes in").
* **Owners are required** from the first event (`legacy/v1` D-43 kept them optional).
* **Devices are placed in rooms** instead of a free-text location (D-62), and can be fitted in a physical asset.
* **Laws and standards are requirements** with clauses and controls beneath them, taken in by an integrated scope (D-14);
  `legacy/v1`'s regime was a label a system named (D-36).
* **User groups** (ADR-006 E-30, the closed PR #78's P-24): staff become roles; customers and partners stay a property of
  how an application is used, when sign-ins return.
* **Capabilities** (the closed PR #78's P-20) give way to business area → process; they may come back as a label (Q-13).

## 9. Questions for the owner

The questions from the closed PRs #72 (P-16 … P-19, plans and compare) and #78 (P-20 … P-25, processes, capabilities, user
groups) that still matter are folded in: P-21 → Q-10, P-22 → Q-5, P-23 → Q-9, P-20 → Q-13, P-16 … P-18 → Q-17, P-19 →
Q-18. P-24 and P-25 are answered by §8 and §10. Q-19 … Q-25 come from the owner's direction to start with context, scope and
policy.

| # | Question | Options | Recommendation |
|---|---|---|---|
| Q-1 | The words | **"Asset" for what a process needs; "Application" for IT systems in the UI** / "System" as the general word / no umbrella word | **Asset and Application**: in logistics "system" means software to most people, and "asset" is the word ISO 27001 and fleet management use. The UI says "Assets" where kinds mix (a process's needs, the Due inbox) and the kind's own name elsewhere |
| Q-2 | People | **roles and head counts only** / named people with qualifications | **roles and counts**: named staff with qualifications is personal data under GDPR and, in Germany, needs the works council (it can be used to monitor performance); HR's system already holds it. Counts per role, training and site answer every question in §4. Named people stay team members and contacts |
| Q-3 | Granularity of physical assets | single items / **fleets by default, single where it matters** | **fleets by default**, as `legacy/v1`'s device groups: 140 trailers are one row with counts by status; a crane or a special vehicle is single. Single trailers would make Atlas a fleet register |
| Q-4 | Boundary | **Atlas describes, links and checks; HR, fleet management, ERP and facility systems stay the source of truth, imported** / Atlas becomes the register | **describe, link, check**: Atlas's value is the links between owners, which no single source system has. Imported values show where they came from and as of when |
| Q-5 | How much IT depth comes back, and when | **applications first (name, owner, C/I/A, lifecycle, environment, data); parts (subsystems, as P-22 proposed), devices' links, hosts and network later, when an IT process needs them** / all of `legacy/v1`'s IT model early / none | **applications first**: the questions in §4 need an application and its devices, not its hosts. `legacy/v1` shows the IT depth works; it returns step by step, each step taken over deliberately |
| Q-6 | Requirements: where to start | **a few standards (ISO 27001 physical controls, driver qualification, vehicle inspection)** / a general catalogue first | **a few**, with the general mechanism (§3.5) from the start, so a new standard is data, not code. The three cover a room, a role and a physical asset, so every scope kind is tried |
| Q-7 | Business area and team | **business area its own item; a team names its area** / an area is a top-level team (teams in a tree) | **own item**: an area has a head and processes, and teams change more often. A team tree can come later |
| Q-8 | Needs with quantity and site | **optional quantity and site on a need** / no quantity | **optional**: "needs 12 qualified forklift operators at HAM" is what O-8 answers; without it a need is only a line |
| Q-9 | When does an outage stop a process (P-23) | **needed (stops) or helpful (impaired) on every need, needed by default** / any affected need stops it / never computed | **needed/helpful on every need**, as #78 recommended for systems, now for every kind |
| Q-10 | Do a process's needs flow down to its applications (P-21) | **shown first ("Processes ask"), flowing later** / flowing down at once, as the prototype / no needs on processes | **shown first**: flowing down silently changes many classifications at once; it can follow once the differences are reviewed |
| Q-11 | Information as an asset | **a data category on a need first; an information item later** / an information item now | **a category first**: it answers "which processes need personal data" without a new item; an item comes when someone needs to own a dataset |
| Q-12 | Depth of processes | **two levels (process → sub-process)** / any depth | **two levels**: deeper trees are rarely kept up to date (the argument #78 made for capabilities) |
| Q-13 | Capabilities (P-20) | **later, as a label on processes** / their own items now / drop | **later**: area → process answers §4; a capability map is a planning view on top |
| Q-14 | Validity and intervals | **days now, months and years once the language has them (Tarol-Language 25)** / hand-written month arithmetic now | **days now**: 365 days for a yearly inspection is off by a day in a leap year, visible and harmless for a to-do list |
| Q-15 | Reviews | **per owner team over all its assets, from step 14** / per asset kind, one campaign each | **per owner team**: the garage confirms its fleets and the boxes' fit in one go; same mechanism as `legacy/v1` D-56/D-57 |
| Q-16 | Agreements between areas | **out of scope: a need is the process owner's statement** / internal service levels | **out of scope for now**; Provision makes it possible later |
| Q-17 | Plans (P-16 … P-18) | **later: a plan is a change set of the app's own commands, readable by all, changed by its author's team, applied step by step** / a copy of the landscape / sketches only | **later, as #72 recommended**: every step is a command the model already checks; nothing in the first steps needs plans |
| Q-18 | Compare (P-19) | **later: first what changed between two dates, from the audit; the whole landscape as of a date after an upstream request** / both at once | **later, as #72 recommended**; the activity feed (step 15) is its first half |
| Q-19 | Clauses and controls beneath a standard (step 13; D-14 settled that standards are requirements and scopes are integrated) | **a standard's clauses and controls as requirements beneath it, each with its own asset filter, met by policies, roles and later assets; ISO/IEC 27001 Annex A as data by code and our own short titles, grouped after the DQS whitepaper's K1 … K4 and P1 … P14** / a flat list of controls without the standard above / controls as a fixed checklist in code | **beneath the standard, as data**: a control then inherits where its standard applies, a party's request for the standard explains every control under it, and a new standard is data, not code ([docs/plan.md](../plan.md) step 13). The whitepaper's text stays DQS's and is not copied |
| Q-20 | One organisation or several legal entities | **one organisation per installation; legal entities later as a field on scopes and sites** / legal entities as items now | **one first**: the questions in §4 don't need entities; a group with several companies can add them when a scope must say "GmbH A only" |
| Q-21 | Governance and operational roles | **one Role item with a kind: governance roles name a holder and deputy, operational roles carry counts** / two items | **one item**: both answer "who does what", and a process can need either (an ADR process needs a dangerous goods officer and qualified drivers). Naming the few governance role holders is ordinary org information, unlike tracking every driver's qualifications (Q-2) |
| Q-22 | Issues and risks (clause 6) | **issues now as a plain list; risks and their treatment later** / a risk register with issues | **issues now**: 4.1 asks to determine them; a risk register (6.1) is a larger piece with its own method, and many organisations keep it elsewhere at first |
| Q-23 | Policy texts | **Atlas keeps the policy's facts (owner, approver, version, dates, requirements it answers) and links to the document** / Atlas stores the text | **link**: the document system already versions and signs texts; Atlas's value is the review due day, the requirements it answers and the owner |
| Q-24 | Scope approval | **a scope has a version, who approved it and when, like a policy; changing what is in or out starts a new draft version** / no approval | **versioned and approved**: the scope statement is what an auditor reads, and "since when is FRA excluded, and who decided?" must be answerable |
| Q-25 | Processes in scopes | **areas and sites first; processes join scopes once processes exist (step 6)** / processes from the start | **areas and sites first**, in the order of §10; a scope that names processes then narrows what in an area is covered |

## 10. First build steps

Each step is one small PR (two at most), usable on its own, merged when green, deployed once the test site switches to
this cycle, with screenshots. Every check has a test that fails once on purpose (AGENTS.md).

| Step | What | Usable result | Needs |
|---|---|---|---|
| 1 | **Skeleton**: the model context, the generator back, a Tarol-Net host and a Tarol-Svelte app shell (menu, sign-in for development), CI jobs for .NET, the web app and Playwright; **Organisation, Site, Team and Person** with contact cards | the organisation, its sites, its teams and people can be entered and found; every later item has an owner to name (built, #84) | Q-4, Q-20 |
| 2 | **Business areas and context issues** (4.1): BusinessArea (core, supporting, owner team required), Issue (internal, external, effect, areas); the organisation page with areas and issues | O-1: the organisation and its context; built (#85) with one level of processes and the process landscape already (D-9, D-10) | Q-7, Q-22 |
| 3 | **Interested parties and their requirements** (4.2): InterestedParty, PartyRequirement with source and reference | O-2: who asks what of us, and on what grounds | — |
| 4 | **Scopes** (4.3): an integrated scope with areas, sites, exclusions with reasons, interfaces; the printable scope statement with the standards and requirements it takes in; built (#87, #89; D-12, D-14), approval left for Q-24 | O-3: "what does our management system cover, and why not FRA?" | Q-24 |
| 5 | **Policies and roles** (5.2, 5.3): Policy with approval and review interval, Role with kind, responsibilities, holder and deputy; the first Due inbox (policies past review) and open questions (governance role without holder) | O-4, O-5: clauses 4 and 5 recorded, with what is due | Q-21, Q-23 |
| 6 | **Processes, the rest**: step 2 built one level with owner, inputs, outputs, boundary, sites and the process landscape (D-9); this step adds sub-processes (Q-12) and lets processes join scopes | O-6 | Q-12, Q-25 |
| 7 | **Applications and needs**: Application (core fields), operational roles (head count per site), Need with needed/helpful, quantity and site; the process page; "who owns each piece" | O-7, O-10 for roles and applications; O-11 if processes carry C/I/A | Q-1, Q-2, Q-5, Q-8, Q-9, Q-10 |
| 8 | **Rooms**: Room with building, floor and purpose at a site; rooms as needed assets | O-14 | — |
| 9 | **Physical assets and devices, fitted in**: fleets with counts by status, device groups, fitted in a physical asset or room, counts that don't match | O-13, O-15 | Q-3 |
| 10 | **What stops**: the impact page over needs and fitted in | O-9: "telematics platform down → Line haul impaired" | — |
| 11 | **Trainings and qualifications**: Training, Qualification counts, "short of", expiries and fitted-in consequences in the Due inbox | O-8, O-12, more of O-19 | Q-14 |
| 12 | **Import**: parties, roles and head counts, qualifications, fleets, rooms from CSV/XLSX | O-21: a real organisation can be loaded | — |
| 13 | **Clauses, controls, assessments**: a standard's clauses and controls beneath it (D-14), control filters, coverage lists, due days; ISO 27001 physical controls, driver qualification, vehicle inspection as data | O-16, O-17, O-18 | Q-6, Q-19 |
| 14 | **My area and reviews**: start page per person, review campaigns per owner team | O-19, O-20 | Q-15 |
| 15 | **Reports and activity**: process sheet, coverage report, activity feed | O-22, O-23 (first half) | — |

After step 5 the organisation's context, scopes, policies and responsible roles are recorded, as clauses 4 and 5 ask. After
step 10 the owner's telematics example works end to end; after step 13 the ISO 27001 question is answered by the data. IT
depth (Q-5), plans and compare (Q-17, Q-18) follow when the owner asks for them.

## 11. Not proposed

* A common `Asset` aggregate that every item inherits from (§3.2).
* Named staff, their trainings and certificates (Q-2).
* Single trailers with their workshop status, maintenance plans or mileage: fleet management does that (Q-3, Q-4).
* A free query language for requirement scopes (§3.5).
* Internal service levels between areas (Q-16).
* Findings of any kind: to-do lists, columns and badges only.
