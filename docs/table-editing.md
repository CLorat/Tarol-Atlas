# Editing lists as tables (D-120)

The owner (2026-12-21): *"I think we should be able to change some models where it makes sense in a table style manner. So
for example for interfaces, so we are way faster with updating and such."*

This is the design, and what the first step (interfaces) built. Further lists follow only after the owner has seen it.

## 1. Which lists

A table pays off where there are many alike rows whose cells are short values, references or choices, and where people
update several rows in one sitting (after a workshop, from a spreadsheet, an inventory).

| List | Why a table | Cells | First? |
|---|---|---|---|
| **Interfaces** | many rows, all short values; ports, protocols, data and owners are checked in bulk | name, how, ends, protocol, ports, purpose, data, performer, frequency, owner | **built (this step)** |
| Applications | the longest inventory; owner, maker, state and system are often fixed in bulk | name, system, owner, manufacturer, version, state | next, if wanted |
| Devices, data stores, hosts | same shape as applications | name, system or space, owner, type, maker | after applications |
| Data categories (GDPR) | personal, special, whose: three columns ticked per row | name, personal, special, subjects | short list, quick win |
| Firewall rules | recorded from an export, row by row | from, to, ports, action, purpose, interfaces | with paste, a big win |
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
| From, to | none: the model has no command that changes an interface's ends (question T-1) | shown greyed; editing says so |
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
| **An editable table**: cells bound to commands, row drafts, refusals at cells, paste | none (`ChangeForm` is one form, one command) | built in Atlas (`InterfaceTable.svelte`, `interfacetable.ts`), **upstream suggestion 87** |
| **A list row's version** | lists carry no version | the view is read when a row's edit starts; **upstream suggestion 88** |
| **Inputs for a cell** (no visible label, compact) | `TextField`, `Select`, `Combobox` always draw their label | native inputs named by column and row, styled with the tokens; **upstream suggestion 89** |
| Another person's change while the table is open | no push in Atlas yet | *Reload* (suggestion 46) |
| More than 200 rows | a list's page is at most 200 rows | the table shows the first 200, as Atlas's other pages of their own (13 interfaces today); `DataTable` over a `list` with *Load more* once the table moves upstream |

The Atlas parts are written against public APIs only and know nothing of interfaces outside `interfacetable.ts`'s column
list and command map, so they can move upstream as a generic component (like the graph canvas, suggestion 86).

## 8. Size

Measured with `pnpm build` before and after (`main` d331e17 → this step):

| Chunk | Before | After | Added |
|---|---|---|---|
| `index` (the app) | 242.59 kB, 69.54 kB gzip | 264.44 kB, 76.68 kB gzip | **+21.9 kB, +7.1 kB gzip** |
| `framework` | 197.09 kB, 67.89 kB gzip | 197.16 kB, 67.93 kB gzip | +0.07 kB (DataTable and MenuButton were already in) |
| `index.css` | 24.96 kB, 4.86 kB gzip | 26.50 kB, 5.13 kB gzip | +1.5 kB, +0.3 kB gzip |

## 9. The model change

The *Interfaces* list gains the **purpose** column (list version 4), so the table can show and edit it without reading every
view. The default list page shows it too.

## 10. Questions for the owner

* **T-1 Change an interface's ends?** There is no command for it; today one retires the interface and adds a new one. A
  command *Reconnect* (both ends, the same guards as *Add*) would make *From* and *To* editable in the table. Recommendation:
  yes, as its own small step.
* **T-2 Which list next?** Recommendation: applications, then data categories (a quick one), then firewall rules with paste.
* **T-3 Retire from the table?** Recommendation: not in a cell; a *Retire* item in the row's menu with a confirmation.
* **T-4 The purpose on the default list?** It now shows there too (section 9). Recommendation: keep it; the alternative is a
  second list only for the table.
