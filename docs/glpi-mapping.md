# Atlas and GLPI: what maps to what

Step 2 of the GLPI work (plan row G, D-44): which Atlas item becomes which GLPI item, what is synced and what stays in Atlas,
where the Atlas id lives in GLPI, how a system that is a kind meets GLPI's units, which GLPI fields Atlas lacks, and the open
questions (G-1 …). Built so far: sites and spaces as Locations (step 3b1, D-47, D-48), teams as Groups (3b2, D-49), roles as Groups under *Roles* (D-60), hosts as Computers or
Clusters and devices as Peripherals (D-50), applications as Software and databases as database instances (D-51); the
other item types follow in 3b2, new Atlas fields in step 4.

**Direction** (the owner, 2026-12-16: "Atlas leads, some read-back"): Atlas is the source of truth and writes to GLPI. Atlas
reads a few facts back only to show them; nothing read back changes an Atlas item. GLPI's own data (what its inventory agent
finds, tickets, financial records) stays GLPI's, and the sync never overwrites a GLPI field it does not own (below).

**Verified against** GLPI 12.0.3, high-level API version 3.0.0 (`/api.php/v3.0`), on the dev stack in `deploy/glpi`:
its OpenAPI document (`/api.php/v3.0/doc.json`, 332 schemas) was read, and each row marked **[verified]** was written
through the API as the `atlas-sync` user and read back (a Location tree, a Group, a Supplier with its type, a Contract, an
Appliance with type, location, technical group, Infocom supplier and business criticality, contract and computer links, a
Computer, a Peripheral, a Software with a version installed on the computer, a DatabaseInstance on the computer, an
operating system installation, a status, the trash, a rename, filters on the key fields). **[verified by reading]** rows rest
on the OpenAPI document or GLPI 12.0.3's source (`src/autoload/CFG_GLPI.php` for which items an appliance or a contract can
hold) without a write. Rows that name the **older API** were checked through `apirest.php` / `/api.php/v1` on the same
stack (created and read back), and **GraphQL** reads through `/api.php/GraphQL` (see *Which API for what*).

## The key: how an Atlas item finds its GLPI item again

Every synced item carries Atlas's id, so a rename in either system, or a GLPI item renamed by hand, never makes a duplicate.

* **The map is Atlas's.** The sync keeps a table in Atlas: Atlas id → GLPI itemtype and GLPI id, with what it last wrote.
  It is the only key the sync trusts; it survives renames on both sides and needs nothing from GLPI.
* **GLPI shows the id too**, so a person in GLPI sees where an item comes from and a lost map can be rebuilt. GLPI 12.0.3 has
  no free key field on every itemtype, and custom fields exist only on custom asset types (*Setup → Asset definitions*), not on
  Computer, Location or the others **[verified by reading]**. Where a field fits, the id goes there; the value is
  `atlas:<id>`, and the sync finds it with a filter (`?filter=code==atlas:…`, RSQL) **[verified]**:

  | GLPI item | Field for the Atlas id | Why this field |
  |---|---|---|
  | Location, Group | `code` | a free code field **[verified]** |
  | Appliance | `external_id` | meant for an outside system's id **[verified]** |
  | Contract | `number` | the contract number; Atlas has none of its own today **[verified]** |
  | Computer, Peripheral | `otherserial` (inventory number), only if the owner agrees (G-3) | the only free text key on assets **[verified]** |
  | Supplier, Software, DatabaseInstance, type dropdowns | none: the map, and `atlas:<id>` at the end of `comment` | no fitting field **[verified]** |

