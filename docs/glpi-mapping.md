# Atlas and GLPI: what maps to what

Step 2 of the GLPI work (plan row G, D-44): which Atlas item becomes which GLPI item, what is synced and what stays in Atlas,
where the Atlas id lives in GLPI, how a system that is a kind meets GLPI's units, which GLPI fields Atlas lacks, and the open
questions (G-1 …). Nothing here is built yet: the sync is step 3, new Atlas fields step 4, both after the owner's answers.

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
hold) without a write.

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
* **An end** in Atlas (retired, closed, disbanded, ended) is never a delete. The sync sets GLPI's **status** to a status
  named for it (`Retired in Atlas`, a State, **[verified]**) where the item has one, and otherwise adds `Ended in Atlas on …`
  to the comment. Putting an item in GLPI's trash (`is_deleted`, **[verified]**: still readable, still listed unless filtered)
  or deleting it needs a rule the owner sets (G-4).
* **An item that exists in GLPI but not in Atlas** (found by the agent, or entered by hand) is left alone; the to-do view lists
  it as "in GLPI only" for someone to decide.

## Item by item

Legend: **→** Atlas writes it; **←** Atlas reads it back for display only; **Atlas only**: not synced, with the reason.

### Places

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Organisation | Entity *Root entity* (`Administration/Entity`) | not synced: one organisation, one root entity; name and address stay as entered in GLPI (G-7) | [verified by reading] |
| Site | Location (`Dropdowns/Location`), top level | → `name`, `address`, `comment` ← description, `code` ← key. Categories, owner team and state: Atlas only (Location has no type, group or status); a closed site gets `Closed in Atlas` in its comment | [verified] |
| Space | Location under its site's, or under its parent space's | → `name`, `parent`, `comment`, `code`; GLPI builds `completename` (`Hamburg Hub > Cold store`). A mobile space (a trailer fleet) is a Location under its home site. Type, protection level, fleet size: Atlas only | [verified] |
| SiteCategory, SpaceType | — | Atlas only: GLPI's Location has no type; the type's name can go into the comment | [verified by reading] |

### People and organisation

| Atlas | GLPI | Fields | |
|---|---|---|---|
| Team | Group (`Administration/Group`) | → `name`, `comment` ← description, `code` ← key. As **technical group** (`group_tech`) of every item the team owns **[verified]**. Mail, chat, phone, on-call: Atlas only (Group has no such fields) | [verified] |
| ManagementRole | — | Atlas only: GLPI's profiles are permissions, not management roles; no person holds a role in Atlas yet (D-24) | [verified by reading] |

### Suppliers

