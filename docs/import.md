# Importing from an Excel workbook (D-146)

The page *Import* (Settings) takes in an Excel workbook with a sheet per topic: organisation, sites and spaces, processes,
vendors, IT, the network, data protection, compliance, governance. The empty workbook is offered on the page.

## For the person importing

1. Download the empty workbook and fill in the sheets you need from row 7 on; row 5 shows an example and is not imported. Other
   items are named as on their own sheet (`IT`, `HH/Serverraum`, `ISO/IEC 27001:2022/A.8.13`), several separated by `;`.
2. Choose the file on the page. Atlas reads it in the browser and says what is wrong with sheet, row and column. Nothing is
   written yet, and with a problem left nothing can be.
3. Press *Import*. Every row becomes the same commands as in the forms, under your name, one after another. What a guard
   refuses is listed with its row; the rest goes in. Stay on the page until it is done.

Atlas leaves an item it already has as it is: known by its name (a space by site and name, a clause by regime and code), a
row without a name by what it links (a need by its process and space). The
exclusions and interfaces of a scope go in only with the scope itself. So a corrected workbook can be chosen again. A retired
item doesn't count as there. The import adds; it never changes, retires or deletes what is there.

An import that stopped halfway (*Stop*, a closed tab) may have created an item without its further columns. *Finish an import
that stopped halfway* sends those of the items already there again. It replaces what somebody changed in Atlas since.

## What is checked when

| When | What |
|---|---|
| On choosing the file | every value's type and limits (the model's own rules), required cells, every name (in the workbook or in use in Atlas), names twice on a sheet, rows that need each other first |
| Shown as a hint | what the workbook's own check in column A says about cells that belong together; Atlas may refuse such a row |
| On importing | the model's guards (a virtual machine needs its host), the person's role |

## How it is built

| File | What |
|---|---|
| `ui/src/lib/import/xlsx.ts` | an .xlsx as sheets of cells; at most 20 MB, 300 MB unpacked |
| `ui/src/lib/import/topics.ts` | the sheets' topics in the order they go in, and how Atlas's own item is recognised |
| `ui/src/lib/import/rows.ts` | sheets as typed rows. The hidden row 3 names each column's command and input (`AddHost.name`); types and rules come from the generated client, labels from the sheet *Listen* |
| `ui/src/lib/import/plan.ts` | rows as commands in order, every name looked up, every problem |
| `ui/src/lib/import/run.ts` | sends the commands, each with its idempotency key; goes on after a lost connection |
| `ui/src/lib/import/Import.svelte` | the page |
| `ui/public/atlas-import.xlsx` | the empty workbook, built by `tools/import-template` |

**When the model changes** a command the workbook has: adjust `tools/import-template/topics.py` if a column is new, then run

```bash
pip install openpyxl
python3 tools/import-template/build.py
```

`ui/src/lib/import/plan.test.ts` fails while the workbook lacks an input of a creating command or a member of an enum, or has a
column the model doesn't know. A new topic also needs its line in `topics.ts`.