* **A rename** in Atlas renames the GLPI item (same id, same key) **[verified]**. A rename in GLPI is overwritten by the next
  sync, which lists it in the differences first (step 3's to-do view).
* **A status** (D-68): where the item has one, the sync sets GLPI's **status** from the item's state in Atlas: `Planned`
  (added as planned, not yet in use), `Operational` (in use) or `Decommissioned` (no longer used; `Retired` before D-68,
  which `provision.php` renames in place) **[verified]**. A contract gets `Decommissioned` once ended and no status while in
  force. Where the item has no status (a Software, a Location, a Group), the comment says it: `Planned in Atlas.` or
  `Ended in Atlas.`
* **An end** in Atlas (retired, closed, disbanded, ended) is never a delete: the status `Decommissioned` (the owner, G-4,
  D-68), or the comment's line. Putting an item in GLPI's trash (`is_deleted`, **[verified]**: still readable, still listed unless filtered)
  or deleting it needs a rule the owner sets (G-4).
* **An item that exists in GLPI but not in Atlas** (found by the agent, or entered by hand) is left alone; the to-do view lists
  it as "in GLPI only" for someone to decide.
* **An Atlas id no current item has** (written before Atlas's store was reset) is the clean-up's, run by hand (D-94): such an
  item goes to GLPI's trash (`is_deleted` set by an update, never a `DELETE`, which purges a PDU), and an old Location or Group,
  which GLPI has no trash for, gets the Atlas id of the current item of its name and parent, or is left **[verified]**.

## Item by item

Legend: **→** Atlas writes it; **←** Atlas reads it back for display only; **Atlas only**: not synced, with the reason.

### Places

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Organisation | Entity *Root entity* (`Administration/Entity`) | not synced: one organisation, one root entity; name and address stay as entered in GLPI (G-7) | [verified by reading] |
| Site | Location (`Dropdowns/Location`), top level | → `name`, `address`, `comment` ← description, *Atlas id* (Fields) ← key; `code` stays GLPI's (D-48). Categories, owner team and state: Atlas only (Location has no type, group or status); a closed site gets `Closed in Atlas` in its comment | [verified] |
| Space | Location under its site's, or under its parent space's | → `name`, `parent`, `comment`, *Atlas id* (Fields); GLPI builds `completename` (`Hamburg Hub > Cold store`). A mobile space (a trailer fleet) is a Location under its home site. Type, protection level, fleet size: Atlas only | [verified] |
| SiteCategory, SpaceType | — | Atlas only: GLPI's Location has no type; the type's name can go into the comment | [verified by reading] |

### People and organisation

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Team | Group (`Administration/Group`) | → `name`, `comment` ← description, `parent` ← the team it is part of (D-52; whom it reports to stays in Atlas), *Atlas id* (Fields) ← key (D-49; a Group shows in dropdowns, like a Location: one of the same name made by hand is a to-do). A disbanded team gets `Ended in Atlas.` in the comment. As **technical group** (`group_tech`) of every item the team owns **[verified]**. Mail, chat, phone, on-call: Atlas only (Group has no such fields) | [verified] |
| Role (`ManagementRole`, D-58) | Group under the Group *Roles* (`Administration/Group`) | → `name`, `comment` ← its kind and responsibilities, `parent` ← *Roles*, `may_contain_items` off (`is_itemgroup` in the older API, which creates it), *Atlas id* (Fields) ← key (D-60). *Roles* itself is a Group at the top, keyed `atlas:Roles`, holding no items either, made with the first role. A retired role gets `Ended in Atlas.` in the comment. Never a Profile: profiles stay GLPI's rights to GLPI (R-2). Who holds a role: users in its Group, kept in GLPI only (R-4) | [verified] |

### Suppliers

| Atlas | GLPI | Fields | |
|---|---|---|---|
| VendorKind | Supplier type (`Dropdowns/SupplierType`) | → `name` | [verified] |
| Vendor | Supplier (`Management/Supplier`) | → `name`, `type` ← kind (by name), `comment` ← description ("Ended in Atlas." once ended), *Atlas id* (Fields) (D-53). Managing team, areas served, personal data, derived criticality: Atlas only (version 3.0's Supplier has name, type and comment only) | [verified] |
| Contract | Contract (`Management/Contract`) | (built: D-53, the key in the *Atlas id* field, not `number`; status *Decommissioned* once ended, D-68) → `name` ← subject, `date_begin` ← starts, `duration` (months) ← starts to ends, `notice_period` (**months**) ← notice days rounded up to months, `renewal_type` ← auto-renewal (1 tacit, 0 never; `Contract::RENEWAL_*`), `comment` ← description and DPA yes/no. What it covers → contract links on the covered items (`/Assets/{type}/{id}/Contract`, **[verified]** on an Appliance). Its vendor → the contract's supplier (`Contract_Supplier`) through the **older API**: the newer one has no endpoint for it (G-6) **[verified]**. Requirements answered, owner team: Atlas only | [verified] |

Days and months: GLPI counts a contract's duration and notice in whole months; Atlas keeps days and dates. The sync rounds
notice up (90 days → 3 months, safe side) and writes the exact end date into the comment when the term is not whole months.

### Technical systems and their parts

| Atlas | GLPI | Fields | |
|---|---|---|---|
| SystemType | Appliance type (`Dropdowns/ApplianceType`) | → `name` | [verified] |
| TechnicalSystem | **Appliance** (`Assets/Appliance`) | (built: D-55, the key in the *Atlas id* field, not `external_id`; parts, parent and contracts: D-56; criticality: D-57) → `name`, `type` ← system type, `location` ← located in, `group_tech` ← owner team, `comment` ← description; vendor → Infocom `supplier` (`/Assets/Appliance/{id}/Infocom`); the protection Atlas derives → Infocom `business_criticity` (a dropdown named for Atlas's levels); a parent system → the part is an item of the parent's Appliance (`/Assets/Appliance/{id}/Appliance`). ISO 27001 relevance, C/I/A, units: Atlas only (G-1, G-2) | [verified]; parent link [verified by reading] |
| Host, kinds physical and virtual | Computer (`Assets/Computer`), type *Physical server* / *Virtual machine* | → `name`, `type` ← kind, `location` ← space, `group_tech` ← owner (written as plain ids, D-50), `comment`, *Atlas id* (Fields), `status` *Planned*, *Operational* or *Decommissioned* (D-50, D-68); item of each system's Appliance whose applications run on it (`/Assets/Computer/{id}/Appliance`). A VM on a virtualization cluster: see *Virtualization clusters* below (D-70); a VM on a single server → GLPI's virtualization list on the hypervisor (`/Assets/Computer/{id}/VirtualMachine`), not written yet | [verified]; VM link [verified by reading] |
| Host, kind cloud | Computer, type *Cloud instance*, provider → Infocom `supplier`, region → comment | as above | [verified] (Infocom on Appliance; same endpoint on Computer [verified by reading]) |
| Host, kind virtualization cluster (D-70) | Cluster (`Management/Cluster`), type *Virtualization cluster* | as a container platform; its members and machines below | [verified] |
| Host, kind container platform | Cluster (`Management/Cluster`), type *Container platform* | → `name`, `group_tech`, `comment`, *Atlas id*, `status` *Planned*, *Operational* or *Decommissioned* (D-50, D-68). Into its system's Appliance (`Appliance_Item`) through the **older API** (G-6) | [verified by reading]; the link type [verified] with a database and a software |
| OperatingSystem | Operating system (dropdown) and an OS installation on the Computer | the entry (`OperatingSystem`, *Dropdowns → Operating systems* in the UI) is created through the **older API**, which the newer one cannot (G-6) **[verified]**; the installation on the Computer through the newer one (`/Assets/Computer/{id}/OSInstallation`) **[verified]**. End of support: Atlas only (GLPI has no such date) | [verified] |
| Device | **Peripheral** (`Assets/Peripheral`) | → `name`, `type` ← kind (`PeripheralType`), `manufacturer` ← its manufacturer from the list (D-91), the maker text until one is chosen, `model` ← model (`PeripheralModel`), `location` ← where, `group_tech` ← owner, *Atlas id*, `status` *Planned*, *Operational* or *Decommissioned* (D-50, D-68); item of its system's Appliance. Not GLPI's *Sensor* or *Generic device*: in version 3.0 those are hardware components inside a computer, not items of their own **[verified by reading]** | [verified] |
| Application | Software (`Assets/Software`) with a version (`/Assets/Software/{id}/Version`) ← release (*unknown* if none) | → `name`, `manufacturer` ← its manufacturer from the list (D-91), the maker text until one is chosen, `comment` ("Ended in Atlas." once retired), *Atlas id*; runs on hosts → a software installation on each Computer (`/Assets/Computer/{id}/SoftwareInstallation`), none on a Cluster (D-51). The owner team → `group_tech`, through the older API (D-54). Into its system's Appliance (`Appliance_Item`) through the **older API** (G-6) | [verified] |
| Application's *Built on* (frameworks, D-73) | the line *Built on: .NET 8, Node.js 22* at the end of its Software's comment (before *Planned in Atlas.* or *Ended in Atlas.*) | GLPI has no field for what software is built on; a Software per framework installed on the hosts would stand beside what GLPI's inventory finds installed | [verified] |
| DataStore, kind database | Database instance (`Management/DatabaseInstance`) on its host's Computer or Cluster (`itemtype`, `items_id`) | → `name`, `version` ← its database engine's name (D-92), the technology text until one is chosen, `comment`, *Atlas id* `atlas:DataStore:<id>/Host:<id>`, `state` *Planned*, *Operational* or *Decommissioned* (D-68); one instance per host it runs on, none without a host (D-51). Into its system's Appliance (`Appliance_Item`) through the **older API** (G-6) | [verified] |
| DataStore, kinds file share and object storage | — | Atlas only, or its system's comment: GLPI has no item for a share or a bucket | [verified by reading] |
| Interface, DataCategory | — | Atlas only: GLPI has no interface between applications; data categories have no counterpart | [verified by reading] |

### Processes and impact analysis

| Atlas | GLPI | Fields | |
|---|---|---|---|
| BusinessProcess | an item of the custom asset type **Process** (`Assets/Custom/Process`, class `Glpi\CustomAsset\ProcessAsset`), which `provision.php` defines with the capacities *Impact analysis* and *History* | → `name`, `comment` ← description ("Ended in Atlas." once retired: a custom type has no status *Retired*), `type` ← its business area's name (`Assets/Custom/ProcessType`), `group_tech` ← owner, *Atlas id* (Fields) `atlas:BusinessProcess:<id>` ([glpi-processes.md](glpi-processes.md)) | [verified] |
| SystemNeed (active, importance *Needed*) | an impact relation from the system's Appliance to the Process (`ImpactRelation`, **older API**) | only what a process can't do without (D-77, P-3): a *Helpful* need is none; a retired process gets none | [verified] |
| part of a system (host, device, application, database) and part system | an impact relation from the part to the system's Appliance (a part system's Appliance to its parent's) | next to the `Appliance_Item` of D-56, which GLPI's impact analysis does not follow | [verified] |

So the *Impact analysis* tab of a Computer shows the software and systems on it and the processes that need them.

**Which impact relations the sync removes (D-77, P-6).** The sync records each impact relation it adds (processes, systems'
parts, clusters, vCenters, equipment) on the item's link (*Impact relations written*: the direction, the other Atlas item
and GLPI's relation id, as GLPI's ImpactRelation has no field for an Atlas id). Once Atlas no longer has the reason (a need
dropped or no longer *Needed*, a server left its cluster, a dependency removed, an item retired), the next run removes that
relation through the older API (`DELETE ImpactRelation/{id}`) and a dry run reports it. A relation it didn't add is never on
the record, so never removed: one made by hand in GLPI, and those written before D-77 (on the test site, the existing ones
stay until a person removes them). A recorded relation a person removed in GLPI is forgotten. **[verified]** on 12.0.3.
The other links (an Appliance's items, a Cluster's items, a contract's items) are still added once and never removed.

### Virtualization clusters (D-70)

| Atlas | GLPI | Fields | |
|---|---|---|---|
| A host of the kind *Virtualization cluster* | a **Cluster** (`Management/Cluster`) of the type *Virtualization cluster* (`Dropdowns/ClusterType`), like a container platform (D-50) | → `name`, `type`, `group_tech`, `comment`, *Atlas id*, `status` | [verified] |
| A physical server *Member of cluster* (an ESX server) | its Computer an item of the Cluster (`Item_Cluster`, **older API**: API 3.0 has a route for a Cluster, none for its items; GLPI takes Computers and network devices as cluster items, `cluster_types`) | added once, never removed: a server that left its cluster stays an item until a person removes it | [verified] |
| | an impact relation from the server's Computer to the Cluster (`ImpactRelation`, **older API**) | GLPI's impact analysis takes Cluster by default (`default_impact_asset_types`) | [verified] |
| A cluster's *Managed by* (its vCenter Server, an application, D-72) | the line *Managed by: <application>* in the Cluster's comment, and an impact relation from the application's Software to the Cluster (`ImpactRelation`, **older API**) | GLPI 12.0.3's Cluster has no field for what manages it (its schema: type, status, technical user and group, uuid, auto-update source) **[verified by reading]**; without vCenter the cluster runs on but can't be managed | [verified] |
| A virtual machine that runs on a cluster | an impact relation from the Cluster to the VM's Computer | not GLPI's per-server virtualization list (`/Assets/Computer/{id}/VirtualMachine`): Atlas never records which server a machine runs on now | [verified] |

So an ESX server's *Impact analysis* tab shows server → cluster → virtual machines → software → Appliance → processes
([screenshot of the cluster part](screenshots/glpi-cluster-impact.png), GLPI 12.0.3). **GLPI's impact graph knows no HA or
vMotion**: it shows every machine on the cluster as impacted by any one member, though the cluster survives a member's
failure. Read it as "what this server may carry", not "what stops when it stops". Atlas says the same on the cluster's page.

### Equipment (D-74)

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Equipment, kinds network switch, firewall, router, load balancer, SAN switch | **Network device** (`Assets/NetworkEquipment`), type ← kind (`Dropdowns/NetworkEquipmentType`) | → `name`, `location` ← where, `group_tech` ← owner, `manufacturer` ← its manufacturer from the list (D-91), the maker text until one is chosen, `comment` (*Model: …* last), *Atlas id*, `status` *Planned*, *Operational* or *Decommissioned* | [verified] |
| Equipment, kind PDU | **PDU** (`Assets/PDU`) | as above, without a type (API 3.0 has no route for a PDU type), the status in `state` | [verified] |
| Equipment, kinds UPS, SAN storage, other | an item of the asset type **Equipment** (`Assets/Custom/Equipment`, class `Glpi\CustomAsset\EquipmentAsset`, defined by `provision.php`), type ← kind (`Assets/Custom/EquipmentType`) | as a network device | [verified] |
| *Redundant with* (a pair of equipment, D-75) | the line *Redundant with: <partner>* at the end of both partners' comments | GLPI's impact analysis can't say that one of two is enough (as for HA in a cluster, D-70): a UPS pair shows each UPS as affecting everything behind it | [verified by reading]; the line by a unit test |
| *Depends on* (a host's or equipment's) | an impact relation from the equipment to what depends on it (`ImpactRelation`, **older API**), removed once the dependency is (D-77) | equipment is written before what depends on it, what it depends on first | [verified] |

| A space of a type that is a rack (D-76) | a **Rack** (`Assets/Rack`, API 3.0) in its parent space's Location, `state` *Operational* or *Decommissioned*, *Atlas id* | nothing is placed in it: GLPI's `Item_Rack` refuses an item without a position in units ("A position is required" **[verified]**), which Atlas doesn't record. A host, device or piece of equipment standing in a rack gets the rack's room as its Location and *Rack: <name>* at the end of its comment; GLPI's people place it in GLPI's rack view | [verified] |

So a UPS's *Impact analysis* tab shows UPS → PDU → switch → ESX server → cluster → machines → … → processes
([screenshot](screenshots/glpi-equipment-impact.png), GLPI 12.0.3). The model stays in the comment: each GLPI type has a
model list of its own.

### Interfaces (D-82)

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Interface | an item of the asset type **Interface** (`Assets/Custom/Interface`, class `Glpi\CustomAsset\InterfaceAsset`, defined by `provision.php` step 5e), type ← how it moves its data (*Automatic*, *Manual file transfer*, *Manual entry*, *E-mail*, *Paper*; `Assets/Custom/InterfaceType`) | → `name`, `group_tech` ← owner, `comment` (its purpose, then *From:*, *To:*, *Protocol: …, ports …*, *Carries: …*, and for a manual one *Performed by: …, monthly*), *Atlas id*, `status` *Operational* or *Decommissioned* | [verified] |
| its ends | impact relations **source end → Interface → target end** (`ImpactRelation`, **older API**), between the ends' GLPI items: a device's Peripheral, an application's Software, a database's instance on each host; recorded on its GlpiLink and removed once gone (D-77) | so a failing probe shows the software behind its interface as affected. A file share has no GLPI item, and an external system none: the comment names it, *(external)* | [verified] |
| a retired interface | *Decommissioned*, in no impact chain | the relations it wrote are removed | [verified] |

### The network (D-97)

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Segment with a VLAN id (D-95) | a **VLAN** (`Vlan`, **older API**: no route in API 3.0 or 2.3) | → `name`, `tag` ← VLAN id, `comment` (its description, *Zone: Server (trust high)*, *Site: HAM*), *Atlas id*; no status in GLPI: a retired segment's comment ends with *Ended in Atlas.* | [verified] |
| Segment with a subnet | an **IP network** (`IPNetwork`, **older API**), keyed `Segment:<id>/IPNetwork` | → `name`, `comment` as the VLAN's, the network ← subnet (`network` in CIDR notation, read back as `address` and `netmask`), `gateway`, *Atlas id*. GLPI 12.0.3's older API refuses an add without `network` and then drops it: the sync adds it and sets the network by a change right after (not reported to GLPI yet). GLPI refuses a second network of the same address in an entity | [verified] |
| a cloud segment (a subnet, no VLAN) | an IP network only | | [verified] by a unit test |
| Network link (D-96) | a **Cable** (`Assets/Cable`, API 3.0) between the two ends' items (`itemtype_endpoint_a` / `items_id_endpoint_a` ← the network equipment it starts at, `…_b` ← the other end: a network device, PDU or Equipment, a Computer or Cluster, a Peripheral) | → `name`, `comment` (its description, *From: ham-core-sw-01 Te1/0/1*, *To: ham-esx-01 vmnic0*, *10 Gbit/s, trunk: HAM-MGMT (10), HAM-SRV (20)*, *Purpose: edge*, *Redundant with: C-HAM-002*), *Atlas id*. No status: GLPI 12.0.3's statuses have no visibility for cables; a removed link's comment ends with *Ended in Atlas.* No sockets (Atlas has no wall outlets) | [verified] |
| a link's two ports | a **network port** (`NetworkPort`, **older API**) on each end's item, keyed `NetworkLink:<id>/from` and `/to`, named as Atlas names the port (the link's name without one), type Ethernet | → `name`, `comment` (*C-HAM-001: to ham-esx-01 vmnic0*), `instantiation_type`, *Atlas id*; its speed on its Ethernet part (`NetworkPortEthernet`, Mbit/s); **exactly** the VLANs the link carries (`NetworkPort_Vlan`, tagged on a trunk, untagged otherwise): the port is Atlas's, so another VLAN on it goes | [verified] |
| a connected link | the two ports connected (`NetworkPort_NetworkPort`, **older API**); a port already connected to another in GLPI is a difference, never changed | a removed link's connection is removed (the sync wrote it, as D-77 for impact relations); its ports and cable stay, their comments ending *Ended in Atlas.* | [verified] |
| a host's, device's or equipment's *segments*, a host's *IP address* | nothing: GLPI ties a VLAN to a port and an address to a port's name, and Atlas's placement names neither; what a link carries is on its ports | | [verified by reading] |
| zones and their trust | the VLAN's and IP network's comment | GLPI has no zones | [verified] |

On the seeded company (dev stack, 2026-12-19): 6 VLANs, 7 IP networks, 8 cables, 16 ports, 8 connections and 48 VLANs on
ports; 207 items in GLPI, none differing or refused, and a second run the same **[verified]**.

### Service accounts (D-81)

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Service account | an item of the asset type **Account** (`Assets/Custom/Account`, class `Glpi\CustomAsset\AccountAsset`, defined by `provision.php` step 5d), type ← kind (`Assets/Custom/AccountType`) | → `name`, `group_tech` ← owner (none: none), `comment` (*Lives in: …* and *Rotation: automatic* or *every n days, last on …* last), *Atlas id*, `status` *Operational* or *Decommissioned*. No secret, no user, no member of a group: technical accounts only (D-58 R-4 untouched) | [verified] |
| *Used by applications* | an impact relation from the account to each application's Software (`ImpactRelation`, **older API**): a locked account or a lapsed secret stops what runs as it; removed once the application isn't named, or the account is retired (D-77) | the account is written after the applications | [verified] |
| *Used by hosts*, *Holds the roles* | nothing: an account's failure doesn't stop a host, and a role's Group holds people (D-60) | | [verified by reading] |


### A planned item's Change (D-69)

| Atlas | GLPI | Fields | |
|---|---|---|---|
| A host, device, application or technical system in the state *Planned* | a **Change** (`Assistance/Change`, newer API) named *Put into use: <name>*, its description ending in `[atlas:<key>]`, with the item among its items (`Change_Item`, **older API**) | opened once by the sync, found again by the Atlas id in its description among the item's Changes; its status read on every run onto the item's GlpiLink (*Change in GLPI*, *Change status*). Solved or closed while the item is still planned: the to-do *Put X into use* | [verified] |

The Change never moves the item: someone puts it into use in Atlas (D-44: GLPI's facts never change an Atlas item), and
the to-do ends. A data store's database instances get no Change (one Atlas item, several GLPI items).

### What stays in Atlas

Business domains and areas, needs (`Need`, `SystemNeed`, `SpaceTypeNeed`), interested parties, requirements,
regimes and clauses, scopes, policies, objectives, management reviews, communications: the ISMS's own content. GLPI manages
assets and service; it has no place for why an asset matters. What GLPI gets from them is one number per system, the
**business criticality** Atlas derives from the processes that need it (above), and the processes themselves with what
affects them (Processes and impact analysis, above).

## Read back, for display only

| What | From GLPI | Shown in Atlas | |
|---|---|---|---|
| Units found | the Computers, Peripherals and others that are items of a system's Appliance, counted, and how many the agent found (`is_dynamic`) | next to the system's "units in use" (G-1) | [verified] that the links are readable one by one; a count per appliance needs a filter or the item list (step 3) |
| Open tickets per site and space | Tickets at the item's Location not solved or closed (`location.id==X;status.id=lt=5`), counted by `Content-Range` (D-65) | on the site's and the space's page, *Open tickets in GLPI* | [verified] (built) |
| Open tickets per item | the ticket's items (`Ticket_Item`, with the ticket's status) through **GraphQL**: API 3.0 has no route for them (G-6) | on the item's page | [verified]: a ticket linked to a computer read back with its status |
| Role holders | how many users are in a role's Group (`Group_User`, **older API**, read-only, D-62); never their names | on the role's page, *Hold it in GLPI* | [verified] |
| Last inventory | `last_inventory_update` on Computers | on the host's page | [verified] (field present, read-only) |

## Which API for what

GLPI 12.0.3 has the **newer API** (`/api.php`, versions 3.0 and 2.3, OAuth 2), its read-only **GraphQL** (`/api.php/GraphQL`,
the same OAuth token with the scope `graphql`; a write answers "Schema is not configured for mutations" **[verified]**), and
the **older API** (`apirest.php`, also served as `/api.php/v1`: GLPI hands `/v1/…` to the same code, **[verified by
reading]** `ApiController`). The older API takes no OAuth token, only a session from a user's password or token, and needs
the older API switched on and an API client entry for the caller's address **[verified]**. The newer API's generic
`/{itemtype}` routes take only fixed lists of types (`AssetController::getAssetTypes` and the like) **[verified by reading]**,
so they don't reach the link types below.

The owner's decision (2026-12-16): the newer API for everything, the older API only where the newer one can't.

| What | Way | Known to GLPI |
|---|---|---|
| everything in the tables above not named here | newer API 3.0 | — |
| a ticket's items (read) | GraphQL `Ticket_Item` | issue #26145 (open); PR #25901 adds routes and a GraphQL `associated_items` (open) |
| a contract's supplier (write) | older API `Contract_Supplier` | issue #26282 (open: Supplier lacks fields and its contract and contact links) |
| an operating system entry (write) | older API `OperatingSystem` | none found |
| Software, database instances, clusters into an appliance (write) | older API `Appliance_Item` | none found |
| a role Group's members (read, count only) | older API `Group/{id}/Group_User` (D-62): API 3.0 has no route, GraphQL's `Group` no members field | not reported yet |
| a Software's technical group (write) | older API `groups_id_tech` (D-54): the newer API ignores `group_tech` on Software | not reported yet |
| a Change's items (write: a planned item into its Change) | older API `Change_Item` (D-69): API 3.0 has routes for a Change and its timeline, none for its items | not reported yet |
| a Cluster's items (write: an ESX server into its cluster) | older API `Item_Cluster` (D-70): API 3.0 has the Cluster, no route for its items | not reported yet |
| a VLAN, an IP network, a network port, its Ethernet part, its VLANs and its connection (D-97) | older API `Vlan`, `IPNetwork`, `NetworkPort`, `NetworkPortEthernet`, `NetworkPort_Vlan`, `NetworkPort_NetworkPort`: API 3.0 has a `NetworkPort` schema but no route, and none for the others | not reported yet |
| impact relations (read, write, and remove those the sync wrote, D-77) | older API `ImpactRelation` ([glpi-processes.md](glpi-processes.md)): neither API 2.3 nor 3.0 nor GraphQL has them | not reported yet |
| the asset type Process (create) | `provision.php`, GLPI's own classes: only a Super-Admin may create an asset definition, and the newer API has no route for one | — |

Searched in glpi-project/glpi's issues and pull requests on 2026-12-16. Each older-API use goes once GLPI's newer API covers
it.

## A system is a kind, never a unit; GLPI counts units

Atlas records *Reefer trailer technology, 40 units* once; GLPI's agent and its asset lists are made of single units. Options:

1. **The kind as an Appliance, units only where GLPI has them (recommended).** The technical system is one Appliance (a
   kind, its type, its owner group, its criticality). Units that GLPI knows (from the agent or entered there) are linked into
   the Appliance by GLPI's people or by a rule, and Atlas reads their number back next to its own "units in use". Atlas never
   creates units. Fits "a system is a type" and keeps GLPI's inventory GLPI's. Trade-off: until units are linked, GLPI shows
   the kind without units.
2. **The kind as a model** (Computer model, Peripheral model), units as GLPI items of that model. Natural for hardware, but
   a model has no owner, location or criticality, and software systems have no model.
3. **Atlas creates N placeholder units.** GLPI's lists would show 40 trailers, but Atlas would own records it says it never
   has, and they would clash with what the agent finds. Not recommended.
4. **A custom asset type in GLPI** (*Setup → Asset definitions*, `Assets/Custom/{type}`) per Atlas system type, with custom
   fields (Atlas id, ISO relevance, units). The best fit for extra fields, but every type has to be defined by hand in GLPI
   first (version 3.0 cannot create definitions), and the definitions drift from Atlas's types.

## GLPI fields Atlas does not have today

For step 4: the owner picks which Atlas should have. Each is optional in GLPI.

| Field in GLPI | On | Would let Atlas |
|---|---|---|
| Serial number (`serial`) and inventory number (`otherserial`) | hosts, devices | name one unit; matters only for items that are units (hosts) |
| Manufacturer as a dropdown | devices, applications, hosts | replace the free text `Manufacturer` with a list; GLPI's Manufacturer and Atlas's Vendor are not the same thing (a maker and a supplier) — **done for devices, equipment and applications (D-91)**: Atlas's list *Manufacturers* (model: `Maker`) |
| Model as a dropdown, with product number | devices, hosts | the same for `DeviceModel` |
| Status (`State`, a configurable list) | assets, appliances, contracts | richer than in use / retired (e.g. *ordered*, *in repair*) |
| Location tree with room and building | sites, spaces | Atlas has it already as spaces; `room`, `building`, `town`, `postcode`, `country`, coordinates are finer than Atlas's single address |
| User in charge (`user_tech`) and user (`user`) | assets, appliances, software | name a person next to the team; Atlas has no people since D-24 |
| Environment (`ApplianceEnvironment`: production, test, …) | technical systems | tell production from test |
| Contract type, contract cost, renewal and invoice periods | contracts | categories and money; Atlas keeps neither |
| Supplier contact data (address, phone, website) | vendors | GLPI 12.0.3's API 3.0 does not expose them on Supplier either |
| Purchase and warranty (Infocom: purchase date, warranty end, order and invoice numbers, value) | hosts, devices | warranty due dates as Atlas due items |
| Network, IP addresses, domains, certificates | hosts | out of Atlas's scope so far |

## The owner's answers

The owner answered on 2026-12-16 (their words in quotes); step 3 follows them.

* **G-1 Units.** "even in g-1 it is one system, and if i want details, i create a new asset and link it." One Appliance per
  technical system; Atlas never creates units. Who wants a unit in GLPI creates the asset there and links it into the
  Appliance; Atlas reads the count back.
* **G-2 Which systems go to GLPI.** "all systems". Every technical system in use; ISO relevance stays an Atlas field.
* **G-3 Key on hosts and devices.** "check if we can extend glpi, maybe even with a plugin." After the trial below:
  "We use Field plugins, cause in the future they either change it to the ones the new way for asset does it, or they will also move the api to it". The Fields plugin carries the Atlas id; GLPI is expected either to fold such fields into its own
  custom fields or to give the plugin the newer API, and the sync moves with it.
* **G-4 Ends.** "it setts the status in glpi also to retured." An Atlas item that ends gets GLPI's status `Retired` (`Decommissioned` since D-68)
  where the item has a status; otherwise a comment line. The sync never moves anything to the trash or deletes it.
* **G-5 Items only in GLPI.** "nothing for now, i guess we will restrict asset creation in glpi by roles." The sync does
  nothing with them; who may create assets in GLPI is set by its profiles.
* **G-6 Gaps in GLPI 12.0.3's newer API** (all four work in GLPI's UI and through the older API). Decided (the owner,
  2026-12-16: "we go with the newer api and older for the things not working"): the newer API for everything, GraphQL to
  read a ticket's items, the older API only for a contract's supplier, an operating system entry and items into an appliance
  (*Which API for what*). On the test site that means the older API switched on, an API client entry for the Atlas
  container, the `graphql` scope on Atlas's OAuth client, and a second sign-in for the sync. Two of the gaps are not reported
  to GLPI yet (the OS entry, items into an appliance).
* **G-7 Entities.** "Sites are locations." Everything in GLPI's root entity; sites and spaces are Locations.
* **G-8 Fields for step 4.** "atlas for now none, we do this later." Atlas gets no GLPI fields for now; step 4 waits.
* **G-9 When it runs.** "on demand and every 15 minutes." On demand from the to-do view and every 15 minutes, each run
  working out the differences first (a dry run shows them without writing).

## Extending GLPI for the Atlas id (G-3)

GLPI 12.0.3 has no free key field on Computer, Peripheral, Supplier or Software. Ways to give them one:

| Way | What it gives | Through which API | |
|---|---|---|---|
| **Fields plugin** (pluginsGLPI/fields 1.25.1, 2026-10-28, for GLPI 12.0.0 … 12.0.99) | custom fields on any item type, set up in GLPI's UI (*Setup → Additional fields*), shown on the item's form and searchable | **older API only**: its own `API.md` says "The use of the Fields plugin via the High Level API is not yet available"; a branch `feat_hlapi` (one commit, 2026-01-29) was never merged | [verified] on GLPI 12.0.3 (below) |
| **A small Atlas plugin** of our own | GLPI 12's newer API lets a plugin change its schemas (`Hooks::REDEFINE_API_SCHEMAS`) and add routes (`Hooks::API_CONTROLLERS`): an `atlas_id` on each schema, and routes for the three writes D-45 sends to the older API | newer API | [verified by reading] `src/Glpi/Api/HL/Controller/AbstractController.php`, `Router.php` |
| **Custom asset types** (GLPI core, *Setup → Asset definitions*) | custom fields, but only on types defined there, not on Computer and the other built-in ones | newer API (`Assets/Custom/{type}`) | [verified by reading] |
| **No extension** | Atlas's map, and `atlas:<id>` in the comment | either | [verified] |

**Tried on GLPI 12.0.3** (dev stack, 2026-12-16) **[verified]**: Fields 1.25.1 (release archive SHA-256
`c61777327192c651617dabf30dedffaf673f9c7ef1d5353b920d94d2f51380f5`) installs and activates from the console
(`bin/console plugin:install fields`, `plugin:activate fields`). A container *Atlas* (type `dom`: shown in the item's main
form) with one text field *Atlas id* on Computer, Peripheral and Supplier was created through the older API as `glpi`;
`atlas-sync` (profile Admin) may not create containers, which is right for the sync's user. As `atlas-sync`, the older API
then wrote `atlasidfield` on a Computer, a Supplier and a new Peripheral, and found each by it (search option *Atlas - Atlas
id*, `contains`; `equals` found nothing on a text field). The newer API's Computer has no such property, as the plugin says.
Two things to know: a field created through the API is read-only by default (`is_readonly`), and a read-only field also
refuses the API's writes, so it has to be writable; and every profile gets write on a new container, so keeping people from
editing the id means a profile of its own for `atlas-sync`.

*Decided* (G-3): the Fields plugin, a container *Atlas* with the field *Atlas id* on the item types the sync writes
(Computer, Peripheral, Supplier, Software, DatabaseInstance, Cluster); the field and the profile rights set up by
`provision.php`, the plugin pinned to 1.25.1 and its checksum. It is maintained by GLPI's makers, needs no code of ours and
shows the id on the form; the sync already uses the older API for three writes (D-45), so it adds no new kind of access. A
plugin of our own would also remove the older API, but it is PHP code to keep working with every GLPI release; worth it only
if the older API goes away.

### Types (D-83)

| Atlas | GLPI | | |
|---|---|---|---|
| a host's, equipment's or service account's **type** | its name is GLPI's type (`Dropdowns/ComputerType`, `Dropdowns/ClusterType`, `Dropdowns/NetworkEquipmentType`, `Assets/Custom/EquipmentType`, `Assets/Custom/AccountType`), added by name like every term; without a type, the kind's name as before | the GLPI class (Computer, Cluster, network device, PDU, Equipment, Account) stays the kind's: the type behaves as it | [verified] (a host's computer type on GLPI 12.0.3) |
| a data store's type | nothing: a database instance has no type in Atlas's mapping | | [verified by reading] |
| characteristics | nothing yet | | |