| Atlas | GLPI | Fields | |
|---|---|---|---|
| VendorKind | Supplier type (`Dropdowns/SupplierType`) | → `name` | [verified] |
| Vendor | Supplier (`Management/Supplier`) | → `name`, `type` ← kind, `comment` ← description and key. Managing team, areas served, personal data, derived criticality: Atlas only (version 3.0's Supplier has name, type and comment only) | [verified] |
| Contract | Contract (`Management/Contract`) | → `name` ← subject, `number` ← key, `date_begin` ← starts, `duration` (months) ← starts to ends, `notice_period` (**months**) ← notice days rounded up to months, `renewal_type` ← auto-renewal (1 tacit, 0 never; `Contract::RENEWAL_*`), `comment` ← description and DPA yes/no. What it covers → contract links on the covered items (`/Assets/{type}/{id}/Contract`, **[verified]** on an Appliance). **Its vendor cannot be linked**: version 3.0 has no endpoint for GLPI's contract–supplier link (G-6). Requirements answered, owner team: Atlas only | [verified] |

Days and months: GLPI counts a contract's duration and notice in whole months; Atlas keeps days and dates. The sync rounds
notice up (90 days → 3 months, safe side) and writes the exact end date into the comment when the term is not whole months.

### Technical systems and their parts

| Atlas | GLPI | Fields | |
|---|---|---|---|
| SystemType | Appliance type (`Dropdowns/ApplianceType`) | → `name` | [verified] |
| TechnicalSystem | **Appliance** (`Assets/Appliance`) | → `name`, `external_id` ← key, `type` ← system type, `location` ← located in, `group_tech` ← owner team, `comment` ← description; vendor → Infocom `supplier` (`/Assets/Appliance/{id}/Infocom`); the protection Atlas derives → Infocom `business_criticity` (a dropdown named for Atlas's levels); a parent system → the part is an item of the parent's Appliance (`/Assets/Appliance/{id}/Appliance`). ISO 27001 relevance, C/I/A, units: Atlas only (G-1, G-2) | [verified]; parent link [verified by reading] |
| Host, kinds physical and virtual | Computer (`Assets/Computer`), type *Physical server* / *Virtual machine* | → `name`, `type` ← kind, `location` ← space, `group_tech` ← owner, `comment`; key in `otherserial` if G-3 says so; item of each system's Appliance whose applications run on it (`/Assets/Computer/{id}/Appliance`). A VM's host → GLPI's virtualization list on the hypervisor (`/Assets/Computer/{id}/VirtualMachine`) | [verified]; VM link [verified by reading] |
| Host, kind cloud | Computer, type *Cloud instance*, provider → Infocom `supplier`, region → comment | as above | [verified] (Infocom on Appliance; same endpoint on Computer [verified by reading]) |
| Host, kind container platform | Cluster (`Management/Cluster`) | → `name`, `group_tech`, `comment`. GLPI 12.0.3 allows a cluster in an appliance, but version 3.0 has no endpoint for that link (G-6) | [verified by reading] |
| OperatingSystem | Operating system (dropdown) and an OS installation on the Computer | the installation is written **[verified]**, but **version 3.0 has no endpoint to create an operating system entry**, so the installation stays without a name unless the entry exists (G-6). End of support: Atlas only (GLPI has no such date) | [verified] |
| Device | **Peripheral** (`Assets/Peripheral`) | → `name`, `type` ← kind (`PeripheralType`), `manufacturer` ← vendor text, `model` ← model (`PeripheralModel`), `location` ← where, `group_tech` ← owner; item of its system's Appliance. Not GLPI's *Sensor* or *Generic device*: in version 3.0 those are hardware components inside a computer, not items of their own **[verified by reading]** | [verified] |
| Application | Software (`Assets/Software`) with a version (`/Assets/Software/{id}/Version`) ← release | → `name`, `manufacturer` ← vendor text, `comment`; runs on hosts → a software installation on each Computer (`/Assets/Computer/{id}/SoftwareInstallation`). Version 3.0 has no endpoint to put Software into an Appliance (G-6) | [verified] |
| DataStore, kind database | Database instance (`Management/DatabaseInstance`) on its host's Computer (`itemtype`, `items_id`) | → `name`, `version` ← technology, `comment`; one instance per host it runs on. No endpoint to put it into an Appliance (G-6) | [verified] |
| DataStore, kinds file share and object storage | — | Atlas only, or its system's comment: GLPI has no item for a share or a bucket | [verified by reading] |
| Interface, DataCategory | — | Atlas only: GLPI has no interface between applications; data categories have no counterpart | [verified by reading] |

### What stays in Atlas

Business domains and areas, processes, needs (`Need`, `SystemNeed`, `SpaceTypeNeed`), interested parties, requirements,
regimes and clauses, scopes, policies, objectives, management reviews, communications: the ISMS's own content. GLPI manages
assets and service; it has no place for why an asset matters. What GLPI gets from them is one number per system, the
**business criticality** Atlas derives from the processes that need it (above).

## Read back, for display only

| What | From GLPI | Shown in Atlas | |
|---|---|---|---|
| Units found | the Computers, Peripherals and others that are items of a system's Appliance, counted, and how many the agent found (`is_dynamic`) | next to the system's "units in use" (G-1) | [verified] that the links are readable one by one; a count per appliance needs a filter or the item list (step 3) |
| Open tickets per site | Tickets filtered by `location` and status | on the site's page | [verified by reading]: Ticket has `location` and `status` in 3.0 |
| Open tickets per item | — | not possible in version 3.0: Ticket has no item field and the ticket–item link has no endpoint | [verified by reading] |
| Last inventory | `last_inventory_update` on Computers | on the host's page | [verified] (field present, read-only) |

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
| Manufacturer as a dropdown | devices, applications, hosts | replace the free text `Manufacturer` with a list; GLPI's Manufacturer and Atlas's Vendor are not the same thing (a maker and a supplier) |
| Model as a dropdown, with product number | devices, hosts | the same for `DeviceModel` |
| Status (`State`, a configurable list) | assets, appliances, contracts | richer than in use / retired (e.g. *ordered*, *in repair*) |
| Location tree with room and building | sites, spaces | Atlas has it already as spaces; `room`, `building`, `town`, `postcode`, `country`, coordinates are finer than Atlas's single address |
| User in charge (`user_tech`) and user (`user`) | assets, appliances, software | name a person next to the team; Atlas has no people since D-24 |
| Environment (`ApplianceEnvironment`: production, test, …) | technical systems | tell production from test |
| Contract type, contract cost, renewal and invoice periods | contracts | categories and money; Atlas keeps neither |
| Supplier contact data (address, phone, website) | vendors | GLPI 12.0.3's API 3.0 does not expose them on Supplier either |
| Purchase and warranty (Infocom: purchase date, warranty end, order and invoice numbers, value) | hosts, devices | warranty due dates as Atlas due items |
| Network, IP addresses, domains, certificates | hosts | out of Atlas's scope so far |

## Open questions for the owner

Each with a recommendation; the sync (step 3) follows the recommendation unless the owner decides otherwise.

* **G-1 Units.** How does a system that is a kind meet GLPI's units? *Recommendation*: option 1, one Appliance per system;
  Atlas never creates units, GLPI's people (or a rule) link units into it, and Atlas shows their count next to its own.
* **G-2 Which systems go to GLPI.** All, or only those relevant to ISO 27001, or only IT? *Recommendation*: all systems in
  use; GLPI is the asset list for every supplier of assets, and ISO relevance stays an Atlas field.
* **G-3 Key on hosts and devices.** May Atlas write its id into the inventory number (`otherserial`) of the Computers and
  Peripherals it creates? *Recommendation*: no; keep the key in Atlas's map and the comment, and leave the inventory number to
  the people who label the hardware.
* **G-4 Ends.** What happens in GLPI when an Atlas item ends? *Recommendation*: status `Retired in Atlas` (or a comment line
  where there is no status), never the trash or a delete by the sync; GLPI's people move it to the trash when they want.
* **G-5 Items only in GLPI.** What happens to items in GLPI that Atlas does not know (found by the agent)? *Recommendation*:
  nothing automatic; the to-do view lists them, and someone adds them to Atlas or links them as units (G-1).
* **G-6 Gaps in GLPI 12.0.3's API 3.0.** It has no endpoint for: a contract's supplier, an operating system entry, Software,
  database instances and clusters inside an appliance, and the items of a ticket. *Recommendation*: leave them out of the
  first sync (a person sets them in GLPI, the to-do view says which), do not use the legacy REST API for them, and record each
  as a suggestion to GLPI; take them up when a GLPI release adds them.
* **G-7 Entities.** One organisation, one GLPI root entity? *Recommendation*: yes, everything in the root entity; Atlas's
  sites are locations, not entities.
* **G-8 Fields for step 4.** Which of the GLPI fields above should Atlas get? *Recommendation*: environment (production /
  test) on technical systems, and warranty end on hosts and devices (it becomes a due item); the rest only when needed.
* **G-9 When it runs.** On demand and on a schedule. *Recommendation*: on demand from the to-do view, and nightly; a dry run
  first each time, listing what would change.
