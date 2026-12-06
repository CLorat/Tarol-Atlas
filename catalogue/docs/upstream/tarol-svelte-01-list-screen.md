# Tarol-Svelte 01: a list screen with filters, client-side rows and CSV

Prompt for an agent working in **CLorat/Tarol-Svelte**. Follow its `AGENTS.md` and `docs/architecture/philosophy.md`:
`strict`, no new runtime dependency, measured bundle sizes, the API reports regenerated, the `tarol-components` skill
updated, a test that fails without each change. Build from the code (`packages/tarol-components/src/lib/DataTable.svelte`,
`column.ts`, `packages/tarol-design/src/Select.svelte`), not from memory.

## The need

Every catalogue in Tarol Atlas (systems, components, frameworks by major, databases and shares) is the same screen: a title
with "n of m", a row of filters, a search, sortable headers and "Download CSV" of exactly the rows shown. Tarol-Svelte has
the table (`DataTable`) but not the screen. The app's stop-gaps are in `catalogue/ui/src/lib`:

| Gap | Stop-gap in Tarol Atlas |
|---|---|
| `DataTable` takes only a `List<T>` from `list(...)`; rows computed in the browser (a join, a count) cannot be shown | `rows-list.ts` fakes a `List` (no paging, no revalidation) |
| A column sorts only by a backend sort value with a fixed direction; no client-side sort, no toggle | `table.ts` `view()` sorts by `sortBy`; numbers always descending |
| `Select` has no "any" entry: its empty entry is a disabled placeholder, so a filter cannot be cleared | the value `'*'` stands for "All" (`ListScreen.svelte`) |
| A `Select` spreads `onchange` from the caller before its own handler, so the caller's handler is dropped silently | function binding `bind:value={get, set}` |
| No CSV export | `toCsv()`: RFC 4180, CRLF, quotes, a `'` before `= + - @` (formula injection), UTF-8 BOM on download |
| Cells are `white-space: nowrap`; a list of names makes the table wider than the page | a `wrap` flag per column |

## Proposed (choose names that fit the package)

* `DataTable` takes either `list` or `rows` (an array). With `rows`: client-side sort from the column (`sortBy`, both
  directions, `aria-sort` follows, a second click reverses).
* A `ListScreen` (or `FilterBar` + `DataTable`) in `tarol-components`: filters as `{ key, label, values(row) }` with
  "any", search over the columns' text, the count, and `csv` on demand.
* `toCsv(columns, rows)` exported from `tarol-components` (or `tarol-client` if it is wanted outside Svelte), with the
  formula guard; the download (BOM, `Blob`, file name) in the component.
* `Select`: an optional clearable entry (`clearable` or `anyLabel`) that sets `null`; `onchange` from the caller runs
  after the component's own handler (or document that it is replaced).
* `Column.wrap` (or `nowrap: false`).
* Server-side lists keep working unchanged: the backend filters (`list(...)` query) stay the way for large lists; the
  screen offers its filters as the list's query when `list` is given.

## Tests

* Sorting a `rows` table by a column, then reversing it; a `list` table still sends the backend sort.
* A filter's "any" clears it (the test fails with today's `Select`).
* `toCsv`: quotes, separators, line breaks, a cell starting with `=`, `-`, `+`, `@`.
* The caller's `onchange` on `Select` runs.
* Bundle size of `DataTable` before and after (gzip and brotli).

## Status

Done: `ListScreen` (with `ListFilter`, `csv`, `sortBy`/`sortFirst`, the design texts `ui.any` and `ui.count`) is in
Tarol-Svelte 0.1.0-preview.13. The catalogue uses it through `catalogue/ui/src/lib/LandscapeList.svelte`; `rows-list.ts`,
`ListScreen.svelte` and their tests are removed.
