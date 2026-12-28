# Progress

How the work on Tarol Atlas stands. Updated with every step; if a session is interrupted, continue from here.

## Organisation-driven (since 2026-12-13)

Built like an ISMS starts (ISO/IEC 27001 clauses 4 and 5), with the business domain first (D-6), one small PR per step,
deployed to the test site after every merge to `main` since step 5c (D-16), by CLorat/tarol-deploy since D-105.

| Step | What | State |
|---|---|---|
| Reset | `main` started from an empty tree with the agent rules, the build setup and CI | done |
| ADR-007 | organisation-driven landscape: context, scopes and policies first, then processes, assets, owners and requirements; first build steps and questions Q-1 … Q-25 ([docs/adr/007-organisation-driven-landscape.md](docs/adr/007-organisation-driven-landscape.md)) | in review: waiting for the owner's answers |
| 1 | **Skeleton**: the model at the root, the generated backend, the host with sign-in and seed, the web app (ScreenApp, overview, search), CI; Organisation, sites, teams, people | done (#84) |
| 2 | **Business domain (4.1)**: business areas (core / supporting / management, owner team, description), core first with their value-creating processes (D-6, D-9); internal and external issues (D-10); the process landscape | done (#85) |
| 3 | **Interested parties (4.2)** and their requirements: source, reference, addressed by the ISMS, where they apply (D-11) | done (#86) |
| 4 | **Scopes (4.3)** per management system, chosen from business areas and sites, with exclusions, interfaces and dependencies; the printable scope statement (D-12) | done (#87) |
| 5 | **Policies and roles (5.2, 5.3)**; policies past review in the Due list (D-13); the plan for what comes next ([docs/plan.md](docs/plan.md)) | done (#88) |
| 5′ | **The owner's correction**: integrated scopes, standards as requirements, policies and roles linked to requirements (D-14) | done (#89) |
| 5b | **Persistence**: PostgreSQL when configured, the container image, the seed into an empty store only (D-15) | done (#90, #91) |
| 5c | **The test site**: Atlas with PostgreSQL at atlas.lorat.eu from `main`; a backup and an event count around each deploy (D-16) | done (#92, #93) |
| 6′ | **Regimes**: standards, laws (GDPR, ADR, …), guidelines and industry schemes with their clauses as data; processes name the regimes they fall under; the scope statement lists them (D-17) | done (#94, #95) |
| K2 | **Leadership and planning (6.2, 9.3, 7.4)**: objectives with their due day, management reviews, the communication matrix; overdue ones in Due (D-18) | done (#96) |
| 6″ | **Business domains**: Warehousing and Transport as the pillars; a process chooses its kind and the domains it supports; areas are pieces of the domains with an owner team, no kind; policies touch areas and sites (D-19) | done (#98) |
| 7′ | **Spaces and needs**: sites used as several configurable categories and divided into spaces (configurable types, a protection level, an owner), spaces into further spaces; processes record the spaces they need (D-20) | done (#99) |
| 7″ | **Technical systems and protection needs**: technical systems (typed as data: IT, refrigeration, temperature-controlled transport, …) as assets with their own needs; a process sets its protection level and C/I/A needs, and spaces and systems earn the highest of the processes that need them (D-21) | done (#100) |
| 7‴ | **Requirements on assets**: a requirement applies to spaces, space types, technical systems and system types besides areas and sites; each shows its requirements, and a scope takes them in through its assets (D-22) | done (#101) |
| 7⁗ | **Protection needs on the needs**: a process sets the protection level on each need of a space or kind of space, and C/I/A on each need of a technical system; a need of a kind of space raises every such space at the process's sites (D-23) | done (#102) |
| 7⁵ | **Issues and people taken out**: until the assets are settled; management roles lead teams, approve policies and chair reviews, no named people (D-24) | done (#103) |
| 7⁶ | **Subdomains**: a business domain is divided into subdomains, one level deep; the landscape groups them inside their domain's pillar, and a subdomain counts toward its domain (D-25) | done (#104) |
| 7⁷ | **Parts of technical systems**: a technical system consists of parts, to any depth; a whole earns what its parts' needs require, a part nothing needs is covered by its whole (D-26) | done (#105) |
| 7⁸ | **Components and interfaces**: devices (OT: sensors, printers, scales, …), applications and data stores sit in a technical system or one of its parts; interfaces connect two of them and say protocol, ports, purpose and the categories of data they carry (D-27) | done (#106) |
| 7⁹ | **Hosts**: physical servers in a space, virtual machines and container platforms on another host, cloud instances at a provider; applications and data stores run on one or more hosts; operating systems are data, and a host is due as its operating system's support ends; a host earns the protection of what runs on it (D-28) | done (#107) |
| 7¹⁰ | **Protection in the lists**: Tarol 0.1.0-preview.26; the Spaces and Technical systems lists keep the highest protection their own needs require (max rollups) and filter by it; the web app adds only what reaches an item through a hierarchy (D-29) | done (#108) |
| 7¹¹ | **Technical systems list fits at 1440 px**: the confidentiality, integrity and availability columns are headed by their name alone, so all ten columns show without scrolling sideways (D-30) | done (#109) |
| 7¹² | **To-dos in the model**: the overview's to-dos the model can say (teams without a lead, parties without requirements, requirements that apply nowhere, parts of retired systems, hosts on retired hosts, interfaces to retired components) are findings the server computes over every row; the app shows them as to-dos and keeps the Due list to what is due (D-31) | done (#110) |
| 8 | **Tarol 0.1.0-preview.27**: the bump alone (`TarolVersion`, `@clorat/tarol`, the `@clorat/tarol-*` packages); the generated code, the typed client and the app work as before | done (#111) |
| 8¹ | **Screen icons from the model**: each screen names its icon (`icon "site"`); the app maps names to pictures in one snippet (D-32) | done (#112) |
| 8² | **The generated seed**: `seed/organisation.json` as the generated loader's steps, `AtlasSeed.cs` removed (D-33) | done (#113) |
| 8³ | **Rollups within a hierarchy**: the Spaces and Technical systems lists keep the protection of the items below (`within parent`); the app adds only type needs and hosts (D-34) | done (#114) |
| 8⁴ | **Figures**: the overview's figures are the model's `figures`, counted by the backend; each opens its list on its tab (D-35) | done (#115) |
| 8⁵ | **Workarounds undone**: the interface finding codes in full, `count(…) == 0` in `requirement-applies-nowhere` (suggestions 51, 52; D-36) | done (#116) |
| 8⁶ | **The history covers every aggregate**: 31 instead of 10, the log rebuilt once (D-37) | done (#117) |
| 9 | **Tarol 0.1.0-preview.28**: the bump alone (`TarolVersion`, `@clorat/tarol`, the `@clorat/tarol-*` packages); the generated seed's `RunIfEmpty` asks Tarol's `TarolStore.IsEmpty` | done (#118) |
| 9¹ | **The generated seed on a new database**: the host calls the generated `RunIfEmpty`, its own check is gone (suggestion 54; D-38) | done (#119) |
| 9² | **Every aggregate audited through the module**: `AddModule(GeneratedModule.Module)` without Issue and Person instead of 31 names (suggestion 57; D-39) | done (#120) |
| 9³ | **Figures by kind and by source**: one figure per enum, its values named by the enum's texts (suggestion 56; D-40) | done (#121) |
| 9⁴ | **Type needs and hosts on the server**: what a space earns through its type and what a host earns are list rollups; the browser adds only a part covered by its whole (suggestion 55; D-41) | done (#122) |
| 10 | **Tarol 0.1.0-preview.29**: the bump (`TarolVersion`, `@clorat/tarol`, the `@clorat/tarol-*` packages); the generated seed runs through Tarol's `SeedRunner` and only lists Atlas's commands (suggestion 54's other half) | done (#123) |
| 10¹ | **Mobile spaces and the ISO 27001 flag**: a space type is fixed or mobile; a mobile space (a trailer fleet) has a home site, may stand for a fleet of alike units and contain spaces; technical systems stand for a kind, never a unit, are located in a space and count units; only systems relevant to ISO 27001 carry C/I/A (D-42) | done (#124) |
| 10² | **Vendors and contracts**: vendors (kind as data, managing team, areas served, personal data) and contracts with one vendor (term, notice, renewal, DPA, what they cover, the requirements they answer); a vendor's criticality is derived from what its contracts cover; systems and cloud hosts name their vendor; contracts due for notice or run out are due, a vendor with personal data but no DPA and a system or cloud host without a vendor are to do (D-43) | done (#125) |
| G1a | **GLPI for development and tests**: GLPI 12.0.3 (the official image, pinned to its digest) with MariaDB 11.8.9 in `deploy/glpi`, set up without a browser by `provision.php` (the high-level API on, the passwords, Atlas's API user and OAuth client); a Testcontainers fixture signs in to the API and writes and reads a location; nothing in Atlas talks to GLPI yet (D-44) | done (#126) |
| G1b | **GLPI on the test site**: GLPI and MariaDB in the test site's stack at glpi.lorat.eu behind Caddy's lock; its database and config backed up with Atlas's (10 kept), `provision.php` and a health line on every deploy, the health check through the proxy; four secrets `STAGING_GLPI_*` (D-44) | done (#127) |
| G2 | **The GLPI mapping**: each Atlas item to its GLPI 12.0.3 item and fields, what is synced and what stays in Atlas, the key (Atlas's map, and `code`, `external_id` or `number` in GLPI), ends without deletes, systems as Appliances, the GLPI fields Atlas lacks, questions G-1 … G-9 ([docs/glpi-mapping.md](docs/glpi-mapping.md)) | done (#128) |
| G2′ | **Which GLPI API for what**: the newer API, GraphQL to read a ticket's items, the older API only for a contract's supplier, an OS entry and items into an appliance; G-6 decided (D-45) | done (#129) |
| G2″ | **The owner's answers to G-1 … G-9**: one Appliance per system, all systems, ends set `Retired`, nothing for items only in GLPI, sites are Locations, no new Atlas fields yet, on demand and every 15 minutes; the Atlas id in GLPI through the Fields plugin, tried on 12.0.3 (D-46) | done (#130) |
| G3a | **The GLPI client and what it needs**: Atlas's `GlpiClient` (newer API, GraphQL, the older API for what the newer can't); the Fields plugin fetched, checked and installed, the Atlas id field, the profile *Atlas sync*, the older API for Atlas's client only (Caddy refuses it from outside), the `graphql` scope; in the tests, the dev stack and the test site (D-45, D-46) | done (#131) |
| G3b1 | **The GLPI sync, sites and spaces**: `GlpiLink` and `GlpiSyncRun` in the model, *Sync with GLPI* (dry run or not) carried out by the host after the commit, sites and spaces as Locations in their tree, differences and refusals as to-dos, the pages *GLPI* and *GLPI sync runs*; the test site's Atlas reaches its GLPI (D-47) | done (#132) |
| G3b1′ | **The Atlas id of a Location in the Fields plugin, not in its code** (the owner: the code shows in every location dropdown): the block *Atlas* on Location too, the sync keyed by the field, the test site's Locations taken over by their old code once (D-48) | done (#134) |
| G3b2a | **Teams as GLPI Groups**, and the sync's engine for references between items (a parent, later a location or a technical group): the Atlas id field on Group, a same-name Group a to-do, a disbanded team marked (D-49) | done (#135) |
| G3b2b | **Hosts as GLPI Computers or Clusters, devices as Peripherals**: type, maker and model from GLPI's lists, location, the team as technical group, the status *Retired* (set up by `provision.php`) for an ended one (D-50) | done (#136) |
| G3b2c | **Applications as GLPI Software installed on their hosts, databases as database instances on each host** (D-51); a Software's technical group not written (GLPI's newer API cannot; the owner decides) | done (#137) |
| T1 | **Teams inside teams and the organigram** (the owner): a team part of another (GLPI's group tree), whom it reports to (Atlas only), IT's structure in the seed; the test site gets it through the app, not a reset (D-52) | done (#138) |
| G3b2d | **Vendors as GLPI Suppliers, contracts as GLPI Contracts** with term and notice in months, renewal, the DPA and the exact end in the comment, linked to their supplier through the older API (D-53) | done (#139) |
| G3b2e | **A Software's technical group through the older API** (the owner: "Go with older API"), the fourth older-API write, until GLPI's newer API can (D-54) | done (#140) |
| G3b2f | **Technical systems as GLPI Appliances** (one per system, G-1): type, location, technical group, the vendor as the Appliance's supplier (Infocom), Retired; the Atlas id search keyed by item id (D-55) | done (#141) |
| G3b2g | **A system's Appliance holds its parts** (devices, applications, database instances, the computers they run on, part systems) and **a contract is linked to what it covers** (D-56) | done (#142) |
| G3b2h | **A system's business criticality in GLPI**: the highest protection Atlas derives, as the Appliance's Infocom business criticality (D-57) | done (#143) |
| G3c1 | **The GLPI sync every 15 minutes** (G-9), where GLPI is configured: a job of the host requests a real run; the model's `schedule` doesn't build yet (Tarol-Language 71) (D-64) | done (#150) |
| G3c2 | **Open tickets read back**: the sync counts the open tickets at each site's and space's GLPI Location and shows the count on its page; tickets per item, units found and last inventory when the owner wants them (D-65) | done (#151) |
| G3d | **Processes in GLPI's impact analysis**: each process an item of the custom asset type *Process* (`provision.php`), and impact relations through the older API from a system's parts to its Appliance and from the Appliance to the processes that need it, so a host's *Impact analysis* tab shows the processes behind it ([docs/glpi-processes.md](docs/glpi-processes.md), D-67) | done (#154) |
| G3e | **Planned before in use, and three statuses in GLPI**: hosts, devices, applications, data stores and technical systems can be planned (*Plan …*, then *Put into use*); GLPI's status follows: *Planned*, *Operational*, *Decommissioned* (*Retired* renamed in place) (D-68) | in review (#155) |
| G3f | **A planned item's Change in GLPI** (the owner: "Atlas opens the Change"): the sync opens a Change *Put into use: X* for each planned host, device, application and system, links the item, reads its status; a done Change on a still planned item is a to-do (D-69) | in review (#156) |
| V1 | **Virtualization clusters** (the owner): a host kind *Virtualization cluster* that VMs run on; ESX servers join it and earn its protection (a rollup over HostProtection); in GLPI a Cluster with the servers as items (older API `Item_Cluster`) and impact relations ESX → Cluster → VMs; GLPI's graph knows no HA or vMotion, said on the cluster's page (D-70) | done (#157) |
| D1 | **Database connections** (the owner): PostgreSQL 150 connections, Atlas's pool at most 50, checked by `deploy.test.sh`; the deploy's event count shows psql's error (#158) (D-71) | done (#159) |
| V2 | **A cluster's vCenter** (the owner): a virtualization cluster *Managed by* an application, its vCenter Server; in GLPI a comment line and an impact relation from its Software to the Cluster (D-72) | done (#160) |
| F1 | **Frameworks** (the owner): what an application is built on, each framework in its version with its end of support; due at the end of support (per framework, upstream suggestion 75); in GLPI a comment line on the Software (D-73) | done (#161) |
| E1 | **Equipment** (the owner): UPS, PDU, switches, firewall, router, load balancer, SAN storage and switch; hosts and equipment depend on it; protection flows down; in GLPI network devices, PDUs and the asset type Equipment with impact relations (D-74) | done (#162) |
| E2 | **Redundancy** (the owner): equipment *Redundant with* a partner of the same kind; a host single-homed for power or network a to-do on the overview; in GLPI a comment line on both partners (D-75) | done (#163) |
| E3 | **Racks** (the owner): a space type can be a rack, a rack stands inside a room; servers and equipment stand in racks; in GLPI a Rack in its room's Location, the placement left to GLPI (no U in Atlas) (D-76) | done (#164) |
| G3g | **Impact relations kept true** (the owner: "your recommendation"): only *Needed* needs affect a process (P-3); the sync removes the impact relations it wrote once their reason is gone, never one it didn't write (P-6) (D-77) | done (#165) |
| 11 | **Tarol 0.1.0-preview.31**: projection batches capped at 8 (upstream suggestion 74), the GLPI 15-minute schedule in the model (71), Microsoft Entra ID wired in the host and the web app (Tarol-Svelte's preset) but not configured on the test site (D-78) | done (#166) |
| I2 | **Manual interfaces** (the owner): an interface is automatic or carried out by people (manual file transfer, manual entry, e-mail, paper); a manual one names who does it (team or role) and how often, its protocol optional; one end may be an external system outside Atlas; in GLPI nothing (D-79) | done (#167) |
| P1 | **Personal data (GDPR)** (the owner): a data category is personal data or not, of a special category (Art. 9), and whose; a data store *stores* and an application *processes* it, each with purpose, legal basis (Art. 6) and how long it is kept; a page *Personal data (GDPR)* close to a record of processing (Art. 30); to-dos for no legal basis, no retention on a store, a special category without a purpose, and (worked out on the page, upstream suggestion 77) personal data an interface brings into a store that doesn't declare it; in GLPI nothing (D-80) | done (#168) |
| A1 | **Service accounts** (the owner): gMSA, AD service account, Entra managed identity or service principal, local service account, technical API user; where it lives, its owner team, the applications and hosts that use it, the roles it holds, its rotation (automatic or every n days) and last rotation; due when never rotated or past its days, to do without an owner or when a retired application is still named; in GLPI an item of the asset type *Account* that affects the Software running as it (D-81) | done (#169) |
| I3 | **Interfaces as assets in GLPI** (the owner): an item of the asset type *Interface* per interface, its kind as type, a comment with its ends, protocol, data and who carries out a manual one; impact relations source end → Interface → target end, removed once gone (D-82) | done (#170) |
| K1 | **Configurable types and characteristics** (the owner): hosts, equipment, data stores and service accounts get a configurable type that behaves as their kind (rules and GLPI class unchanged, GLPI's type is the type's name); applications, hosts, equipment, data stores, accounts, spaces and technical systems carry characteristics (On-premises, SaaS, GxP-relevant …); to do: an asset without a type, a type that no longer behaves as the kind (D-83) | in review |
| R1 | **The risk register (FMEA)** (the owner): a risk on a type, a characteristic or an asset, in one or more regimes, with failure mode, effect and cause, severity, occurrence and detection; each regime's thresholds (action from RPN or severity, acceptable residual RPN); reduce, transfer, avoid or accept (by a role, with a day and a justification); the page *Risks* judges each risk per regime and shows what each asset inherits; to do: a risk without a decision (D-84) | done (#172) |
| R2 | **Risks reduced by requirements** (the owner): a requirement can come from risk treatment (no interested party), applies to applications, hosts, data stores, equipment and service accounts too, and may answer a clause; a risk is reduced by many requirements, with residual severity, occurrence and detection, judged per regime against its acceptable residual; to do: a risk to be reduced that names no requirement (D-85) | done (#173) |
| R3 | **Fulfilment and the audit view** (the owner): whether a requirement is fulfilled on each asset (fulfilled, partly, not, not applicable; the day, a note, the evidence, the days to the next review), due like a policy review; the page *Audit* shows a regime's risks per asset in three groups, reduced to an acceptable level, accepted (by whom, why) and open, with RPN before and after and the requirements' fulfilment; to do: a requirement not fully met on an asset (D-86) | in review |
| 12 | **Tarol 0.1.0-preview.32**: `tarol check` and `generate` in 1.5 s instead of 2½ min (upstream suggestion 84, Tarol-Language #47), the generated code unchanged; Tarol-Svelte stays at preview.31 (no preview.32 of it); then **preview.33** (Tarol-Net dependency updates, the CLI version-only), the generated code unchanged again | done (#176; .33 in review) |
| A2 | **Requirements → clauses** (the owner, audit readiness 1): a requirement covers clauses; a clause applies or says why not; the page *Statement of applicability* per regime: what applies, what covers it, what is not covered (D-87) | done (#177) |
| S1 | **Reverse relations** (the owner, audit readiness 2): a page lists what refers to it: a space its hosts, equipment, devices and the roles that may enter; an application the roles with access; an area its vendors; a process and a regime their objectives and communication (a regime its management reviews too); a site its policies (D-88) | done (#178) |
| S2 | **Processes deliver to processes** (the owner, audit readiness 2): a process names the processes it hands its results to; the receiving one lists it under *Receives from*; a process naming itself is a to-do (upstream suggestion 43); the seed's handovers from its inputs and results (D-89) | done (#179) |
| 12 | **Tarol 0.1.0-preview.32**: `tarol check` and `generate` in 1.5 s instead of 2½ min (upstream suggestion 84, Tarol-Language #47), the generated code unchanged; Tarol-Svelte stays at preview.31 (no preview.32 of it) | done (#176) |
| P2 | **Process inputs and outputs** (the owner, audit readiness 3): what a process receives and delivers as flows (what, one counterpart: party, vendor or process, the data carried, the applications), a process's purpose and legal basis, the page *Record of processing* (GDPR Art. 30) per process (D-90) | done (#180) |
| Q1 | **Manufacturers** (the owner, data quality for GLPI 4): devices, equipment and applications name their manufacturer from a list (not the vendors); the text kept as noted, a to-do until one is chosen; GLPI gets exactly those names (D-91) | done (#183) |
| Q2 | **Database engines** (the owner, data quality for GLPI 5): a data store names its engine from the frameworks of the new family *Database engine*, due at its end of support like a framework; a database without one a to-do; GLPI's instance version is the engine's name (D-92) | done (#184) |
| Q3 | **Vendor matching** (the owner, data quality for GLPI 6): nothing has the vendor text since D-43 and the reset, so no matching page; the vendor and provider as noted before are no longer read by pages, lists or the sync (D-93) | in review |
| C1 | **GLPI clean-up after a reset** (the owner: "clean up the old duplicates in glpi"): the workflow *GLPI clean-up*, a dry run by default; *trash* backs GLPI up, moves the items whose Atlas id no current item has to GLPI's trash, and gives an old Location or Group the Atlas id of its current twin; never purges, never an item made by hand (D-94) | in review |
| N1 | **Network zones and segments** (the owner, network 1): zones as a configurable list with a trust level; segments (a VLAN at a site or a cloud subnet) with VLAN id, subnet, gateway, site and zone; hosts, devices and equipment placed in segments, one IP address per host for documentation; to do: a host in no segment (D-95) | done (#187) |
| N2 | **Network links and the topology** (the owner, network 2): links from a port of a switch, router, firewall or load balancer to equipment, a host or a device, with ports, speed, access/trunk/routed and the VLANs carried, edge/uplink/partner, a redundant partner; the page *Topology* per site (what each hangs off, its partners, what hangs off it); to do: a trunk without VLANs, a link to or from something retired (D-96) | done (#188) |
| N2b | **The network in GLPI** (the owner, network 2b): segments as VLANs and IP networks, links as cables between the ends' items with a port on each end (speed, the VLANs tagged on a trunk) and the ports connected; the older API for what the newer can't, the Atlas id on the four types, the clean-up knows them (D-97) | done (#189) |
| C2 | **The clean-up counts each type** (the coordinating session): per GLPI type what the sync writes now, what GLPI holds, what is stale; the test site's Atlas has no zones, segments or links (only the seed has them) (D-98) | done (#190) |
| N3 | **The network plan** (the owner, network 3): derived from the interfaces, the hosts their ends run on and those hosts' and devices' segments and zones; a zone-to-zone matrix, the required flows (crossing zones first, into higher trust marked), what can't be placed; worked out in the web app (upstream 75) (D-99) | done (#191) |
| N4 | **Firewall rules** (the owner, network 4): recorded by hand on a firewall (from and to: any, outside, a zone or a segment; ports, action, purpose, the interfaces it serves, its review) and compared with the network plan; to do: any to any, serving nothing, a crossing without a rule, a rule no flow needs; due: the review (D-100) | done (#192) |
| N5 | **VPNs** (the owner, network 5): site-to-site tunnels (another gateway of ours or an external party, segments routed, encryption) and remote access (gateway, roles allowed, second factor, client) as assets with an owner, risks and a review; to do: no encryption, no second factor, no roles; due: the review (D-101) | done (#193) |
| N6 | **WAN links and routing** (the owner, network 6): WAN links per site (provider, kind, bandwidth, the router or firewall they end at, a redundant partner), the device routing each segment; the single points of failure (one WAN link, all links at one device, a device routing alone) on the topology and the overview; to do: a link or segment without its device (D-102) | in review |
| R0 | **Roles as the backbone of access** (the owner): a proposal with questions R-1 … R-9, each with a recommendation; what GLPI 12.0.3 offers tried first ([docs/roles.md](docs/roles.md)); decided "as recommended" (D-58) | done (#144) |
| R1 | **Roles: kind, owner and grants**: an operational role beside the management ones, its owner team (an active role without one a to-do), the applications it grants (*use*, *administer*) and the spaces (*enter alone*, *escorted*); the seed names owners and adds five operational roles (D-59) | done (#145) |
| R2 | **Roles as GLPI Groups** under a Group *Roles*, holding users, never items; never a Profile (D-60) | done (#146) |
| R3a | **A role's access review**: recorded on the role with the days to the next (365, or 182 for high protection), due on the Due list; a role never reviewed is due (D-61) | done (#147) |
| R3b | **How many hold a role in GLPI**: read back by the sync through the older API (count only, never names) and shown on the role's page (D-62). Left of D-58: filling a role Group from a directory group (R-8) waits until a directory exists; segregation of duties (R-9) later | done (#148) |
| R4 | **Roles kept apart** (segregation of duties, R-9): pairs of roles one person must not hold, with the reason, on both roles' pages; who holds both waits for its own decision. R-8 (role holders from the directory: Entra through Graph, LDAP as a fallback, or GLPI's own `ldap_group_dn`) waits for the owner's answers: AD synced to Entra, AD groups matching roles, who registers an Entra app (D-66) | in review (#153) |
| M1 | **Images from GHCR only** (the owner): the Docker Hub images CI, the tests and the test site pull, mirrored privately to `ghcr.io/clorat/mirror` with their digests; CI fills what is missing first, a weekly run refreshes, a check refuses Docker Hub images (D-63) | in review (#149) |
| GV0 | **Graph views, the design** (the owner: "useful, scrollable, zoomable … structured like blueprints … edges have information"): five views (process landscape, application and data flow, infrastructure dependency, network topology, network plan) as nodes with typed pins and edges with details, the interactions, the libraries measured (own renderer and layout vs `@xyflow/svelte`, `elkjs`, `@dagrejs/dagre`), thirteen options rendered on the seed at 1440 px, each view laid out for its own graph (the owner: "optimized for every graph"); questions G-1 … G-10, first which option per view ([docs/graph-views.md](docs/graph-views.md)); answered (D-103) | done (#197) |
| GV1 | **The graph canvas and the process landscape** (D-103, D-104): menu *Diagrams*, marked Prototype; swimlanes with flows as pins, one process in focus, the chain lit when an item is picked, *As list*; screenshots `docs/screenshots/diagram-*.png` | done (#199) |
| GV2 | **The network topology** (D-103, D-106): one site at a time in tiers from the outside in, every device a faceplate with its ports as pins, links with their speed and VLANs, the way to the outside lit when a device is picked | done (#201) |
| GV3 | **Application and data flow** (D-103, D-107): two tabs, the applications in their technical systems with each interface a pin on both ends, and one lane per data category; edges in the colour of their data | done (#202) |
| GV4 | **Infrastructure dependency** (D-103, D-108): top-down layers from the systems to the power supply, pins typed by need, partners framed, crowded layers folded, the whole stack lit when an item is picked | done (#203) |
| GV5 | **Network plan** (D-103, D-109): zones by trust, each segment's hosts as frames with what runs on them and what it belongs to, flows from component to component green with their rule or red without; upstream suggestion 86 written up from the five views | done (#204) |
| GV6 | **Only what is on screen, and edges meeting their pins** (the owner, D-110): 600 processes draw in 121 ms instead of 328; the pins sit at their edges' ends and the arrowheads stop at the pin | done (#205) |
| GV7 | **Edges like an underground map** (the owner, D-111): straight runs and rounded bends instead of curves in every view; edges that share a gap between rows or columns each get their own track, side by side | done (#206) |
| GV8 | **Network plan as the zone matrix** (the owner, D-112): the zones by trust as rows and columns, each cell counting the flows and those without a firewall rule, ▲ into higher trust; a cell opens its flows as the graph of its two zones with each host and what runs on it | done (#207) |
| GV9 | **More like an underground map** (the owner, D-113): bends cut at 45°, bolder lines with a gap where they cross, a pin several edges meet drawn as a pill they run into side by side, and an edge that would run behind the nodes of a row between its ends turned aside to a free corridor | done (#208) |
| GV10 | **Room for the bundles** (the owner, D-114): a gap between rows or columns that many edges share is widened until each track has its space and two to spare, everything beyond it moving along; a pin several edges meet is a white pill with a dot in each edge's colour, one edge keeps a round pin | done (#209) |
| GV11 | **Lines as the person sets them** (the owner, D-115): in every view a *Lines* panel colours the lines by their kind or by what they belong to (the frame they come from, with a legend), and draws each kind as drawn, solid, dashed or dotted; kept in the browser per view | done (#210) |
| GV12 | **Lines that don't cross below their card** (the owner, D-116): a server's needs and a switch's ports change places along their side to face where their lines go, and flows sharing a track keep the crossing-free order | done (#211) |
| GV13 | **Line shapes, and no lines over each other** (the owner, D-117): the *Lines* panel switches between the metro style, rounded bends and curves; edges turned aside share a corridor in the order of where they go, one whose target lies below runs straight into it, and corridors keep off each other and off other edges' lines | done (#212) |
| GV14 | **Nodes stay where the view lays them out** (the owner, D-118): no more dragging a node, no *Reset layout*, no positions kept in the browser; dragging a node pans like the background | in review |
| T1 | **Deploys moved to tarol-deploy**: the test site is a new VM at `*.dev.lorat.eu` (atlas, glpi), deployed by the private repository CLorat/tarol-deploy with Workbook beside it; `deploy/staging`, `deploy.yml`, `glpi-cleanup.yml` and CI's deploy job removed, CI still publishes the image (D-105) | done |
| H1 | **A health check that does not need sign-in** (D-119): the image's `HEALTHCHECK` and CI's wait ask Tarol's `/health/ready` (`AddOperations`, `MapTarolHealth`), anonymous, instead of `/api/me`, which is 401 with Entra ID on; the test site's deploy with Entra ID was unhealthy after 180 s. `HealthTests` (with and without Entra ID, fails once on purpose without `MapTarolHealth`); a CI step waits for the image to turn healthy with Entra ID configured | in review |
| H2 | **A sign-in page with Entra ID** (D-120; the owner: "where is the login oO? there seem no login button"): the redirect URI is always the site's root (`https://<host>/`), the page to come back to goes in the login's state; whatever does not end signed in shows *Sign in to Atlas* with Entra's refusal in plain words and *Sign in with Microsoft*; signed in, the header shows the name and *Sign out*; an expired sign-in (401) or an account without `viewer`/`editor` shows the sign-in page, not empty lists. Unit tests and an e2e against a fake Entra ID, each failing once on purpose | in review |
| TE1 | **Interfaces as a table** (the owner: "change some models in a table style manner … interfaces first", D-121): the design ([docs/table-editing.md](docs/table-editing.md)) and the interfaces edited in place, cell by cell as commands, refusals at cells, stale rows caught, paste from a spreadsheet; editors only; the owner answered T-1 … T-4 (yes to each) | in review |
| TE2 | **Interfaces: reconnect and retire in the table** (T-1, T-3, D-122): a command *Reconnect* for both ends, so *From* and *To* are editable; *Retire…* in the row's menu with a confirmation | in review |
| TE3 | **Applications as a table** (T-2, D-123): one table component over a spec per list; applications edited in place (name, version, manufacturer, hosts, frameworks, characteristics, owner), added as rows | in review |
| TE4 | **Data categories as a table** (T-2, D-124): name, personal data, special category and data subjects edited in place (*Rename*, *Classify*), added as rows; a yes-or-no column kind | in review |
| TE5 | **Firewall rules as a table, with paste** (T-2, D-125): name, action, from, to, ports, purpose and interfaces edited in place, a rule export pasted in as rules, removed from the row's menu; the list carries zones, segments, purpose and interfaces (version 2) | in review |
| TE6 | **Devices as a table** (the owner: "do hosts and devices as tables too", D-126): name, kind, manufacturer, model, where, segments and owner edited in place, added as rows; the list carries the segments (version 4) | in review |
| TE7 | **Hosts as a table** (the owner, D-127): name, type, operating system, runs on, where, provider, segments, IP address and owner edited in place, added as rows; the table reads a list of its own with segments and IP address (the Hosts list still fits 1440 px) | in review |
| 13 | **Tarol 0.8.0-beta.2**: the upgrade alone (`TarolVersion`, `@clorat/tarol`, the six `@clorat/tarol-*` packages, all one version again); the guard `later` renamed, the upcast blocks of older versions written again, the search index version counted in `tarol.lock.json` and raised once in the host, list skips that compare what the lists hold (D-128) | done (#224) |
| 13¹ | **No start without a database outside Development**: `AtlasStorage` on Tarol-Net's `UseNpgsqlOrInMemoryStore`; the read models, the history and the search index follow `UsesInMemoryStore`; in memory outside Development only with `Atlas:InMemory` (D-129) | in review (#225) |
| 13² | **Whole lists**: the 24 pages of Atlas's own read every list to its end with Tarol-Svelte's `all()` in place of one page of 200 rows, and show a notice when a list was cut at 5,000 rows (D-130) | in review |
| 13³ | **The GLPI sync's effect**: it loads its run first and does nothing once the run is over, stops without recording on a lost lease (Tarol-Net renews the lease now), and reads the lists with Tarol's `QueryRows` in place of a paging loop of its own (D-131) | in review |
| 13⁴ | **The change history on the detail pages**: every detail page shows its item's changes beside its fields (time, who, event, values before and after), with Tarol-Svelte's `ChangeHistory`; ids in values are named; offered to those the host lets read `/api/history` (D-132) | in review |
| 13⁵ | **The upstream suggestions checked against Tarol 0.8.0-beta.2**: each of the 72 tried or read again in the three frameworks; 53 open, 2 partly done, 17 done (28, 34, 37 and 64 newly so), three duplicates merged (72 into 38, 79 into 37, 83 into 61), 86 corrected (Tarol-Svelte has a `Graph`), three found on the way (97 … 99); a table of where each stands. Documents only | in review |
| 13⁶ | **Tarol 0.8.0-beta.4, the security release**: every pin, the refusals of text the store can't keep said in words, GLPI's text cleaned of U+0000 in the sync's notes, tests of what the host refuses (D-133) | in review |
| 13⁷ | **Tarol 0.8.0-beta.6**: every pin; on a phone the menu opens from a button in the header (Tarol-Svelte's `AppShell`), with an e2e test on a phone's screen (D-134) | in review |
| 13⁸ | **Roll-forward**: a nightly workflow opens the pull request to a newer Tarol release (D-135); its `regenerate` commands run on a copy from 0.8.0-beta.6 to beta.8 [verified], the workflow on GitHub [unverified] until its first run on `main` | in review |
| 13⁹ | **Tarol 0.8.0-beta.8**: every pin; the frameworks' code is that of beta.6, and the model and the typed client generate the same files | in review |
| 13¹⁰ | **The menu by what people look for**: 34 entries in six groups that fold, the other 42 pages as tabs, the whole menu in the model (D-136); every pin at Tarol 0.8.0-beta.9 | in review |
| 13¹¹ | **Tarol 0.8.0-beta.11 and Tarol Lens**: every pin (D-137); `npm run lens -- live .` shows Atlas beside its model with two editors, a viewer and a GLPI that answers what you choose, `npm run lens -- test .` plays the model's tests on the running host, in CI too (D-138) | in review |
| 13¹² | **Windows and tabs**: every page opens in a browser window of its own and leads the app from there (D-139); *Protection needs*, *Network plan* and *Risks* have tabs, in the address and with windows of their own (D-140); every pin at Tarol 0.8.0-beta.12 | in review |
| 13¹³ | **Tarol 0.8.0-beta.13**: every pin with Tarol Lens (D-141); the model and the typed client generate the same files | done (#234) |
| 13¹⁴ | **Screenshots out of Git**: CI takes them on every run and keeps them as the artifact `screenshots`; CI refuses a committed picture (D-142) | done (#235) |
| 13¹⁵ | **Old branches gone**: 175 old branches deleted here (D-143); a fresh clone is 227 MB instead of 1.8 GB | done (#236, #237) |
| 13¹⁶ | **The first cycle removed**: off the test site (D-144), then its files, links and mentions here (D-145) | done |
| 12 | **Import from an Excel workbook** (the owner, D-146): the page *Import* offers a workbook with a sheet per topic, checks a filled one in the browser against the model and what Atlas has, and takes it in as the editor's own commands ([docs/import.md](docs/import.md)) | in review |

### Step 12, import from an Excel workbook (D-146) [verified in Chromium; the workbook in Microsoft Excel unverified]

* `ui/src/lib/import`: the .xlsx read in the browser without a package, rows checked against the generated client's types and rules
  and against Atlas's lists, then sent as the model's commands. The model has one new screen, *Import* (Settings); the backend is
  unchanged. `tools/import-template` builds the empty workbook from the model (0.3 MB).
* The seed's organisation as a filled workbook into an empty Atlas: 563 rows, 772 commands, none refused, 2 s. All 105 lists then
  hold what the seeded Atlas holds, but for the old free text `vendor` of 20 items, which the workbook leaves out. The same
  workbook again: 562 rows already there. The organisation's own row was sent again then; since then it is left too (unit and e2e test).
* A workbook saved again by LibreOffice gives the same plan, and its formulas say what they should.
* 239 rows wrong on purpose: each is a problem, or the hint of the workbook's own check where only cells together are wrong.
* 24 unit tests, 3 e2e tests (axe clean). 21 deliberate breaks each failed a unit test.
* Open: a workbook saved by Microsoft Excel **[unverified]**.

### Step 13¹³, Tarol 0.8.0-beta.13 (D-141) [verified]

* Every pin, Tarol Lens and the roll-forward workflow. The model and the typed client generate the same files as with beta.12.
* A PostgreSQL database written by the version before is upgraded at the first start (store schema 9 to 10): the seed's 773 events, and
  all 109 reads without parameters give the same content.
* 560 server tests, 204 unit tests, 186 e2e tests; the lens plays 343 of the model's 376 tests, as before.

### Step 13¹², windows and tabs (D-139, D-140) [verified in Chromium with Tarol 0.8.0-beta.12; Firefox and Safari unverified]

* `App.svelte` passes `PageWindows` to `ScreenApp`: a button in the corner of every page. The diagrams' own links carry
  `data-t-stay`; `Canvas.svelte` and `EditTable.svelte` use the window they stand in.
* `PageTabs.svelte`: the parts of *Protection needs*, *Network plan* and *Risks* with their numbers of rows, the tab in the address.
* `e2e/windows.spec.ts` (6): a page in its window leads the app and comes back; a tab in the address, without reading anything
  again; a tab in its window stays there while its links lead the app; a tab of a page in a window goes into another one; a diagram fills its window and follows its size; a new row of an edit
  table has the focus there. `a11y.spec.ts`: tabs, a window and the place of the page, axe clean. Thirteen deliberate
  breaks, one per rule, each failed a test.
* The tests of assets, suppliers, risks, network plan, firewall and VPN find their tables in the tabs.
* Every pin is at Tarol 0.8.0-beta.12, the first release with `PageWindows`. The model and the typed client generate the same
  files as with beta.11.

### Step 13¹⁰, the menu (D-136) [verified with Tarol 0.8.0-beta.9]

* `model/screens.tarol` is ordered as the menu is; `ui/src/App.svelte` lost its hand-written entries. The backend's generated
  code is unchanged.
* `e2e/menu.spec.ts` (3): the groups fold and open; the tabs of *Processes*, axe clean; all 76 screens of the model open a page
  and are marked in the menu and in their tabs. It failed when a page's route was broken on purpose.
* The other e2e tests pass; those of the scope statements, the statement of applicability, the zone matrix and the phone's menu
  find their links at the new place.
* Every pin is at Tarol 0.8.0-beta.9, the first release that knows `navigation under` and `implemented in code`. The model and the
  typed client generate the same files as with the local builds; three pages of the `tarol-model` skill changed.
* The pictures in `docs/screenshots/` show the new menu.

### Step 13⁷, Tarol 0.8.0-beta.6 (D-134) [verified, except on the test site and a real phone]

* `Directory.Build.props`, `package.json`, `ui/package.json` and both lock files at 0.8.0-beta.6. `model:generate`: the same
  code, three pages of the `tarol-model` skill changed. `api:generate`: `/api/me` documents its 403 with `Auth.Subject`.
* A database of beta.4 (PostgreSQL 17, the seed: 773 events) under beta.6: sites, teams and the search answer the same rows,
  `deleted_streams` is there, `/health/tarol` is Healthy with nothing quarantined.
* `e2e/phone-menu.spec.ts` (2, a Pixel 7's screen): the page starts below one row and the menu leads to another page, axe clean;
  the search in the menu leads to its hit and is no wider than the phone. Each fails when broken on purpose (the page pushed
  down; the search box made wider).
* Seen on the way, not changed: a search hit of a kind without a text `search.type.…` (16 of the 48 searchable kinds have one)
  says "Something went wrong." where its kind belongs, on every screen size.
* Open: the test site after its next deploy, a real phone **[unverified]**.

### Step 13⁶, Tarol 0.8.0-beta.4 (D-133) [verified, except on the test site]

* `Directory.Build.props`, `package.json`, `ui/package.json` and both lock files at 0.8.0-beta.4 (beta.3 changed only
  Tarol-Svelte's outbox, which Atlas doesn't use). `model:generate` and `api:generate`: no change.
* Atlas was open to one of the closed findings: on beta.2 with PostgreSQL, a team named `tdp1.stuck` was accepted (201), and
  the teams list never showed it or the team formed after it; `Nul\u0000x` was a 500. The same database under beta.4: both
  teams are in the list, and search and history go on, without a rebuild; the table `projection_quarantine` is there and
  empty **[verified]** (the host of each version on one PostgreSQL 17 database). The schema stays at version 7 **[verified by
  reading]**.
* `net/Atlas.Tests/EndpointSecurityTests.cs` (5): a caller without a role is refused at every endpoint under `/api`, at an
  existing item for each of the 55 kinds the seed has (`/api/due` answers it, with nothing); a viewer is refused at every change; a refusal comes also with a
  reader's `ETag`; U+0000 and `tdp1.` are a 400 on the member, and the list goes on (PostgreSQL). `GlpiSyncEffectRunTests`
  (2 new): a run and an item GLPI answers with U+0000 end as failed and refused. `e2e/organisation.spec.ts` (1 new): both
  refusals in words at the field.
* Each fails when broken on purpose **[verified]**: the two text cases on beta.2 (201 and 500 instead of 400); a grant for
  the role `stranger` (the list, and with that check taken out the item by its id); a change granted to `viewer`; the note without the
  replacement (the run stays *Requested*, no link is recorded); the app without its two texts ("Something went wrong.").
* For whoever runs Atlas: upgrade soon. `/health/tarol`'s `tarol-dead-letters` ends with "0 quarantined projection streams"
  and is Degraded when there are any; nothing in the repository reads that text. Text of the old kind still in the store
  reads as text: `SELECT tenant, type, stream_id FROM tarol.events WHERE payload::text LIKE '%"tdp1.%'` finds it.
* Open: suggestions 100 and 101. The test site after its next deploy **[unverified]**.

### Step 13⁵, the upstream suggestions against Tarol 0.8.0-beta.2 [verified, as each entry says]

* [docs/upstream-suggestions.md](docs/upstream-suggestions.md) starts with a table of every number: which framework, open /
  partly done / done in which version / merged, and the id it has upstream where it has one. Below it the open ones per
  framework, then the done ones, then the merged numbers. Every open entry from before this refactor has a **Checked
  (2026-12-24)** line; 92 … 99 were written against 0.8.0-beta.2.
* How it was checked. Tarol-Language (35 open or partly done): for 26 the refused or broken form was written into a copy
  of Atlas's model, then `tarol check` and `tarol generate` of 0.8.0-beta.2 run on it, and `dotnet build` where the entry
  names a compiler error (27, 29, 30, 31, 38, 61 and 78 fail as written) **[verified]**; nine by reading (62 and 80 in
  Atlas's generated code, the others in the skill's `cannot-say.md` and findings reference and Tarol-Language's D-77)
  **[verified by reading]**. Tarol-Net and Tarol-Svelte: read in the code
  at 0.8.0-beta.2 **[verified by reading]**; 15 also by two starts of the host on a new PostgreSQL database, which logged
  no `12004` **[verified]** (a race: not proof that it is gone).
* Newly done upstream: 28 (a `route` outside the `routePrefix` is a warning, 0.8.0-beta.1), 34 (two entries on one route
  are refused in `check`, 0.8.0-beta.1), 37 with 79 (a test without a required list input is a diagnostic at the test,
  0.8.0-beta.2) and 64 (`then state` without a binding is refused in `check`, 0.8.0-beta.2) **[verified]**. Nothing in
  Atlas changes for them: the written routes, the tests' `<- []` and the bound links are what the checks ask for.
* Merged: 72 into 38, 79 into 37, 83 into 61; the numbers stay as pointers, since comments in the model and the generated
  code name them. Corrected: 86 said Tarol-Svelte has no graph component; it has `Graph` since 0.1.0-preview.13, and
  Atlas's canvas was built without looking at it. Which of the two is the product is the framework's to decide (86).
  49: the slot it asked for exists (`asides`, used for the history since D-132); print styles are still open.
* Found on the way: 97 (a search index built before the version was counted needs one step by hand, and a refused
  version is only logged; Tarol-Language's N-49), 98 (Tarol-Svelte's `ReferenceField`, `names` and `Findings` still read
  one page of 200 rows), 99 (the operations snapshot warns once on a first start: its first poll runs before the read-model
  tables exist; seen in one of two starts **[verified]**).
* 41 of the 55 open or partly done items have no id in a framework's own files. Filing them there is the next step and
  belongs to the frameworks' repositories; nothing was filed from here.
* Changed outside the documents: one stale comment in `ui/src/lib/Overview.svelte` (the to-dos read whole lists since
  D-130). No model, no generated file, no behaviour.
* `npm run model:verify`, `dotnet test` 553/553 (PostgreSQL and GLPI in containers), `pnpm api:verify`, `pnpm verify` and
  `pnpm e2e` (173 passed, 60 skipped) pass on it **[verified]**.
* Not in this step: undoing a workaround (none of the four newly done items leaves one in Atlas); linking the scope
  statement from the scope's page through `asides` (49); the graph decision (86).

### Step 13⁴, the change history on the detail pages (D-132) [verified, except with Entra ID]

* `ui/src/lib/History.svelte`: `changeHistory(requests.tarolAudit, () => [id], { limits: limits.tarolAudit })` and
  `<ChangeHistory>` under the heading *Change history*; `label` is `batchLabels` over the lists of the aggregates the
  shown ids refer to, read whole with `readAll`, each once and only when the history shows such an id.
* `ui/src/lib/history.ts` (pure): `historyReaders` / `mayReadHistory` (the host's policy `history`), `viewRequests` (the
  manifest's 59 views), `referencesOf` and `referencedIds` (which aggregate an id in a changed value belongs to),
  `rowNames`. `App.svelte` gives ScreenApp one `asides` entry per view; the aside shows the history once the roles may
  read it. (Review: the map itself depended on the roles, and ScreenDetail takes its aside once, so a page opened by its
  address, before `/api/me` answered, had no history; the e2e test now reloads the page. Suggestion 96, point 5.)
* `net/Atlas.Host/Program.cs`: comments only (the stale "not in the OpenAPI document" at `MapAudit`; the policy names
  the app's `historyReaders`). No model change, no generated file changed.
* Tests: `history.test.ts` (6) and `e2e/history.spec.ts` (2: a viewer on a seeded host, ids named, axe clean; an editor's
  rename of the test's own characteristic joins the list). Each fails once on purpose (the role check always true, lists
  taken as views, references from the view only, a record's keys not looked up, an empty name kept; in the app: no
  names looked up, no `asides`) and passes restored **[verified]**. Four older e2e checks (`steering`, `assets`,
  `business`) name the fields part of the page now: the history shows the same values, and they failed on and off.
* `pnpm verify` (204 unit tests), `pnpm e2e` (173 passed, 60 skipped, three runs), `dotnet test` 553/553 **[verified]**.
  The page run and looked at: `docs/screenshots/history.png` (1440 px) and at 700 px, where the history is below the
  fields **[verified]**. With Entra ID (the person's name on their own changes) **[unverified]**: no directory here.
* Changed for users: a detail page is two columns on a wide screen; a wide related list scrolls sideways sooner.
* Not in this step: names for other people's changes (a users directory is the owner's decision, D-132); a history by
  default from the model and ScreenApp (upstream suggestion 96); the other screenshots of detail pages in
  `docs/screenshots/` are from before the history.

### Step 13³, the GLPI sync's effect (D-131) [verified, except on the test site]

* `net/Atlas.Host/Glpi/GlpiSyncEffect.cs`: the run is loaded first (`IAggregateReader`); one that is not *Requested* any
  more is left alone, GLPI is not asked. The lists are read through `QueryRows.Rows<TRow>()` (`GlpiSyncEffect.Rows`); the
  loop over `ListQuery.After` is gone. `GlpiCleanup` reads through the same.
* The lease: nothing to set in Atlas. Tarol-Net 0.8.0-beta.2 extends the running row's lease and cancels the effect's
  token when it is lost; the effect passed the token on everywhere already, and a test now holds it to that.
* `net/Atlas.Tests/GlpiSyncEffectRunTests.cs` (3, no Docker): a second call for a finished run; a lease lost during GLPI's
  first write, and the next call; a list of 205 rows. Each fails once with the code broken on purpose (the check dropped,
  the sync given no token, the first page only) and passes restored **[verified]**.
* `dotnet test` 553/553 (with GLPI and PostgreSQL in containers), `model:verify`, `pnpm api:verify`, `pnpm verify` and
  `pnpm e2e` (171 passed, 59 skipped) pass **[verified]**. A sync on the test site that outlives a minute **[unverified]**: its
  duration there is not measured.
* Changed behaviour: a list the store refuses to read is retried by the worker, no longer recorded as a failed run.
* Not in this step: waiting for the projections before the lists are read (an effect is not told its event's position,
  upstream suggestion 95); a lease per effect.

### Step 13², whole lists (D-130) [verified]

* `ui/src/lib/*.svelte` (24 pages): 197 reads `query<Page<Row>>(() => requests.x({ limit: 200 }))` are
  `all<Row>(() => requests.x())`; `x.value?.items ?? []` is `x.items`, "read" is `x.ready`. No `limit: 200` is left in the
  hand-written app. The pure modules and their unit tests are untouched.
* `Incomplete.svelte`: the notice (`role="note"`, the text `list.incomplete`) when one of a page's lists is `truncated`;
  on all 24 pages (the six tables through `table/TablePage.svelte`, whose `reads` are whole lists now).
* `ui/e2e/whole-lists.spec.ts` (3), on the real host **[verified]**: a regime of the test's own with 230 clauses (the
  Clauses list's first page is then 200 rows with a `next`) reads "230 clauses apply …" on the statement of applicability,
  with no notice; and a Clauses list faked as never ending shows the notice, which passes axe. Both fail on the code before
  this step (the count stays short of 230; there is no notice) and pass on it. A third (the review's): the start page's
  `hostDependencies` read was in none of its `lists`, so it was neither waited for nor reported; it is now, and the test
  (that list faked as never ending) fails without it. The file runs last by its name, so the
  seed's lists stay as the other specs expect them.
* `pnpm verify` and the whole `pnpm e2e` pass; the notice looked at in a screenshot **[verified]**. The notice at a real
  list of more than 5,000 rows **[unverified]**: the fake stands for it.
* What the reads cost: as many requests as before while a list has at most 200 rows; one more per further 200.
* Not in this step: Tarol-Svelte's own components and the generated screens (they page as before); a combiner for several
  reads' states (upstream suggestion 94); the e2e helpers' own `?limit=200` reads of seed lists.

### Step 13¹, the storage switch (D-129) [verified, except on the test site]

* `net/Atlas.Host/AtlasStorage.cs`: `UseAtlasStore(connectionString, environment, allowInMemory)` calls Tarol-Net's
  `UseNpgsqlOrInMemoryStore` (`setting: "ConnectionStrings:Atlas"`); the read models and `UseAtlasIndexes()` (history,
  search) follow `TarolBuilder.UsesInMemoryStore`. The hand-written `IsNullOrEmpty(connectionString)` switch is gone.
* `Program.cs`: in memory outside Development only with `Atlas:InMemory`, or for the `openapi` command; `glpi-cleanup` is
  not excepted.
* Who starts the host, and how each still does: `pnpm e2e` and the README's `dotnet run` in Development (in memory, nothing
  to set); `pnpm api:generate` through the `openapi` exception; `deploy/atlas/compose.yml` with its connection string
  (unchanged); CI's Entra ID health check on the bare image with `-e Atlas__InMemory=true`; `HealthTests` and
  `SearchVersionTests` (Production) with the setting; the tests that wire `AtlasStorage` themselves as Development.
* `StorageSwitchTests` (5): Production and Staging without a connection string refuse to start and name the setting and the
  environment; Development, and Production with `Atlas:InMemory`, run in memory; the read models, the history and the search
  index are registered from their Npgsql packages with a connection string and not without. Broken on purpose, each fails
  and passes restored **[verified]**: `allowInMemory: true` passed always (both refusals fail); the history and search, then
  the read models, left in memory beside a PostgreSQL store (the follow test fails).
* By hand **[verified]**: the built host in Production without a connection string exits with "No connection string for the
  store (ConnectionStrings:Atlas) in the environment 'Production'", also for `glpi-cleanup dry-run`; with
  `Atlas__InMemory=true` it starts, `/health/ready` is 200, `/health/tarol` is Degraded (`tarol-store`), warning 8020 is logged.
* CI has a new step, "Without a connection string the image refuses to start". The image is built in CI only; that step
  and the changed Entra ID step passed there **[verified]** (the job "container image" on #225). The test site (CLorat/tarol-deploy's stack)
  **[unverified]**: its compose must set `ConnectionStrings__Atlas` as `deploy/atlas/compose.yml` does; if it didn't, the
  next deploy would stop at start instead of running on an empty store.
* The refusal's text offers `allowInMemory: true`, a C# argument, not Atlas's setting: upstream suggestion 93.

### Step 13, Tarol 0.8.0-beta.2 (D-128) [verified, except on the test site]

* `Directory.Build.props`, `package.json`, `ui/package.json` and both lock files at 0.8.0-beta.2.
* `model/vendor.tarol`: the guard `later` is `laterEnd` (a keyword now, upstream suggestion 92). `model/business.tarol`,
  `party.tarol`, `policy.tarol`, `space.tarol`, `technical-system.tarol`: 16 `upcast from` blocks of older versions, from
  the history (`git log -p -- model`), which `tarol check` asks for now. `model/tests.tarol`: 11 tests, each reads a
  version 1 payload through every block.
* Generated: 16 more upcasters, `Atlas.Search.cs` with `Version` (the lock's `search`, version 1), ten skips with
  `SequenceEqual`, the `tarol-model` skill of this version. `ui/openapi.json` and `ui/src/lib/api.ts` regenerated: no change.
* `net/Atlas.Host`: `AddSearch(s => s.AddAtlas().Version += AtlasStorage.SearchIndexesBeforeTheCount)`, the one step by
  hand; `SearchVersionTests` holds it.
* `npm run model:verify`, `dotnet build` (0 warnings) and `dotnet test` (PostgreSQL and GLPI in containers), `pnpm api:verify`,
  `pnpm verify`, `pnpm e2e` **[verified]**. Broken on purpose, each fails and passes restored **[verified]**: the host
  without the `+= 1` (`SearchVersionTests`), `upcast from 2 { kind <- "Supporting" … }` (`AProcessDefinedFirstIsValueCreating`).
* What changes for whoever runs Atlas, from Tarol-Net's changelog **[verified by reading]**: the PostgreSQL schema goes to
  version 7 at start (the table `seeds`, additive); a seed that stopped half-way refuses the next start; a caller without a
  grant gets 403 before the request is read; `/health/tarol` has the entry `tarol-store`, Degraded on the in-memory store
  outside Development (readiness unchanged). The test site after its next deploy (schema 7, the new search index)
  **[unverified]**.
* Not in this step: `UseNpgsqlOrInMemoryStore` in `AtlasStorage` (step 13¹), whole lists with `all()` (step 13²), the GLPI sync's check that its run
  is still requested (step 13³), and re-testing the open upstream suggestions against this version (step 13⁵).

### Step 1, what it gives [verified]

* `npm run model:check` clean; `npm run model:verify` reports no difference.
* `dotnet test --solution net/Atlas.slnx`: 13 tests (8 from the model, 5 sign-in). The guard "a team that owns open sites
  stays" fails once on purpose when the generated check is inverted (`ATeamWithOpenSitesStays`), and passes again restored.
* `pnpm verify` in `ui/`: format, lint, typecheck, 3 unit tests, build; the main chunk is 30 kB, the framework chunk 166 kB
  (minified). The 500 kB budget fails a build when lowered on purpose (`CHUNK_BUDGET=100000 pnpm build`).
* `pnpm e2e`: 9 tests on the seeded host (overview, lists, a team page, the disband refusal, a new site with its owner, the
  search, axe on four pages).
* Screenshots: `SCREENSHOTS=1 pnpm e2e screenshots` (since D-142 in `ui/test-results/screenshots`, no longer committed).

### Step 2, what it gives [verified]

* The model: `BusinessArea`, `BusinessProcess`, `Issue` (`model/business.tarol`, `model/issue.tarol`); screens Business areas
  (tabs core / supporting / management), Processes (tab value-creating), Issues (tabs open / external / internal); team and
  site pages show their areas, processes and issues. The seed adds 8 areas, 14 processes and 6 issues.
* `dotnet test --solution net/Atlas.slnx`: 20 tests. "An area with active processes stays" fails once on purpose when the
  generated check is inverted (`AnAreaWithActiveProcessesStays`), and passes again restored.
* `pnpm verify`: 6 unit tests. The two new to-do rules (issues due for review, core areas without processes) each fail once
  on purpose when their condition is changed, and pass again restored. Main chunk 61 kB, framework 166 kB (minified).
* `pnpm e2e`: 15 tests; new: the overview's business figures and to-dos, the process landscape, the value-creating tab, the
  retire refusal, a new issue without a review date as a to-do, axe on the landscape.
* Screenshots: overview, landscape, business areas, processes, issues added.
* The audit history (`/api/history`) covers the three new aggregates.

### Step 3, what it gives [verified]

* The model: `InterestedParty` and `Requirement` (`model/party.tarol`); screens Interested parties (tabs active / customers /
  authorities) and Requirements (tabs addressed by the ISMS / laws / contracts), in a new menu group *Context*; business area,
  site and team pages list the requirements that apply to them or that they meet. The seed adds 10 parties and 11
  requirements.
* `dotnet test --solution net/Atlas.slnx`: 24 tests. "A party with requirements in force stays" fails once on purpose when the
  generated check is inverted (`APartyWithRequirementsInForceStays`), and passes again restored.
* `pnpm verify`: 9 unit tests. The two new to-do rules (parties without requirements, addressed requirements that apply
  nowhere) each fail once on purpose when their condition is changed, and pass again restored. Main chunk 80 kB, framework
  166 kB (minified).
* `pnpm e2e`: 21 tests; new: the overview's context figures and to-dos, a party with its requirements, the ISMS tab, a
  business area's requirements, the refusal to drop a party with requirements, axe on the requirements list and a requirement.
* Screenshots: interested parties and requirements added; the overview renewed.

### Step 4, what it gives [verified]

* The model: `Scope` (`model/scope.tarol`) with business areas and sites in scope, left-out areas and sites with reasons,
  interfaces and dependencies; screen Scopes in the Context menu; business area, site and team pages list their scopes. The
  seed sets two: *ISMS Nordwind* (ISO/IEC 27001; Facility undecided on purpose) and *GDP warehousing and transport*.
* `dotnet test --solution net/Atlas.slnx`: 29 tests. "A left-out area is not taken in" fails once on purpose when the generated
  check is inverted (`ALeftOutAreaIsNotTakenIn`, and `AnAreaInScopeIsNotLeftOut` whose setup it blocks), and passes restored.
* `pnpm verify`: 13 unit tests. The undecided rule and the rule "an ISMS takes in only addressed requirements" each fail once
  on purpose, and pass restored. Main chunk 105 kB, framework 166 kB (minified).
* `pnpm e2e`: 27 tests; new: the overview's scope figure and undecided to-do, the statement (in, out with reasons,
  undecided, interfaces, requirements taken in), a GDP scope's requirements, the print layout, the refusal to leave out an
  area in scope, axe on the statement.
* Screenshots: scopes and the scope statement added.

### Step 5, what it gives [verified]

* The model: `Policy` and `ManagementRole` (`model/policy.tarol`) and the due rule `policy-review-due`; screens Policies (tabs in
  force / drafts) and Roles in a new menu group *Leadership*; the **Due** page (`/api/due`). The seed adds 5 policies (the
  information security policy due, one draft) and 5 roles (the data protection officer vacant).
* `dotnet test --solution net/Atlas.slnx`: 36 tests, among them the due rule at fixed days (due the day after approval + 365,
  not after a review, never for a draft). It fails once on purpose when the generated due day is moved by 30 days, and passes
  restored.
* `pnpm verify`: 16 unit tests; the rule "a role nobody fills" fails once on purpose. Main chunk 125 kB, framework 166 kB.
* `pnpm e2e`: 33 tests; new: the overview's leadership figures and to-dos, the Due list, a role's holder and deputy, the refusal
  to approve ahead, a recorded review ending what is due, axe on the Due list and the policies. The tests name the due policy
  rather than count, so they hold when the seed's other policies fall due later.
* Screenshots: due, policies and roles added.

### Step 5′, the owner's correction (D-14) [verified]

* Scopes are integrated: no standard on a scope; the seed's two scopes (ISMS, GDP) become one, *Nordwind Logistik*. ISO/IEC
  27001 and ISO 9001 are seeded as requirements (source standard) beside GDP and the laws; the Requirements page has a
  *Standards* tab. The scope statement names the standards at the top and groups the requirements it takes in by source.
* Policies and roles link to the requirements they answer, not to scopes; a requirement's page lists its policies and roles.
* Stored events upcast to version 2 (scope set/changed, policy drafted/changed, role established/changed); 3 tests read
  version 1 payloads, and the policy one fails without its upcaster. 39 .NET tests.
* `pnpm verify`: 16 unit tests; the statement rule fails once on purpose when it takes in requirements the management system
  doesn't address. `pnpm e2e`: 34 tests; new: the standards at the top of the statement and grouped by source, the Standards
  tab, a requirement's policies and roles. Screenshots updated.

### Step 5b, persistence and the image (D-15) [verified]

* `ConnectionStrings:Atlas` keeps the data in PostgreSQL (store, read models, history, search; `AtlasStorage`); without it
  the host stays in memory. The seed goes into an empty store only, before the host listens.
* `dotnet test`: 41 tests; `StorageTests` (PostgreSQL in a container) seed an empty store, then a second start on the same
  database finds data and loads nothing. With the emptiness check broken on purpose the second start loads the seed again,
  and the test fails; restored, it passes.
* By hand on PostgreSQL 17: 107 events after the seed, the same 107 after a restart, the log "The store holds data; the seed
  … is not loaded". The image's runtime stage with `deploy/atlas/compose.yml`: healthy, the app at `/`, an issue entered
  before `docker compose down` is there after `up`. The full image (with GitHub Packages) is built in CI only.
* A first start on an empty database logs one retried `fail` from the audit host (Tarol-Net 15).

### Step 5c, the test site (D-16) [verified locally; the VM unverified]

* CI on a push to `main`: the image the `container image` job tested is published as `sha-<commit>` and `main`, then
  `deploy.yml` deploys it (`deploy/staging`, `deploy/README.md`). YAML parses; the jobs run only after the merge.
* `deploy.sh` on Docker here (GHCR login and pull stubbed, Caddy replaced by a placeholder, since Docker Hub refused the
  image): the first deploy makes `.db-password` (0600), seeds 107 events and waits until Atlas is healthy; the second dumps
  the database first (`pg_restore -l` lists 31 tables of data) and finds 107 before and after. Without `.db-password` but
  with the volume it stops with the message. With the event count raised on purpose before the upgrade it fails ("the store
  lost events: 108 before, 107 after").
* `check.sh` against a stand-in for Caddy (host names, basic auth, the redirect) passes; with a 301 instead of the 308 it
  fails.
* Caddy's own routing with real certificates, and the VM, are [unverified] until the first deploy.
* Later, for the owner's "reset it" after step 6′: *Deploy* run by hand with **reset** dumps the database, removes its volume
  and starts on the seed. `deploy/staging/deploy.test.sh` (fake docker, in CI) checks that only `--reset` removes the volume,
  only after the dump, never when the dump fails or the database isn't running, and that `.db-password` stays; it fails when
  the guard is removed or the reset is always on [verified]. That a push deploy logs "reset: false" is [unverified] until the
  next merge.

### Step 6′, regimes (D-17) [verified]

* `npx tarol check .` clean; `dotnet test`: 49 tests, among them 5 new model tests (an owner team that is active, unique
  names, a clause only under a followed regime, a process's regimes) and 3 upcasts (process defined, requirement recorded
  and changed before regimes). With the clause guard inverted on purpose, its two tests fail; restored, they pass.
* `pnpm verify`: 17 unit tests; the statement's regimes rule fails when retired processes are counted on purpose, and passes
  restored. `pnpm e2e`: 36 tests, among them a regime with its clauses (K1), the processes under it and who asks for it; a
  process's regimes; the statement's 10 regimes with their processes (the laws among them: GDPR, ADR, driving times, NIS2, Arbeitsschutzgesetz).
* Screenshots updated; new: `regimes.png`, `regime.png`, `clauses.png`. Clauses sort as text (10.1 before 4.1;
  Tarol-Net 16). An optional reference set to `null` in a model test doesn't build (Tarol-Language 30).

### Step K2, objectives, management reviews, communication (D-18) [verified]

* `npx tarol check .` clean; `dotnet test`: 58 tests, among them 9 new model tests (an active owner and chair, an open
  objective due after its day and not before, an evaluated objective neither due nor changeable, a review not held ahead,
  a planned review due after its day, a held one not). With the objective rule changed from `<` to `<=` on purpose,
  `AnOpenObjectiveIsDueAfterItsDay` fails; restored, it passes.
* `pnpm verify`: 17 unit tests (the Due list maps the new items to their pages). `pnpm e2e`: 42 tests, among them 6 new
  (`steering.spec.ts`): the lists, the overdue objective in Due and gone once it is evaluated (that check fails when flipped
  on purpose), a review held, the matrix with the 72 hours.
* Screenshots updated; new: `objectives.png`, `management-reviews.png`, `communication.png`. A field named `result`
  doesn't build (Tarol-Language 31), so it is `outcome`.

### Step 6″, business domains (D-19) [verified]

* `npx tarol check .` clean; `dotnet test`: 65 tests, among them 4 new model tests (a unique domain name, a process supports
  a domain when defined and keeps one, a process is classified on its own) and 5 upcasts (area established and changed with
  a kind, process defined before domains, policy drafted and changed before areas). With the domain guard made always true
  on purpose, `AProcessSupportsADomain` and `AProcessKeepsADomain` fail; restored, they pass.
* `pnpm verify`: 17 unit tests; the landscape puts value-creating processes in one pillar per domain, the to-do "a domain
  without a value-creating process" fails when retired processes are counted on purpose, and passes restored. `pnpm e2e`:
  44 tests, among them the landscape's pillars, the process kinds, a domain's areas and processes, the site security policy
  on its areas.
* Screenshots updated; new: `business-domains.png`. Only the version before an event is upcast (Tarol-Language 32); an enum
  member is written as a string in an upcast (Tarol-Language 33).

### Step 7′, spaces and needs (D-20) [verified]

* `npx tarol check .` clean; `dotnet test`: 74 tests, among them 2 upcasts (a site opened or changed with a kind) and 7 new model tests (a space is at an open site, a space
  inside is at its parent's site, a space name is unique at its site, no space inside a retired space, a need is of an
  active space, a process needs a space once, a space divided into active spaces stays). With the parent guard and the
  retire guard broken on purpose (in the model and in the generated check), `ASpaceInsideARetiredSpaceIsRefused` and
  `ASpaceDividedIntoActiveSpacesStays` fail; restored (`tarol generate --force`), they pass and `model:verify` reports no
  difference.
* `pnpm verify`: 17 unit tests; "open sites by category" fails when closed sites are counted on purpose, and passes
  restored. `pnpm e2e`: 49 tests, among them a site divided into spaces and a hall into cold stores, the restricted and
  high-security tabs, a process's needs and a space's processes, a new space type, the refusal to retire a hall with active
  spaces inside.
* Screenshots updated; new: `spaces.png`, `needs.png`, `site-categories.png`, `space-types.png`. Two creating commands on
  one route pass `check` (Tarol-Language 34); the Spaces list can't copy its parent's name (Tarol-Language 35).

### Step 7″, technical systems and protection needs (D-21) [verified]

* `npx tarol check .` clean; `dotnet test`: 82 tests, among them 6 new model tests (a process sets its protection needs, a
  system of a type in use, a unique system name, a process needs a system once, only a system in use is needed, a system a process needs stays) and 3
  upcasts (a process defined before protection needs, a space added and changed with a level). With the retire guard and
  the type guard broken on purpose in the generated code, their tests fail; restored, they pass.
* `pnpm verify`: 20 unit tests; with "the highest" turned into "the lowest" on purpose, 2 of the 3 protection tests fail;
  restored, they pass. `pnpm e2e`: 52 tests, among them the spaces' and systems' earned protection (the hall through the
  cage, the refrigeration through the cold chain), the system types, the refusal to retire a system a process needs.
* Screenshots updated; new: `technical-systems.png`, `system-needs.png`, `system-types.png`, `protection-needs.png`. The highest value can't be rolled
  up in a list (Tarol-Language 36), so the web app computes it.

### Step 7‴, requirements on assets (D-22) [verified]

* `npx tarol check .` clean; `dotnet test`: 83 tests, among them a new model test (a requirement applies to a system type
  and a space type) and 2 upcasts (a requirement recorded and changed before assets applies to none).
* `pnpm verify`: 21 unit tests; with the asset rule taken out of the scope statement and the to-do counting only areas and
  sites, on purpose, the two tests on them fail; restored, they pass. `pnpm e2e`: 53 tests, among them the requirements on a
  system type, a system, a space and a space type, the scope statement taking in the F-gas leak checks through the
  refrigeration its cold chain needs, and the to-do no longer asking where they apply.
* Screenshots updated; new: `system-type.png`. A test missing a list input passes `check` and breaks `generate`
  (Tarol-Language 37); a boolean in `then emits` generates a test xUnit refuses (Tarol-Language 38).

### Step 7⁗, protection needs on the needs (D-23) [verified]

* `npx tarol check .` clean; `dotnet test`: 90 tests, among them 3 new model tests (a system need sets C/I/A, a process
  needs a kind of space once, only a kind in use) and 6 upcasts (process defined without its ratings, protection set
  reading as nothing, space and system needs recorded and changed before their ratings). With the type guard and the
  uniqueness broken on purpose in the generated code, their tests fail; restored, they pass.
* `pnpm verify`: 22 unit tests; with a need of a kind of space raising spaces at every site, and with the first need
  winning instead of the highest, on purpose, one test each fails; restored, they pass. `pnpm e2e`: 53 tests, among them
  the cold stores earning *restricted* from the cold chain's need of a cold room, the yards from site operations, the
  TMS's C/I/A from its needs.
* Screenshots updated; new: `space-type-needs.png`.

### Step 7⁵, issues and people taken out (D-24) [verified]

* `npx tarol check .` clean; `dotnet test`: 91 tests, among them 9 upcasts (a team, policy and review that named a person
  read without them, attendees as no roles, an area's head dropped, and every issue, person, members and filled-role event
  still read). With the approver and chair guards broken on purpose in the generated code, their tests fail; restored,
  they pass.
* `pnpm verify`: 21 unit tests. `pnpm e2e`: 52 tests, among them 12 roles, top management leading Management, approving
  the policies and chairing the review, the search finding a role and the teams it leads, no issue or people figure.
* Screenshots updated; `issues.png` and `people.png` removed. An aggregate can't be retired (Tarol-Language 39), so
  `model/removed.tarol` keeps their events as empty shells.

### Step 7⁶, subdomains (D-25) [verified]

* `npx tarol check .` clean; `dotnet test`: 97 tests, among them 5 new model tests (a subdomain is part of its domain, is
  divided no further, needs an active domain; a domain with active subdomains stays, one whose subdomains are retired goes)
  and an upcast (a domain defined before subdomains is top-level). With the top-level and the retire guard broken on purpose
  in the generated code, their tests fail; restored, they pass.
* `pnpm verify`: 23 unit tests; with the subdomains taken out of the to-do's count and with subdomains made pillars of their
  own, on purpose, one test each fails; restored, they pass. `pnpm e2e`: 53 tests, among them the pillars with their
  subdomains, the domain page's subdomains and the refusal to retire Transport.
* Screenshots updated (`landscape.png`, `business-domains.png`).

### Step 7⁷, parts of technical systems (D-26) [verified]

* `npx tarol check .` clean; `dotnet test`: 101 tests, among them 3 new model tests (a part is part of its whole, has parts
  of its own, a part of a retired system is refused) and an upcast (a system added before parts is a whole). With the
  whole-in-use guard broken on purpose in the generated code, its test fails; restored, it passes. A second list guard on
  retiring is refused by `tarol check` (Tarol-Language 40).
* `pnpm verify`: 25 unit tests; with the parts left out of the rollup, with a part nothing needs counted as a to-do, and with
  retired parts listed as orphans, on purpose, one test each fails; restored, they pass. `pnpm e2e`: 54 tests, among them
  the refrigeration's parts and telematics earning very high integrity through the on-board units.
* Screenshots updated (`technical-systems.png`, `protection-needs.png` and the pages that list systems).

### Step 7⁸, components and interfaces (D-27) [verified]

* `npx tarol check .` clean; `dotnet test`: 108 tests, among them 7 new model tests (a device is part of its system, a
  component of a retired system is refused, an interface connects an application to its data store, comes from exactly one
  component, goes to exactly one, connects two different ones, carries some data). With each of the five guards broken on
  purpose in the generated code, its test fails; restored, they pass. A guard against retiring a component an interface
  still connects is refused by `tarol check` (Tarol-Language 40); an interface's end names one aggregate (Tarol-Language 41).
* `pnpm verify`: 26 unit tests; with only the sending side checked on purpose, the to-do for interfaces to retired
  components fails; restored, it passes. `pnpm e2e`: 55 tests, among them the TMS holding *TMS core* and *TMS database*,
  the pallet scale's interface to the WMS with protocol, ports and data, and the data category *Weights* carried by it.
* Seed: 7 data categories, 6 devices, 5 applications, 5 data stores, 11 interfaces. Screenshots: `devices.png`,
  `applications.png`, `data-stores.png`, `interfaces.png`, `data-categories.png` new; the others show the new menu entries.

### Step 7⁹, hosts (D-28) [verified]

* `npx tarol check .` clean; `dotnet test`: 120 tests, among them 12 new model tests (a virtual machine on a physical host,
  its move, the kinds' placement rules, an application on two hosts, a host due before and after its operating system's end
  of support, a retired host not due). With each of the six placement guards and the two due rules broken on purpose in
  the generated code, its test fails; restored, they pass.
* `pnpm verify`: 30 unit tests; with the hosts on a host left out of its protection, with a part's whole not covering it,
  and with virtual machines on a retired host not listed, on purpose, one test each fails; restored, they pass. `pnpm e2e`:
  56 tests, among them tms-app-01 on ham-esx-01 running TMS core, the physical host's protection through its virtual
  machines, and mon-01 due on Windows Server 2012 R2.
* Seed: 6 operating systems, 11 hosts (two physical in the Hamburg server room, eight virtual machines, an AWS container
  platform, a cloud instance); every application and all data stores but the proof-of-delivery archive run on hosts.
  Screenshots: `hosts.png`, `operating-systems.png` new; `protection-needs.png`, `due.png` and the menu updated.

### Step 7¹⁰, protection in the lists (D-29) [verified]

* Tarol 0.1.0-preview.26 (`TarolVersion`, `@clorat/tarol`, the `@clorat/tarol-*` packages). `npx tarol check .` clean;
  `dotnet test`: 123 tests, among them `ProtectionRollupTests` (3) on the seeded company in memory plus needs that are lower
  or dropped. With `[Min]` instead of `[Max]`, and without the `where`, in the generated Spaces and TechnicalSystems rows on
  purpose, they fail; restored, they pass.
* `pnpm verify`: 30 unit tests; with the list's level ignored on purpose, for spaces and for systems, the protection tests
  fail; restored, they pass. `pnpm e2e`: 56 tests; the Protection needs page shows what it showed before.
* Screenshots: `spaces.png` and `technical-systems.png` show the new columns and filters.

### Step 7¹¹, the technical systems list fits at 1440 px (D-30) [verified]

* At 1440 px the list's table was 1277 px wide in a 1180 px frame: Tarol-Svelte's table scrolls sideways, so *Availability
  needed* was cut off at the right. Headed *Confidentiality*, *Integrity* and *Availability*, the table is 1180 px wide.
  Tarol-Svelte has no way to hide a less important column or let a header break (upstream suggestion 50).
* `pnpm e2e`: 57 tests. The new one, "the technical systems list shows every column at 1440 px without scrolling
  sideways", fails with the old labels put back in the generated messages (1277 > 1180) and passes restored. German labels
  shortened alike **[unverified]** (the e2e tests run in English).
* Screenshot: `technical-systems.png`.

### Step 7¹², to-dos in the model (D-31)

* The model: 11 `info` findings (`team-without-lead`, `party-without-requirements`, `requirement-applies-nowhere`,
  `part-of-retired-system`, `host-on-retired-host`, six `interface-*-retired-*`), Requirements list version 4. `npm run
  model:check` clean, `npm run model:verify` reports no difference **[verified]**.
* `dotnet test --solution net/Atlas.slnx`: 132 passed; the 2 `StorageTests` need Docker (PostgreSQL in a container), which
  this session's container lacks, so they failed here with "Failed to connect to Docker endpoint" **[verified]**; CI runs
  them **[unverified]**. 11 new model tests; with each finding's generated condition inverted on purpose (and the party's
  reverse question turned round), its tests fail; restored, they pass **[verified]**.
* `pnpm verify`: 29 unit tests (the interface, part, team, party and requirement rules and their tests are gone from the app;
  3 new on the due/to-do split, which fail when `team-without-lead` is sorted as due on purpose) **[verified]**.
  `pnpm e2e`: 58 tests; the new one, "the server's to-dos open their item and stay off the Due list", fails when the Due
  list asks for every code on purpose, and passes restored **[verified]**.
* Screenshots: `overview-todo.png` (new: the whole to-do list, the server's to-dos among the app's); the others unchanged.
* Found on the way: a finding code over 32 characters and `count(list) == 0` in a finding pass `tarol check` but don't build
  (upstream suggestions 51, 52); three to-dos stay in the app until a finding can say them (53).

### Step 8, Tarol 0.1.0-preview.27

* `TarolVersion`, `@clorat/tarol` and the five `@clorat/tarol-*` packages at 0.1.0-preview.27, the lockfiles with them.
  `npx tarol check .` clean; `npx tarol generate .` changes only the tarol-model skill (the new constructs) and the model
  tests, where an empty list in `then emits` is now `Assert.Empty(…)` (Tarol-Language's *Changed*); `net/Atlas` and the UI
  manifest are unchanged **[verified]**.
* `pnpm api:generate`: the OpenAPI document and `api.ts` gain the lists' `facets` parameter and answer (Tarol-Net §28,
  additive); nothing else changes **[verified]**.
* `dotnet build net/Atlas.slnx -c Release`: no warning. `dotnet test`: 132 passed; the 2 `StorageTests` failed here because
  Docker Hub answered 429 for `postgres:17-alpine` **[verified]**; CI runs them **[unverified]**.
* `pnpm verify`: 29 unit tests, build (main chunk 289 kB, framework 170 kB) **[verified]**. `pnpm e2e`: 58 tests and the 39
  screenshots pass **[verified]**.
* Screenshots: two runs on the same version order tied rows differently (the needs, clauses and regime pages), so those
  changes are not kept; `system-type.png` is renewed, it still showed the column labels from before D-30 **[verified]**.

### Step 8¹, screen icons from the model (D-32)

* The model: `icon "<name>"` on each of the 31 screens. `npx tarol check .` clean; `generate` writes `screens[].icon` into
  `screens.ts` and the manifest; `net/` unchanged **[verified]**.
* `App.svelte`: one `icon` snippet instead of 31 snippets and the `icons` map; the pictures move from `NavIcon.svelte` into
  `icons.ts`, keyed by the model's names **[verified]**.
* `pnpm verify`: 31 unit tests; the new "a picture for every screen icon the model names" fails with the hosts screen's icon
  renamed to `server` in the generated `screens.ts` (`[ 'HostsScreen' ]`), and passes restored **[verified]**.
* `pnpm e2e`: 58 tests and 39 screenshots pass; every screenshot showing the menu is byte-identical to before (only the
  tie-order pages of step 8 differ, not kept) **[verified]**.

### Step 8², the generated seed (D-33)

* The model: `seed` in the context block; `generate` writes `net/Atlas/Atlas.Seed.cs` and `Atlas.seed.schema.json`. `npx tarol
  check .` clean **[verified]**.
* `seed/organisation.json` converted from sections to 398 steps (a one-off script, not kept), each section's first step with a
  `$comment`; valid against the generated schema **[verified]**. `net/Atlas.Host/AtlasSeed.cs` removed; the host and the
  tests call the generated `AtlasSeed` through `AtlasStorage.SeedIfEmpty` (upstream suggestion 54).
* The same data: the old loader with the old file and the generated loader with the new one, each into an in-memory store,
  write the same 399 events (stream, version, type and version, actor `System:Seed`, payload; ids renumbered by first
  appearance); with one mail address changed in the new file, the comparison fails **[verified]** (a scratch test, not kept).
* `dotnet test`: 134 passed, the 2 `StorageTests` on PostgreSQL among them **[verified]**. With the emptiness check in
  `SeedIfEmpty` broken on purpose, "the seed fills an empty store once" fails (`seed step 2 (FormTeam Management): …
  Team.NameTaken`); restored, it passes. With the generated `RunIfEmpty` in its place on a new database it fails with
  `42P01: relation "tarol.events" does not exist` **[verified]**.
* `pnpm api:generate` unchanged; `pnpm e2e`: 58 tests and 39 screenshots pass on the host seeded by the generated loader;
  no screenshot changes beyond the tie order of step 8 **[verified]**. The container image job (it greps the log for "The
  store holds data; the seed … is not loaded") runs in CI **[unverified]**.

### Step 8³, rollups within a hierarchy (D-34)

* The model: Spaces and TechnicalSystems lists version 4, their `max` columns `within parent where state == Active` (or
  `InUse`). `npx tarol check .` clean **[verified]**.
* `dotnet test`: 138 passed **[verified]**; 4 new model tests of lists (D-61): a space needs what the spaces inside it need
  (two levels deep, and the filter `protection >= HighSecurity` finds 3), a retired space inside passes nothing on, a whole
  needs what its parts need, a retired part passes nothing on. Without `Within` in the generated rows on purpose, 6 tests
  fail (3 model tests and the 3 `ProtectionRollupTests`); without `WithinWhere`, the 2 retired-item tests fail; restored,
  they pass **[verified]**. `ProtectionRollupTests` now expect Hall B and the office building at *high security*, Hall A
  *internal*, the telematics' integrity *very high* through its on-board units; Cold store 1 still none (its type, 55).
* `pnpm verify`: 34 unit tests; with the type needs of the spaces inside not followed, and with the parts maximised again
  on top of the list, on purpose, one test each fails; restored, they pass **[verified]**. The typed client gains the rows'
  `…Within` booleans.
* `pnpm e2e`: 58 tests and 39 screenshots pass **[verified]**. `spaces.png` and `technical-systems.png` show the parents'
  levels; `protection-needs.png` differs only in the order of process names (tie order), so it is not kept **[verified]**.

### Step 8⁴, figures (D-35)

* The model: `OverviewScreen` (not in the menu) with 16 figures. `npx tarol check .` clean **[verified]**.
* The app: `Overview.svelte` shows them with `Figures`; `overview.ts`, `context.ts` and their tests, the counts in
  `leadership.ts` (now `drafts`) and 13 texts are gone; the overview reads 6 lists fewer. The menu icon test skips a screen
  not in the menu.
* Found on the way: a figure `by kind` showed `ValueCreating`, not *Value-creating* (upstream suggestion 56), so processes
  and requirements are one figure per kind and source **[verified]**.
* `pnpm verify`: 29 unit tests **[verified]**. `pnpm e2e`: 59 tests; the figure assertions go through `e2e/figures.ts`; new:
  "a figure opens its list on the tab with the same values". With the value-creating figure counting Management and its tab
  changed in the generated `screens.ts` on purpose, two tests fail (3 instead of 6, `#/processes` without the tab); restored,
  they pass **[verified]**.
* Screenshots: `overview.png`, `overview-todo.png`.

### Step 8⁵, the workarounds for suggestions 51 and 52 undone (D-36)

* The model: `interface-{from,to}-retired-{application,data-store}` (were `…-app`, `…-store`); `requirement-applies-nowhere`
  version 2 with `count(…) == 0`. `npx tarol check .` clean; the generated code has the hashed projection name and
  `Length` **[verified]**.
* `dotnet test`: 138 passed; with the requirement's count and the application finding's condition inverted in the generated
  code on purpose, 3 model tests fail; restored, they pass **[verified]**. `pnpm verify` (the typecheck holds the app's
  sorting of every code) and `pnpm e2e` (59 tests) pass **[verified]**.

### Step 8⁶, the history covers every aggregate (D-37)

* A review found `AddAudit` listing 10 of the 31 aggregates. Deliberate? No: steps 1 … 5 each added theirs (step 2: "the
  audit history covers the three new aggregates"), none from step 6′ on, and no decision limits it **[verified by reading]**.
* `AtlasAudit.Aggregates` (host) registers all 31 but the shells Issue and Person, log version 2. `dotnet test`: 139 passed;
  the new `AuditTests` fails with `Host` left out (31 expected, 30) and passes restored **[verified]**. The running host
  answers `/api/history?streamType=host` (and `technical_system`) with the seed's events **[verified]**. The rebuild on the
  test site's PostgreSQL is [unverified] until the deploy.

### Step 10¹, mobile spaces and the ISO 27001 flag (D-42) [verified]

* The model: `Mobility` on a space type (copied to its spaces), `Units` (`Int (min 1)`) for a fleet and for the units of a system
  in use, `location` on a technical system, `isoRelevant` on a system type (the default) and a system (its own, switched by
  `SetTechnicalSystemIsoRelevance`), C/I/A optional on a system need. Events upcast from the version before: space types
  and spaces are fixed and single, system types and systems relevant, needs keep their ratings (`UpcastTests`). Lists
  SpaceTypes v2, Spaces v5, SystemTypes v2, TechnicalSystems v5, SystemNeeds v5, SystemHosts v2, new LocatedSystems.
* `npx tarol check .` clean; `dotnet test`: 162 tests. Broken on purpose, one at a time, each fails a test and passes
  restored **[verified]**: a mobile space inside a fixed one (`AMobileSpaceStandsInsideNoFixedOne`), a type of other mobility
  (`ASpaceKeepsItsMobility`), C/I/A on a system not relevant (`ANeedOfASystemNotRelevantCarriesNoCia`), a relevant system
  without all three (`ANeedOfARelevantSystemCarriesCia`), the relevance filter of the TechnicalSystems and SystemHosts rollups
  (`ASystemSwitchedOffKeepsButHidesItsCia`), the type's default (5 tests), the findings `cia-missing` and
  `units-counted-twice`, and `Units` at `min 0` (`FleetUnitsTests`, hand-written: upstream suggestion 58).
* `pnpm verify`: 31 unit tests; the Protection needs page leaves out systems not relevant, and fails when it doesn't
  **[verified]**. `pnpm e2e`: 61 tests, among them the fleet's page and both lists' width at 1440 px; the spaces list fails
  with the long labels put back (1318 > 1180) **[verified]**.
* The seed: mobile space types tractor unit, reefer trailer, swap body (and the fixed reefer compartment); `S.KO reefer
  trailers` (40, Fleet garage, home site HAM-W) with its compartment, needed by Line haul (restricted); TAPA TSR on all three
  mobile types, the GDP vehicle requirement on reefer trailers; `S.KO reefer technology` (the former cold-chain trailer
  system, its type *Vehicle technology*, formerly *Temperature-controlled transport*) with the parts *Reefer unit* (garage, refrigeration, not relevant) and *Trailer telematics unit* (IT), all three
  located in the fleet; *Standard client laptop* (250 units). Refrigeration isn't relevant by its type: the cold store
  refrigeration's need has its importance only; temperature monitoring is switched on.
* Screenshots: `mobile-space.png` new; `spaces.png`, `technical-systems.png`, `space-types.png`, `system-types.png`,
  `protection-needs.png` and the pages that show the seed's counts updated.
* Not shown, for want of a way (upstream suggestion 59): the fleet's size and home site on a system's own page; it links the
  space it is located in. The vendor left the technical systems list to fit it (suggestion 50); it is on the system's page.

### Step 10², vendors and contracts (D-43) [verified]

* The model (`model/vendor.tarol`): `VendorKind`, `Vendor`, `Contract`; lists VendorKinds, Vendors, Contracts, one coverage
  list per kind of item (SystemContracts, ApplicationContracts, DataStoreContracts, DeviceContracts, HostContracts,
  SpaceContracts, RequirementContracts) and VendorProtection (rollups over SystemHosts v3, HostProtection v2 and
  SpaceTypeProtection v2, which collect the vendors of the contracts in force covering them). A technical system names its
  vendor, a host its provider: their texts upcast into notes (`vendorText`, `providerText`; TechnicalSystem `Added` v4,
  `Changed` v2, Host `Added`/`Moved` v2); devices and applications keep the text (`Manufacturer`; their events v2, an empty
  upcast). A cloud host without a provider is allowed now and a to-do (`CloudNeedsProvider` removed).
* `npx tarol check .` clean; `dotnet test`: 182 tests (19 new model tests, 4 upcast tests). Broken on purpose, one at a time,
  each fails a test and passes restored **[verified]**: the end after the start (`AContractEndsAfterItStarts`), a notice
  without an end (`ANoticePeriodNeedsAnEnd`), an ended vendor (`AContractNeedsAnActiveVendor`), a vendor under contract
  (`AVendorUnderContractStays`, `AVendorWhoseContractsEndedEnds`), a renewal not later (`ARenewalMovesTheEndLater`), the due
  rules `contract-notice-due` (90 days made 30) and `contract-ran-out`, the to-dos `vendor-without-dpa`,
  `system-without-vendor` and `cloud-host-without-vendor`, VendorProtection's filter (`AVendorEarnsWhatItsContractsCover`)
  and the coverage collect's filter (`AVendorEarnsNothingOnceItsContractEnded`).
* `pnpm verify`: 33 unit tests; the vendors on the Protection needs page fail without the server's values and without a
  component's system **[verified]**. `pnpm e2e`: 70 tests, among them `suppliers.spec.ts` (6) and the contracts, vendors and
  hosts lists' width at 1440 px (contracts 890, vendors 998, hosts 1032 px in the 1180 px frame); with the coverage columns
  the contracts list scrolled sideways (screenshot before the split) **[verified]**.
* The seed: 5 vendor kinds, 11 vendors, 8 contracts; every system has a vendor but Building management; the Webfleet contract
  ran out on 2026-11-30, the Transporeon and Testo contracts are due for notice by the end of January 2027, HR Cloud GmbH
  processes personal data without a DPA.
* Screenshots: `vendor.png`, `contracts.png` new; `protection-needs.png`, `due.png`, `overview*.png` and the pages that show the
  seed's counts updated.
* Not asked yet (upstream suggestion 60): whether what a contract that ran out covers is still in use.

### Step G1a, GLPI for development and tests (D-44) [verified]

* GLPI 12.0.3 exists with an official image: Docker Hub `glpi/glpi`, tags `12.0.3`, `12.0`, `12` and `latest` on digest
  `sha256:a0aae20a…` (2026-12-13); the release's sources (tag `12.0.3` of glpi-project/glpi) were read for the API choice.
* `deploy/glpi`: `compose.yml` (GLPI and MariaDB, named volumes, port 8081), `provision.php`, `.env.example`, `README.md`. The
  README was followed as written on an empty stack: the install in about 20 seconds, `provision.php` its four lines (twice,
  the same state), a token for `atlas-sync`, `POST /api.php/v3.0/Dropdowns/Location` 201 and the read back, `/api.php/doc`
  and `/api.php/status/all` 200; `tech`, `normal` and `post-only` inactive **[verified]**.
* `dotnet test --solution net/Atlas.slnx`: 184 tests (2 new: `GlpiTests`, `Category=Integration`, GLPI and MariaDB started in
  about 15 seconds). Broken on purpose, one at a time, each fails and passes restored **[verified]**: the read back expecting
  another comment (`A_location_written_through_the_API_reads_back`), and `provision.php` not setting the client secret (the
  fixture is refused its token, both tests fail).
* No package in Atlas or its host; the tests take `Testcontainers.MariaDb` (4.17.0, as `Testcontainers.PostgreSql`).
* The admin password `glpi` gets is set by the script and not tried with a sign-in **[verified by reading]**.

### Step G1b, GLPI on the test site (D-44) [verified, except on the VM]

* `deploy/staging`: services `glpi` and `glpi-db` (the images `deploy/glpi` pins) with volumes `glpi-data` and `glpi-db`;
  Caddy serves `glpi.lorat.eu` (`GLPI_DOMAIN`, the variable `STAGING_GLPI_DOMAIN`) with the same lock; `deploy.yml` copies `provision.php` and writes the four secrets
  `STAGING_GLPI_*` into `.env`, and stops while one is missing.
* `deploy.sh`: before the upgrade `mariadb-dump` to `backups/glpi-<time>.sql.gz` and GLPI's config (with its encryption
  key) to `backups/glpi-config-<time>.tar.gz`, the last 10 of each; after Atlas, it waits for GLPI, runs `provision.php` and
  logs `glpi health: glpi OK,db OK` from GLPI's `/api.php/status/all`, or fails. `check.sh` asks
  `https://glpi.lorat.eu/api.php/status/all` for 200 with the password and 401 without, and warns instead while the name
  doesn't resolve.
* `deploy.test.sh` (CI's repository job, fake docker): the dump and config are taken and before the pull, 12 old ones pruned
  to 10 each, the script runs, the health line is logged, a GLPI whose status isn't OK fails the deploy, the first deploy has
  nothing to back up, and the test site's images are `deploy/glpi`'s. Broken on purpose, one at a time, each fails and passes
  restored **[verified]**: no GLPI backup, dumps or configs pruned to 12, no provisioning, the health not enforced, another
  MariaDB in the test site's stack.
* The stack's GLPI part run locally (`ATLAS_DOMAIN=atlas.localhost`, GLPI then at `glpi.atlas.localhost`, Caddy's local CA) **[verified]**: the dump (447 tables)
  and the config archive (`glpicrypt.key`, the OAuth keys, `config_db.php`) with deploy.sh's commands, `provision.php` with
  the URL base, the health line; through Caddy `status/all` 200 with the password and 401 without or with a wrong one; in a
  browser, signing in as `glpi` with the provisioned password reaches the dashboard and the default `glpi`/`glpi` is refused;
  a restart keeps the data; the dump restores; the README's password change (`SET PASSWORD`) works on MariaDB 11.8.9.
* On the VM **[unverified]**: neither the build session nor the master can reach it; the deploy job's log is the proof
  (`backup: backups/glpi-…`, `provision: …`, `glpi health: glpi OK,db OK`, `glpi answers at https://glpi.lorat.eu`).

### Step G2, the GLPI mapping (D-44) [verified]

* [docs/glpi-mapping.md](docs/glpi-mapping.md), docs only. Checked against GLPI 12.0.3's API 3.0 on the dev stack: its OpenAPI
  document read (332 schemas), and each row marked [verified] written as `atlas-sync` and read back with a probe script (a
  Location tree, Group, Supplier and type, Contract, Appliance with Infocom supplier and business criticality and its links,
  Computer, Peripheral, Software with a version installed, DatabaseInstance, OS installation, status, trash, rename, RSQL
  filters on `code`, `external_id` and `otherserial`) **[verified]**. Found missing in API 3.0: the contract–supplier link, an
  operating system entry, Software, database instances and clusters inside an appliance, a ticket's items (G-6).
* `deploy/README.md`: a password changed in GLPI's web interface is overwritten by the next deploy;
  `STAGING_GLPI_DB_PASSWORD` stays as it is after the first deploy unless the database changes with it.

### Step G3a, the GLPI client and what it needs (D-45, D-46) [verified, except on the VM]

* `net/Atlas.Host/Glpi/GlpiClient.cs`: the newer API 3.0 (OAuth password grant, token kept until a minute before it runs
  out, on an injected `TimeProvider`), GraphQL (read-only, the content type exactly `application/json`), the older API
  (a session with the app token) for an operating system entry, a contract's supplier, items into an appliance and the Atlas
  id (`FindByAtlasId`, anchored). No runtime use yet: the sync is 3b.
* `deploy/glpi`: `fields.version` (Fields 1.25.1, its archive and SHA-256), `fetch-fields.sh` (host), `install-fields.sh`
  (container), `provision.php` steps 1, 3, 4 and 5 extended. Idempotent: install and provisioning run twice on the dev stack
  with the same result **[verified]**.
* `dotnet test`: `GlpiTests` 8 (6 new), the fixture installing the plugin from the checked archive. Broken on purpose, one at
  a time, each fails and passes restored **[verified]**: no `graphql` scope (both GraphQL tests), the older API off (six
  tests), every profile writing the Atlas id (the profile test), the Atlas id read-only (both Atlas id tests), the search
  unanchored (the Atlas id test), a wrong archive checksum (the fixture, all eight).
* The test site: `glpi/` on the VM with the scripts and the archive, mounted at `/opt/atlas`; `deploy.sh` fetches the archive
  before the start and runs `install-fields.sh` before `provision.php`; Caddy answers 403 for `/apirest.php` and
  `/api.php/v1`. `deploy.test.sh` checks all three, each failing once on purpose **[verified]**. Locally behind Caddy: the
  older API 403 from outside with the password, the newer 200; from a container on the stack's network the older API gives a
  session with the app token and refuses a wrong one **[verified]**. On the VM **[unverified]** until the deploy's log.
* No new staging secret: the OAuth secret is also the older API's app token.
* The first deploy (1d888b6) stopped at `install-fields.sh`: `deploy.sh`'s `umask 077` left the archive readable by the
  deploy user only, and GLPI's container reads it as `www-data`. `fetch-fields.sh` now makes it readable by all (a public
  release); `deploy.test.sh` runs it under that umask, for a downloaded and a kept archive, each failing before the fix
  **[verified]**, as did the same error on the dev stack's container **[verified]**.

### Step G3f, a planned item's Change in GLPI (D-69) [verified, except on the VM]

* Tried on GLPI 12.0.3 first: a Change created, read and closed through the newer API (`Assistance/Change`), a Computer put
  into it through the older API (`Change_Item`; API 3.0 has no route for a Change's items) **[verified]**.
* The model: `GlpiLink` holds the Change, its status and *Change done, item still planned*; `RecordGlpiChange` and
  `EndGlpiChangeWait` (internal, skipped when nothing changed); the to-do `glpi-change-done`; the GLPI links list shows them
  (version 3). The sync opens the Change once, finds it again by `[atlas:<key>]` in its description, and reads it every run.
* `dotnet test --solution net/Atlas.slnx`: 281 tests, 3 new: 2 model tests (a done Change is a to-do until the item is in use;
  an unchanged Change records nothing) and 1 GLPI test (opened and linked, found again, closed in GLPI → to-do, put into use →
  no to-do, still one Change); a planned application's Software takes a Change too. Broken on purpose (the Change not looked
  for), the GLPI test fails; restored, it passes **[verified]**. `pnpm verify` and `pnpm e2e` (73) in `ui` **[verified]**.
* Found on the way: a model test that expects a Bool generates `Assert.Equal(true, …)` (upstream suggestion 72).
* On the VM **[unverified]**.

### Step G3e, planned items and GLPI's statuses (D-68) [verified, except on the VM]

* The model: hosts, devices, applications, data stores and technical systems have a first state *Planned* (`entry`): a
  command *Plan …* of their own (a creating command emits its event without a condition), checked as *Add …*, and *Put into
  use* (Planned → In use); *Retire* also from Planned. A planned system takes parts and needs (the guards ask "not retired"
  now, not "in use"). Each list screen has a tab *Planned*. Rollups and to-dos still count only what is in use.
* GLPI: `provision.php` step 5 sets up *Planned*, *Operational* and *Decommissioned*, and renames *Retired* in place (same
  id, so the items that carry it keep it): tried on GLPI 12.0.3 with the old script first, then the new one twice **[verified]**.
  The sync writes the status from the state on Computer, Cluster, Peripheral, Appliance and DatabaseInstance; a Software says
  `Planned in Atlas.` in its comment; a contract gets *Decommissioned* once ended.
* `dotnet test --solution net/Atlas.slnx`: 278 tests, among them 4 new model tests (a planned host is put into use once, is
  dropped before use, is checked as an added one; a planned system takes parts and needs) and 1 new GLPI test (Planned,
  Operational, Decommissioned on a Computer, the planned line on a Software). Broken on purpose, each fails and passes
  restored **[verified]**: a planned host written as Operational; *Put into use* without its transition. `pnpm verify` and
  `pnpm e2e` (73) in `ui` **[verified]**.
* On the VM **[unverified]**: the deploy renames *Retired*; the next run writes *Operational* on every item in use.

### Step G3d, processes in GLPI's impact analysis (D-67) [verified, except on the VM]

* Investigated first on GLPI 12.0.3 ([docs/glpi-processes.md](docs/glpi-processes.md), #152), then built as its option A.
  `provision.php` step 5b defines the asset type *Process* and puts the *Atlas id* on it; the list `GlpiProcesses`;
  `GlpiMappings.BusinessProcess`; impact relations in `GlpiSync` (read once per run, added when missing, never removed);
  the older API's paths escape a custom type's backslashes.
* `dotnet test --solution net/Atlas.slnx`: 273 tests, 3 new: a process becomes a Process and a host's restart reaches it
  through the relations (a second run records nothing new); a dry run writes no relation and a dropped need leaves GLPI's;
  processes come last and a retired process or a dropped need affects nothing. Without the host's relation, on purpose,
  the first fails; restored, it passes **[verified]**. `pnpm verify` and `pnpm api:generate` in `ui` **[verified]**.
* On the VM **[unverified]**: the deploy runs `provision.php`, then the next run writes the processes and their relations.

### Step G3b2h, business criticality (D-57) [verified, except on the VM]

* `GlpiMappings.Criticality` (the highest of a `TechnicalSystemsRow`'s confidentiality, integrity and availability) and the
  Infocom step writing `business_criticity` beside the supplier. 2 new GLPI tests (44): the derivation (highest, none when
  nothing is derived) and the write (written, a second run recording nothing, a change reported by a dry run and written).
  Broken on purpose, each fails and passes restored **[verified]**: the lowest instead of the highest, the criticality not
  passed on, never changed once written, the supplier dropped when the criticality is written. Not covered by a test: the
  effect reading the levels from the list (a test would need processes with protection needs).
* On the VM **[unverified]**: a dry run shows "Its business criticality differs in GLPI." for each ISMS-relevant system with
  needs, then a run.

### Step G3b2g, Appliance parts and contract coverage (D-56) [verified, except on the VM]

* `GlpiItem.Appliances` (into a system's Appliance, older API `Appliance_Item`) and `Covers` (a contract's links, newer
  API); the lists' new columns (a part's system, a system's parent, what a contract covers: version 2 each); the order of
  the run: what an item names first.
* `dotnet test`: 42 GLPI tests (2 new: an Appliance holding a device, an application, a database instance, the two
  computers they run on and a part system's Appliance, a second run adding nothing; a contract linked to a system, an
  application, a database instance, a device and a host, a second run adding nothing). Broken on purpose, one at a time,
  each fails and passes restored **[verified]**: never into the Appliance, into it twice, hosts left out, databases' hosts
  left out (passed until the database got a server of its own in the test), no parent Appliance, never covered, covered
  twice, a data store's instances not covered.
* On the VM **[unverified]** until deployed: a dry run lists the parts as "It is not in its system's Appliance yet" and the
  contracts as "An item it covers is not linked to it yet", then a run.

### Step G3b2f, technical systems as Appliances (D-55) [verified, except on the VM]

* `GlpiMappings.TechnicalSystem` from the list `GlpiSystems` (the type's name through `SystemTypes`); the engine's Infocom
  supplier; Appliance in the block *Atlas*. `GlpiClient.FindByAtlasId` reads the item ids from the search's keys
  (`withindexes`): option 2 is not the id on an Appliance, so the first version found none.
* `dotnet test`: 40 GLPI tests (1 new: an Appliance with type, location, group, comment and Infocom supplier, a second run
  recording nothing, retired). Broken on purpose, one at a time, each fails and passes restored **[verified]**: no type, no
  location, no group, no Infocom, the Infocom never written, a retired system unmarked, the search without `withindexes`. Not
  covered by a test: the comment's `Vendor: …` line, for systems only stored before vendors were items (no command makes one).
* On the VM **[unverified]** until deployed: the provision line names Appliance; a dry run lists the systems as "Not in GLPI
  yet", then a run.

### Step G3b2e, a Software's technical group (D-54) [verified, except on the VM]

* `GlpiItem.OlderUpdates`: fields changed through the older API on an item type where the newer one can't; for Software,
  `group_tech`. 1 new GLPI test (39): the team's group on create, a group set in GLPI reported and set back, a second run
  recording nothing. Broken on purpose, each fails and passes restored **[verified]**: the change through the newer API only,
  no group on Software.
* On the VM **[unverified]**: a dry run lists each Software as "GLPI holds another group_tech (none instead of …)", a run sets
  it.

### Step G3b2d, vendors and contracts (D-53) [verified, except on the VM]

* `GlpiMappings.Vendor` and `Contract` from the lists `GlpiVendors` and `GlpiContracts` (a vendor's kind named through
  `VendorKinds`); the engine's older-API field names per item type and the contract's supplier link (`Contract_Supplier`).
  `provision.php`: Contract in the block *Atlas*.
* `dotnet test`: 38 GLPI tests (2 new: a vendor of its kind, ended; a contract of whole months and one of odd months and
  notice, its supplier linked once, a second run recording nothing, ended). Broken on purpose, one at a time, each fails and
  passes restored **[verified]**: no supplier link, linked twice, the older-API names missing, months rounded down, notice
  rounded down, no renewal, no DPA line, an ended contract or vendor unmarked, no supplier type, Contract not provisioned.
* On the VM **[unverified]** until deployed: the provision line names Contract; a dry run lists vendors and contracts as "Not
  in GLPI yet", then a run.

### Step T1, teams inside teams and the organigram (D-52) [verified, except on the VM]

* `model/team.tarol`: `partOf` and `reportsTo`; `FormSubTeam` (its own event `FormedInside`), `ReportTeamTo`,
  `StopTeamReporting`; the team page's *Teams inside* and *Reporting to it*; the Teams list's *Part of* and *Reports to*
  (version 3); 6 model tests. Not expressible yet, filed: a loop check (Tarol-Language 65), refusing to disband a team with
  active teams inside (40 again), a tree view (Tarol-Svelte 66), seed ids stable across a reset (Tarol-Net 67).
* GLPI: a sub-team's Group under its parent's, parents first (`GlpiTeams` version 2); 2 new GLPI tests.
* The seed: IT with Development and System Operations, System Operations with the Service Desk and Infrastructure, IT
  reporting to Management; `pnpm e2e` 71 pass (the teams' count 13, the team page's two new sections) **[verified]**.
* Broken on purpose, one at a time, each fails and passes restored **[verified]**: no active-parent guard, no skip of the
  same reporting, no active-manager guard, no Group parent, the parent written under the wrong older-API name, teams not
  ordered parents first, the loop fallback sharing its list (it threw).
* On the VM **[unverified]**: no reset; the owner forms the four teams inside IT and sets "IT reports to Management", then a
  dry run shows them as "Not in GLPI yet", and a run builds IT > System Operations > Infrastructure in GLPI.

### Step G3b2c, applications and data stores (D-51) [verified, except on the VM]

* `GlpiMappings.Application` and `DataStore` from the lists `GlpiApplications` and `GlpiDataStores`; the engine's
  installations (`GlpiInstall`: a version, installed on each host's Computer, added once and never removed) and plain-id
  references that carry their item's type (a database instance's `itemtype` and `items_id`).
* Found on GLPI 12.0.3 **[verified]**: the newer API ignores `group_tech` on Software (create and PATCH), while it works on
  Computer, Peripheral and Cluster; the older API sets it. Not written (D-51), for the owner to decide.
* `dotnet test`: 34 GLPI tests (3 new: an application with its release installed on two Computers and none on a Cluster, an
  unknown release, a second run that adds no version or installation; a retired application; a database on a Computer and a
  Cluster, a file share not synced, a retired database). Broken on purpose, one at a time, each fails and passes restored
  **[verified]**: no installations, installed twice, versions never found, installations on a Cluster's id (it put one on the
  Computer of that id), the release ignored, no maker, a retired application unmarked, a file share synced, the item type
  not written, no technology, a retired database unmarked.
* On the VM **[unverified]** until deployed: a dry run lists the applications and databases as "Not in GLPI yet", then a run.

### Step G3b2b, hosts and devices (D-50) [verified, except on the VM]

* `GlpiMappings.Host` and `Device` from the lists `GlpiHosts` and `GlpiDevices`; the engine's list references (`group_tech`)
  and GLPI list entries by name (`GlpiTerm`: types, makers, models, and the status *Retired*, which only `provision.php`
  adds). `provision.php` step 5 (now six lines): the status *Retired*, visible for the item types the sync writes; run twice
  on the dev stack, the second run the same **[verified]**.
* `dotnet test`: 31 GLPI tests (5 new: a host of each kind with location, group and comment, and a second run that records
  nothing and adds no second list entry; a container platform as a Cluster; a device with type, maker, model and place;
  retired ones; a group changed in GLPI reported and set back). Broken on purpose, one at a time, each fails and passes
  restored **[verified]**: a VM typed as physical server, the group written as an object, no location for a host or a device,
  no region, a container platform as a Computer, no Retired for a host or a device, no maker, no model, groups not compared,
  list entries never found by name, the status not provisioned.
* On the VM **[unverified]** until deployed: six provision lines; a dry run lists the hosts and devices as "Not in GLPI yet"
  (a type, maker or model GLPI lacks as "Its type '…' is not in GLPI yet."), then a run.

### Step G3b2a, teams as GLPI Groups (D-49) [verified, except on the VM]

* `GlpiMappings.Team` from the list `GlpiTeams`: a Group with name, description and the Atlas id; disbanded, "Ended in
  Atlas." in its comment. `provision.php` adds Group to the block *Atlas* (as Location in D-48); replayed on the dev stack
  over the deployed block, Fields' `check_database` clean **[verified]**.
* The engine: `GlpiItem.References` (field, older API name, Atlas key) instead of a parent only; the same-name to-do for
  Locations and Groups; the old-code fallback for Locations only. Fingerprints of sites and spaces stay the same, so the
  test site's links record nothing new.
* `dotnet test`: 26 GLPI tests (3 new; the counts of the others now include the organisation's team). Broken on purpose, one
  at a time, each fails and passes restored **[verified]**: teams left out, a disbanded team not marked, the description
  dropped, a reference created under the newer API's name, Group not provisioned, the same-name check for Locations only.
* On the VM **[unverified]** until deployed: the provision line ends "… Location, Group"; a dry run lists the 9 teams as "Not
  in GLPI yet" (or a same-name to-do where a Group was made by hand), the Locations unchanged.

### Step G3b1′, Locations keyed by the Atlas id field (D-48) [verified, except on the VM]

* `deploy/glpi/provision.php`: Location in the block *Atlas*; an existing block gets a missing item type, its table and the
  *Atlas id* column. Replayed on the dev stack as on the VM: `main`'s provisioning, then the new one twice; Location has the
  column, the block all seven types, the second run changes nothing, and Fields' `check_database` reports nothing, also on a
  fresh install **[verified]** (a first try that reinstalled every table left `is_recursive` columns the check reports; only
  the new type's table is installed now).
* `GlpiSync`: by the Atlas id (the older API's search on the field), created with it in one call, `code` left to GLPI. A
  Location keyed by its old `atlas:` code is taken over: same GLPI id, the Atlas id written first, the code emptied, its
  spaces under it as before, a second run records nothing **[verified]** (test).
* `dotnet test`: 23 GLPI tests (2 new). Broken on purpose, one at a time, each fails and passes restored **[verified]**: no
  fallback to the old code, the old code kept, any code emptied, no Atlas id on a new Location, none on an adopted one,
  provisioning without Location.
* On the VM **[unverified]** until deployed: the deploy log's provision line names Location; then a dry run lists the 30
  Locations as "GLPI holds Atlas's id in the code instead of the field Atlas id", and a run takes them over.

### Step G3b1, the GLPI sync for sites and spaces (D-47) [verified, except on the VM]

* `model/glpi.tarol`: `GlpiLink` (status, GLPI id, fingerprint, note), the internal records `RecordGlpiWrite`,
  `RecordGlpiDifference`, `RecordGlpiRefusal` (each skips what it already holds), `GlpiSyncRun` with `RequestGlpiSync`
  (Editor), the lists, views and the to-dos `glpi-differs` and `glpi-refused`; 10 model tests.
* `net/Atlas.Host/Glpi/GlpiSync.cs` (the mapping and the comparison) and `GlpiSyncEffect.cs` (the effect on
  `GlpiSyncRun.Requested`, on Tarol's reaction worker; without `Atlas:Glpi` the run fails and says so).
* `dotnet test`: 13 sync tests on GLPI in a container and on a fake one. Broken on purpose, one at a time, each fails and
  passes restored **[verified]**: the site's address not written, every space under its site, an ended site not marked, a
  dry run that creates, a name change not seen, a refused sign-in counted as a refusal, no parent before its children, no
  failure without configuration, the write's skip changed, the to-do on the wrong status, the note kept after a write, a
  same-name Location not caught.
* The host with the seed and the dev GLPI: a dry run 30 differ (5 sites not in GLPI yet, 25 spaces under them); a run 30
  in GLPI, the Locations in their tree with `atlas:Site:…` codes; after a reseed (new ids) the run finishes with 30 to-dos,
  the 5 sites "already holds 'HAM' here … set its code to atlas:Site:…", and once one code is set by hand that site is in
  GLPI with no note left **[verified]**. The to-dos show on the overview, the runs on *GLPI sync runs* **[verified]**
  (screenshots, not committed).
* The test site: the `atlas` service gets `Atlas__Glpi__*` from the secrets the deploy already writes
  (`ATLAS_API_CLIENT_SECRET`, `ATLAS_API_PASSWORD`); no new staging secret. A run on the VM **[unverified]** until it is
  deployed.

After step 5, clauses 4 and 5 are recorded: context, interested parties, scopes, policies and roles, with what is due. What
comes next is proposed in [docs/plan.md](docs/plan.md) and waits for the parent's go.

## Where things are written down

Decisions: [docs/decisions.md](docs/decisions.md). Framework gaps: [docs/upstream-suggestions.md](docs/upstream-suggestions.md).

* `deploy/`: the image with PostgreSQL on a machine of one's own and GLPI for development; the test site's stack and
  `deploy.yml` moved to CLorat/tarol-deploy (D-105).
