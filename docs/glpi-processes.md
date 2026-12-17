# Processes in GLPI, and what a host's restart touches: an investigation

The owner asked (2026-12-17): "Check if we can add a new asset type *Process* to GLPI so we could see processes there, and
then see: if we restart this host, IT impacts this process."

**Built** (2026-12-17): the owner, on this investigation: "follow recommendation and implement". Option A is in the sync
(D-67: `provision.php`, `GlpiMappings.BusinessProcess`, the impact relations in `GlpiSync`, the list `GlpiProcesses`; the row in
[glpi-mapping.md](glpi-mapping.md)). The open questions below were answered with the defaults this doc suggests, and
are still open for the owner to change: P-1 processes in GLPI (A), Atlas's own view (D) not built; P-2 every process; P-4 a
part system affects its whole; P-5 the older API for impact relations, as the go for A implies; P-7 no spaces or roles.
Decided by the owner (D-77): **P-3** only needs of importance *Needed*; **P-6** the sync removes an impact relation it wrote
once Atlas no longer has its reason, and never one it didn't write.

The investigation that led to it follows; it was written before the build. It was tried on **GLPI 12.0.3 with
Fields 1.25.1**, set up as `deploy/glpi` sets it up (compose stack, `install-fields.sh`, `provision.php`), on 2026-12-17.
Claims are labelled **[verified]** (tried on that GLPI), **[verified by reading]** (GLPI's source in the image) or
**[unverified]**.

![The impact analysis of a Computer in GLPI 12.0.3: srv-tms-01 → TMS app (Software) → TMS (Appliance) → the processes Line
haul and Inbound goods HAM](screenshots/glpi-process-impact.png)

*The Computer's Impact analysis tab, with the relations written through the older API. The two processes are items of a
custom asset type Process **[verified]**.*

## Answers

### 1. Can GLPI 12.0.3 have an asset type "Process"? Yes

* GLPI 12 has **custom asset definitions** (`Glpi\Asset\AssetDefinition`, *Setup → Asset definitions*). A definition named
  `Process` with the capacities *Impact analysis* and *History* was created through the **older API** as the Super-Admin
  `glpi`: `POST apirest.php/Glpi%5CAsset%5CAssetDefinition` **[verified]**. As `atlas-sync` (Admin's rights) the same call
  answers "You don't have permission" **[verified]**: a definition is configuration, which Admin may not change. The
  **newer API has no route for definitions**: neither 2.3's nor 3.0's OpenAPI document names one, and `AssetDefinition`
  appears in the API code only where `CustomAssetController` lists the definitions **[verified]**. So a definition belongs
  in `provision.php` (GLPI's own classes, as for the Fields block), not in the sync.
* A new definition gives **no profile any right** on its items (`profiles` is `[]`) **[verified]**. Rights are set on the
  definition (`profiles`: `{"profile id": rights}`); with Super-Admin, Admin and *Atlas sync* at 31 (read, update, create,
  delete, purge) and Read-Only at 1, the next OAuth token of `atlas-sync` could use the type **[verified]**.
* The **newer API creates and reads items** of the type: `GET /api.php/v3/Assets/Custom/` lists `Process`, `POST
  /Assets/Custom/Process` with `name` and `comment` created *Line haul*, `GET` returned it with `group_tech`, `location`,
  `status`, `type` and the other asset fields **[verified]**. Routes for its types and models exist as well
  (`/Assets/Custom/ProcessType`, `…Model`) **[verified by reading the OpenAPI document]**. GraphQL has `CustomAsset_Process`
  **[verified]**.
* The **Fields plugin takes the type**. The class is `Glpi\CustomAsset\ProcessAsset`. Added to the block *Atlas* the way
  `provision.php` adds a type (update `itemtypes`, `generateTemplate`, `install`, `addField`), the item's form shows *Atlas
  id*. The older API wrote `atlasidfield` on an existing Process (`PUT`) and on a new one (`POST` with the id), and the
  older API's search found a Process by it (search option 76666 *Atlas - Atlas id*, `contains`, `withindexes`) **[verified]**.
  It works the way it does on Computer and Appliance (D-48, D-55).
* What a Process looks like in GLPI: it sits in the *Assets* menu, and its form has the asset's fields: serial number,
  inventory number, UUID, model, manufacturer, user. A definition can choose which fields its form shows (`fields_display`)
  **[verified by reading]**, not tried.

### 2. Can impact analysis link Computer / Appliance / Software → Process? Yes, through the older API

* The capacity *Impact analysis* registers the custom type for impact analysis and switches it on in the impact setting
  (`Impact::CONF_ENABLED`, `HasImpactCapacity::onCapacityEnabled`) **[verified by reading]**. After the definition was
  created, the enabled types were GLPI's default 16 plus `Glpi\CustomAsset\ProcessAsset` **[verified]**.
* **Impact relations are written through the older API only.** `ImpactRelation` has no route in the newer API (2.3 or
  3.0) and no GraphQL type **[verified]**. The older API as `atlas-sync` added Computer → Software, Software → Appliance
  and Appliance → Process (`POST apirest.php/ImpactRelation` with `itemtype_source`, `items_id_source`,
  `itemtype_impacted`, `items_id_impacted`), listed them and deleted one **[verified]**. It refused a second identical
  relation, a relation to a missing Process and one to a Location (a type not switched on for impact) **[verified]**.
* **The graph is transitive.** GLPI's `Impact::buildGraph` from the Computer returned Computer → Software → Appliance →
  both Processes, all marked as impact (forward). The Computer's *Impact analysis* tab draws the same, as the screenshot
  shows **[verified]**. That answers "if this host restarts, these processes are affected" on the host's page in GLPI.
* **Being an item of an Appliance is not an impact.** A Computer put into the Appliance with `Appliance_Item` (D-56) had
  a graph of itself alone **[verified]**. So the sync would have to write impact relations next to the Appliance items it
  already writes. A relation holds only its source and its impacted item (the older API lists `itemtype_source`,
  `items_id_source`, `itemtype_impacted`, `items_id_impacted` and an empty name) **[verified]**: the graph says what depends
  on what, not how much or for how long.

## Options

### A. Process as a custom asset type, with impact relations (recommended)

What the owner asked for, and it works on 12.0.3. The GLPI user opens a host and sees, on its *Impact analysis* tab, the
software, systems and processes behind it. A ticket on a Process is possible (custom assets can be ticket items when the
definition allows it **[unverified]**).

Costs: impact relations are a fifth kind of older-API write, after D-45's three, D-54 and D-62's read; the definition needs a
Super-Admin, so `provision.php` creates it; the type sits among the assets and its form shows asset fields that mean
nothing for a process (until `fields_display` hides them).

### B. Process as an Appliance of a type *Process*

No new type: Appliances are in impact analysis by default, and the block *Atlas* already has Appliance. But a process
Appliance sits in the same list as the systems' Appliances, and D-55 / G-1 made an Appliance mean one technical system, so
every count of Appliances, and the units read back (G-1), would have to leave the process ones out. Impact relations would
still go through the older API. Not recommended: it saves only the definition, and it blurs G-1.

### C. Processes as a Fields dropdown on the Appliance

A multi-select *Processes* in the block *Atlas* on each Appliance. Shows on the system which processes need it, but **not
in impact analysis**: a host's page would not show the processes, which was the question. Cheap, and no further older-API
write, since the Atlas id is already written there.

### D. Processes in Atlas only; Atlas shows the impact itself

Atlas already knows the chain: host → the applications and data stores that run on it → their technical system → the
processes with a `SystemNeed` on it (and its importance and C/I/A). A host's page in Atlas could list "if this host stops:
these systems, these processes, how much each needs it", with no GLPI change. Possible on its own or next to A; GLPI would
then show the same picture to the people who work in GLPI.

**Recommendation: A, with D later if the owner wants the answer in Atlas too.** Only A answers the question in GLPI.

## What the sync would have to change for A

1. `provision.php`: create the definition `Process` (label *Process*, *Geschäftsprozess* as translation if wanted) with
   the capacities *Impact analysis* and *History*, rights for *Atlas sync* (create, update, read) and read for the other
   profiles; add `Glpi\CustomAsset\ProcessAsset` to the item types of the block *Atlas*. Idempotent, as the rest of it.
   Note: the definition's `system_name` makes the class name, so it cannot be renamed later without a new type.
2. `docs/glpi-mapping.md`: a row *BusinessProcess → custom asset Process*: `name`, `comment` ← description, `group_tech`
   ← the owner team's Group, the *Atlas id* `atlas:BusinessProcess:<id>`, *Retired* when retired (the status's visibility
   then includes the type). A process's area and domain into the comment or a Process *type* (the definition's own types).
3. The sync: Process items through the newer API (`/Assets/Custom/Process`), the Atlas id through the older API as for
   the other types (search option of the field; it was 76666 here, so look it up rather than fix it).
4. The sync: **impact relations** through the older API, kept like the Appliance items (D-56): add what's missing, remove
   what Atlas no longer says, found by their source and target, since a relation cannot carry the Atlas id (it has no
   form, and the block *Atlas* is on assets). Which relations:
   * each part of a system (Computer or Cluster of a host, Software, DatabaseInstance, Peripheral) → the system's Appliance;
   * a part system's Appliance → its parent's (if the owner wants an outage to climb up the tree);
   * a system's Appliance → each process with an active `SystemNeed` on it (perhaps only importance *Needed*).
   Relations made by hand in GLPI between items the sync doesn't own stay; a relation the sync would add that already
   exists is left alone.
5. A to-do when a relation is refused (a missing item, a type not switched on), as for the other refusals (D-47).
6. A test that fails once on purpose for the relations (GlpiFixture), as for every check.

## Open questions for the owner

* **P-1** Do you want processes in GLPI at all (A), or is it enough that Atlas shows "if this host stops, these processes"
  (D)? Or both?
* **P-2** Which processes: all active ones, or only those that need a technical system?
* **P-3** Which needs become impact: every active `SystemNeed`, or only importance *Needed*?
* **P-4** Should an outage climb from a part system to its parent system?
* **P-5** Are you fine with a fifth kind of older-API write (impact relations), next to D-45, D-54 and D-62?
* **P-6** May the sync remove an impact relation it wrote when Atlas no longer has the need, and leave all others
  (made by hand) alone?
* **P-7** Should the other needs go into GLPI's impact too: a space (Location is not an impact type by default, but can be
  switched on) or a role (Group, same)?

## How it was tried

The compose stack of `deploy/glpi` (GLPI 12.0.3, MariaDB 11.8.9), `install-fields.sh` and `provision.php` as they are on
`main` (2de36da); then, by hand: the definition through the older API as `glpi`, the Fields type through a small PHP script
using `provision.php`'s steps, the items through the newer API as `atlas-sync`, the Atlas id and the impact relations
through the older API as `atlas-sync`, the graph through `Impact::buildGraph` and the Computer's page in a browser. None of
it is in the repository; the stack was thrown away afterwards.
