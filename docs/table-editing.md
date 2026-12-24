# Editing lists as tables (D-121)

The owner (2026-12-21): *"I think we should be able to change some models where it makes sense in a table style manner. So
for example for interfaces, so we are way faster with updating and such."*

This is the design, and what the first step (interfaces) built. Further lists follow only after the owner has seen it.

## 1. Which lists

A table pays off where there are many alike rows whose cells are short values, references or choices, and where people
update several rows in one sitting (after a workshop, from a spreadsheet, an inventory).

| List | Why a table | Cells | First? |
|---|---|---|---|
| **Interfaces** | many rows, all short values; ports, protocols, data and owners are checked in bulk | name, how, ends, protocol, ports, purpose, data, performer, frequency, owner | **built (this step)** |
| Applications | the longest inventory; owner, maker, state and system are often fixed in bulk | name, system, manufacturer, version, hosts, frameworks, characteristics, owner | **built (TE3, §11)** |
| Devices, data stores, hosts | same shape as applications | name, system or space, owner, type, maker | devices and hosts **built (§14, §15)** (the owner, 2026-12-22) |
| Data categories (GDPR) | personal, special, whose: three columns ticked per row | name, personal, special, subjects | **built (TE4, §12)** |
| Firewall rules | recorded from an export, row by row | from, to, ports, action, purpose, interfaces | **built (TE5, §13)** |
| Fulfilment (requirement × asset) | a matrix filled in during an audit | state, day, note, evidence | its own shape (a matrix), later |

Not as tables: anything with long text or nested records (policies, scopes, risks with their per-regime judgement, process
flows), and the configuration lists that have a handful of rows.

## 2. A cell is a command

Every change stays an event, made by the command the model already has, so guards, validation and the history work as
they do for the forms:

| Cell | Command | Event |
|---|---|---|
| Name | *Rename* (`RenameInterface`) | `Renamed` |
| How, protocol, ports, purpose, data, performed by (team, role), how often | *Change* (`ChangeInterface`), with the row's other values as they are | `Changed` |
| Owner | *Change owner* (`ChangeInterfaceOwner`) | `OwnerChanged` |
| From, to | *Reconnect* (`ReconnectInterface`, D-122, the owner's T-1) with both ends, the unchanged one as it is | `Reconnected` |
| *Retire…* in the row's menu, after a confirmation (D-122, T-3) | *Retire* (`RetireInterface`) | `Retired`; the row leaves the table of active ones, a retired row can't be edited |
| A new row | *Add an interface* (`AddInterface`) once name, ends, purpose, data and owner are filled in | `Added` |

* **Saved when kept.** Enter, Tab or leaving the cell keeps it, and the row's changed cells are sent at once. A cell set to
  what it was sends nothing (`skip when` in the model does the same on the server).
* **One event per kept cell.** *Change* takes all of its fields, so the table sends the others as the view has them; only the
  kept cell differs. Renaming and changing the owner are their own commands.
* **Guards decide, per row.** A refusal is placed where it belongs: a field error (400) at its column (an end's four model
  fields at its one column), a coded refusal at the input the model maps it to (`errorFields`, e.g. a taken name at
  *Name*), anything else under the row's name. The row keeps its changed cells as a **draft** (shaded) until the next kept
  cell sends it again. So a change that needs several cells at once works naturally: *How* → *E-mail* is refused at
  *Performed by* ("A manual interface names who carries it out"), the person picks a team there, then it is refused at
  *How often*, they pick *Daily*, and one `Changed` event carries all three.
* **Discard.** *Not saved → Discard my changes* drops a row's draft.

Screenshot: [a refused cell](screenshots/table-interfaces-refused.png).

## 3. Relations in a cell

* **Ends** (a device, an application, a data store, or an external system): a text box with a list of every component's
  name (`<datalist>`), matched by name; an external system is written `External: its name`, which is also how the cell shows
  it, so what is copied pastes back. A name that matches nothing, or several, is refused at the cell with a hint.
* **Team, role, how, how often**: a select of what is in use (a disbanded team or retired role can't be chosen; the server
  refuses it too).
* **Data** (a list of categories): a short list of boxes in the cell; written `A; B` when pasted.

## 4. Keyboard and paste

* The table is DataTable's grid: arrow keys, Home/End, Ctrl+Home/End, Page Up/Down move between cells; it is one tab stop.
* **Enter**, **F2** or typing a character opens a cell (typing replaces the text). **Enter** keeps it and goes down, **Tab**
  keeps it and goes right (Shift+Tab left), **Escape** drops it. **Delete** empties a cell that may be empty.
* **Paste** a range from a spreadsheet (tabs and line breaks, quoted cells as Excel and LibreOffice copy them) into a cell:
  the cells from there on are filled, column by column, and rows past the last are added as new rows. Each row is then sent
  as above; a cell that can't be read is marked and the rest of the row still goes. Screenshot:
  [two rows pasted](screenshots/table-interfaces-paste.png): one added, one kept as a draft because a manual interface needs
  its frequency.

## 5. Concurrency

A list row carries no version, so a row's edit starts by reading the interface's view (values and version; ETag-cached).
Each command is sent with `If-Match`; a stale version (409 `Stream.VersionConflict`) shows under the row's name: *Someone
else changed it while you edited. Yours are kept: save them again over theirs, or discard them.* *Save again* reads the view
again and sends the draft on top of the new version, so only the cells the person changed are sent over someone else's.
Screenshot: [a stale row](screenshots/table-interfaces-stale.png). Another person's change shows after *Reload*, as everywhere
in Atlas (no push yet, upstream suggestion 46).

## 6. Roles

The table is for those who may *Change* an interface (`editor`). The list page shows them *Edit as table*
([screenshot](screenshots/table-interfaces-link.png)); a viewer sees the plain list, without the link, and
`#/interfaces/table` shows them the plain list too. Hiding is cosmetic: the server refuses a viewer's command (403).

## 7. What the frameworks give, and what is missing

| Needed | Tarol-Svelte / Tarol-Net today | In this step |
|---|---|---|
| A grid with keyboard navigation | `DataTable` (WAI-ARIA grid, one widget per cell, focus kept by row key, virtual above 400 rows) | used as it is |
| Send a command, its version, read its refusal | `client.change` with `expectedVersion`, `Result.violation` | used as it is |
| Where a coded refusal belongs | `errorFields` of the generated screens | used as it is |
| Read again after one's own change | the client's `onChange`, queries revalidate | used as it is |
| **An editable table**: cells bound to commands, row drafts, refusals at cells, paste | none (`ChangeForm` is one form, one command) | built in Atlas (`InterfaceTable.svelte`, `interfacetable.ts`), **upstream suggestion 88** |
| **A list row's version** | lists carry no version | the view is read when a row's edit starts; **upstream suggestion 89** |
| **Inputs for a cell** (no visible label, compact) | `TextField`, `Select`, `Combobox` always draw their label | native inputs named by column and row, styled with the tokens; **upstream suggestion 90** |
| Another person's change while the table is open | no push in Atlas yet | *Reload* (suggestion 46) |
| More than 200 rows | a list's page is at most 200 rows; `all()` follows the pages to the end (Tarol-Svelte 0.8.0-beta.2) | the table and the lists its cells name are read whole (D-130), up to 5,000 rows each, and the page says so when a list is longer; `DataTable` over a `list` with *Load more* once the table moves upstream |

The Atlas parts are written against public APIs only and know nothing of interfaces outside `interfacetable.ts`'s column
list and command map, so they can move upstream as a generic component (like the graph canvas, suggestion 86).

## 8. Size

Measured with `pnpm build` before and after (`main` 34383df → this step):

| Chunk | Before | After | Added |
|---|---|---|---|
| `index` (the app) | 249.29 kB, 71.68 kB gzip | 271.14 kB, 78.91 kB gzip | **+21.9 kB, +7.2 kB gzip** |
| `framework` | 197.12 kB, 67.90 kB gzip | 197.17 kB, 67.94 kB gzip | +0.05 kB (DataTable and MenuButton were already in) |
| `index.css` | 25.65 kB, 4.99 kB gzip | 27.19 kB, 5.25 kB gzip | +1.5 kB, +0.3 kB gzip |

## 9. The model change

The *Interfaces* list gains the **purpose** column (list version 4), so the table can show and edit it without reading every
view. The default list page shows it too.

## 10. The owner's answers (2026-12-22)

* **T-1 Change an interface's ends? Yes.** A command *Reconnect* (both ends, the same guards as *Add*) makes *From* and *To*
  editable in the table; built in TE2 (D-122). The same ends again are recorded too: the model can't compare two optional
  values (upstream suggestion 91), so the table sends *Reconnect* only when an end changed.
* **T-2 Which list next? Yes, as recommended:** applications (TE3), then data categories (TE4), then firewall rules with paste
  (TE5). The interfaces table is merged first so the owner can try it while the others are built.
* **T-3 Retire from the table? Yes:** a *Retire…* item in the row's menu, with a confirmation; built in TE2 (D-122,
  [screenshot](screenshots/table-interfaces-retire.png)). The row's menu also opens the interface's page.
* **T-4 The purpose on the default list? Yes,** it stays there.

## 11. Applications, and one table for every list (TE3, D-123)

The table is now one component over a **spec per list** (`ui/src/lib/table/`): `engine.ts` holds the rules every table shares
(cells to commands, drafts, refusals at cells, paste, the column kinds), `EditTable.svelte` draws a table from a spec and
`TablePage.svelte` its frame. `interfacetable.ts` and `applicationtable.ts` are the specs: their columns (text, one of a
list, several of a list, a name typed with suggestions), the command that owns each column, the creating command and the
cells a new row needs. A further list is a spec and a page of about 50 lines.

**Applications** (`#/applications/table`, *Edit as table* on *Applications*, [screenshot](screenshots/table-applications.png)):

| Cell | Command | Event |
|---|---|---|
| Name | *Rename* | `Renamed` |
| Part of (the technical system) | none: no command moves an application; fixed once added, a new row names it by typing | — |
| Manufacturer | *Manufacturer* (`SetApplicationMaker`); it can't be emptied once set (the model's input is required) | `MakerSet` |
| Version | *Change*, with the maker as noted and the description as the view has them | `Changed` |
| Runs on, built on, characteristics | their *Assign* commands, each its own, boxes in the cell, `A; B` when pasted | `HostsAssigned`, `FrameworksAssigned`, `CharacteristicsAssigned` |
| Owner | *Change owner* | `OwnerChanged` |
| A new row | *Add an application* once name, system and owner are in (in use); manufacturer, hosts, frameworks and characteristics follow as their own commands on the new application | `Added`, then each |

A click on another cell while one is open now keeps the open one and opens the clicked one (before, the first cell took the
focus back and closed the second); Enter keeps the boxes of a list too.

Size: the app chunk grows by +6.3 kB (+1.7 kB gzip) over TE2 (272.96 → 279.29 kB) for applications and the shared parts.

## 12. Data categories (TE4, D-124)

`#/data-categories/table` (*Edit as table* on *Data categories*, [screenshot](screenshots/table-data-categories.png)):

| Cell | Command | Event |
|---|---|---|
| Name | *Rename* | `Renamed` |
| Personal data, special category (Art. 9), data subjects | *Classify*, the three together | `Classified` |
| A new row | *Add a data category* once it has a name, with its classification | `Defined` |

A new column kind, **yes or no** (`checkColumn`): a box in the cell, shown and copied as *Yes*/*No*, pasted also as
true/false, ja/nein, 1/0 or x. The model's rules on the classification decide per row: a special category without personal
data is refused at *Special category*, then personal data without subjects at *Data subjects*, the row keeping its draft;
once all three are in, one `Classified` carries them. The description is not a column (not on the list); it stays as it is.

## 13. Firewall rules, with paste (TE5, D-125)

`#/firewall-rules/table` (*Edit as table* on *Firewall rules*, [screenshot](screenshots/table-firewall-rules.png)):

| Cell | Command | Event |
|---|---|---|
| Name | *Rename* | `Renamed` |
| Firewall | none: no command moves a rule to another firewall; fixed once recorded, a new row names it | — |
| Action, from, to, ports, purpose | *Change*, together | `Changed` |
| Serves (interfaces) | *Serves* (`AssignRuleInterfaces`) | `InterfacesAssigned` |
| A new row | *Record a rule* once name, firewall, from and to are in | `Recorded` |
| *Remove…* in the row's menu, after a confirmation | *Remove* | `Removed` |

**From** and **to** are one cell each, as an interface's ends are: *Any*, *Outside (external)*, or a zone's or a segment's
name, which the model holds as a scope and a zone or a segment (exactly one, its guards `SourceUnclear` and
`DestinationUnclear` decide as in the form). A name that is a zone and a segment alike is refused as ambiguous.

**A rule export pastes in as rules:** the columns in the table's order (name, firewall, action, from, to, ports, purpose,
serves), one rule per line, into the first cell of a new row. Each row that reads is recorded at once; one that doesn't keeps
its reason at the cell and waits as a draft to be fixed or discarded.

The *Firewall rules* list gains the zones and segments, the purpose and the interfaces (list version 2, a model test that the
row holds them, which failed once with the projection broken on purpose). A table's menu says *Remove* where the model
removes rather than retires (`ending` in the spec).

## 14. Devices (D-126)

The owner (2026-12-22): *"do hosts and devices as tables too"*. `#/devices/table` (*Edit as table* on *Devices*,
[screenshot](screenshots/table-devices.png)):

| Cell | Command | Event |
|---|---|---|
| Name | *Rename* | `Renamed` |
| Part of (the technical system) | none: fixed once added (no command moves a device) | — |
| Kind, model, where (a space, typed by name) | *Change*, together, with the maker as noted and the description as the view has them | `Changed` |
| Manufacturer | *Manufacturer* (`SetDeviceMaker`) | `MakerSet` |
| Segments | *Segments* (`AssignDeviceSegments`) | `SegmentsAssigned` |
| Owner | *Change owner* | `OwnerChanged` |
| A new row | *Add a device* once name, system and owner are in; manufacturer and segments follow | `Added`, then each |

The *Devices* list gains the segments (version 4), with a model test that its row holds them (it failed once with the
projection broken on purpose).

## 15. Hosts (D-127)

`#/hosts/table` (*Edit as table* on *Hosts*, [screenshot](screenshots/table-hosts.png)):

| Cell | Command | Event |
|---|---|---|
| Host name | *Rename* | `Renamed` |
| Kind | none: fixed once added (no command changes a host's kind); a new row chooses it | — |
| Type | *Set the type*; one of another kind is refused at the cell (`HostTypeBehaviour`), and once set it can't be emptied | `Typed` |
| Operating system | *Change*, with the description as the view has it | `Changed` |
| Runs on, where, provider | *Move*, together, with the region as the view has it, so the rules per kind decide at the cell they name (a virtual machine runs on a host, only a physical server stands in a space, a cloud instance stands nowhere) | `Moved` |
| Segments | *Segments* | `SegmentsAssigned` |
| IP address | *IP address* | `AddressSet` |
| Owner | *Change owner* | `OwnerChanged` |
| A new row | *Add a host* once name and owner are in (and the kind's rules hold); type, segments and IP address follow | `Added`, then each |

Cluster membership, the cluster's manager, dependencies on equipment and characteristics stay on the host's page. The
table reads a list of its own, *HostTable* (on no screen), with the segments and the IP address: added to the *Hosts* list
they made it too wide for 1440 px (D-30, its e2e test failed). A model test checks that its row holds them (it failed once
with the projection broken on purpose).
