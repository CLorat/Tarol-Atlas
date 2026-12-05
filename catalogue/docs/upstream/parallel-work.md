# Upstream work that can run in parallel with the catalogue

Paste each prompt into a new Claude Code session on the named repository. Each prompt carries its request, a document in
this folder: the specification, written from the catalogue's needs. The request files are on Tarol-Atlas's branch
`claude/inspiring-newton-c8cinr` until it is merged; the prompts read them from there.

| # | Repository | Request | Unblocks in the catalogue | Depends on |
|---|---|---|---|---|
| 1 | Tarol-Language | 04 list columns of lists | frameworks as a server-side column and filter; no per-component detail reads | — |
| 2 | Tarol-Language | 05 reserved names, then 02 guards that read fields | "no new component in a retired system" as a refusal | runs beside 1; the second PR rebases |
| 3 | Tarol-Net | 01 unique keys | unique system and component names (drops the `duplicate-name` finding) | — |
| 4 | Tarol-Net | 03 columns from a referenced aggregate | system and component names in list rows; the browser join goes | — |
| 5 | Tarol-Net | 02 JSON fast path (docs and analyzer) | hand-written contexts are warned | — |
| 6 | Tarol-Svelte | 01 list screen | `rows-list.ts`, the sort, `'*'` for "All" and `toCsv` leave the catalogue | — |
| 7 | Tarol-Language | 03 unique | `unique` in the model | 3 merged |
| 8 | Tarol-Language | generate 4's columns from the model | `columns system.name` in a list | 4 merged |
| 9 | Tarol-Net | 04 history | lifecycle steps in a system's history; a typed history read; one request per page | — |
| 10 | Tarol-Svelte | 02 graph component | `graph.ts` and `SystemMap.svelte` leave the catalogue | — |

**Status (2026-12-05):** all ten are done. Tarol-Net 0.1.0-preview.13 has 3, 4, 5 and 9; Tarol-Language's default branch
has 1 and 2, and 7 and 8 are on its branch `claude/inspiring-newton-c8cinr` (D-33, D-34); Tarol-Svelte 0.1.0-preview.13 has 6
and 10. Found on the way: Tarol-Svelte 03 (array query values) and Tarol-Net 05 (two OpenAPI details).

1–6 touch different repositories, or different areas of one: they can run at the same time. 7 and 8 wait for their
framework change. The catalogue keeps going meanwhile (step 4: system map and system detail). Each stop-gap stays until its
request is merged and released, then goes in its own commit.

## Shared preamble

Every prompt below starts with this paragraph (fill in `<repo>` and `<file>`):

> Work in CLorat/<repo> and follow its AGENTS.md; where it and the request differ, AGENTS.md wins. Read the request:
> `gh api 'repos/CLorat/Tarol-Atlas/contents/catalogue/docs/upstream/<file>?ref=claude/inspiring-newton-c8cinr' -H 'Accept: application/vnd.github.raw'`
> It is the specification. The names in it are proposals: choose what fits the repository. Do only this request. Build
> from the repository's code, not from memory. Every check gets a test that fails without the change: show it failing
> once. List every public API or behaviour change in the repository's migration or decision note. Commit in small steps
> whose body explains why. Open a pull request when it is done; do not merge.

## 1. Tarol-Language: list columns of lists

> [preamble, repo `Tarol-Language`, file `tarol-language-04-list-columns.md`]
> Tarol-Net already has array columns with set filters (`T[]`, Tarol.Queries `Discovery`). Start from the minimum useful
> step the request names: a `List<V>` of scalars as an array column with a set filter, and `List<Record>` kept in the row's
> JSON only. Use `examples/rentals` (or a small example model) as the test bed. Run `eng/verify-net.sh` and `eng/client.sh`
> on it. Update `docs/language.md`, `skills/tarol-model/SKILL.md` and the lock rules (an array column is a column change).

## 2. Tarol-Language: reserved names, then guards that read fields

> [preamble, repo `Tarol-Language`, file `tarol-language-05-reserved-names.md`, then `tarol-language-02-read-fields-in-guards.md`]
> Two pull requests, 05 first (small: `tarol check` refuses a type name that hides a namespace the generated code uses).
> 02: a guard may read the fields of an aggregate the command `reads` (one read of that type; D-25 already refuses two). The
> generator passes the read aggregate to the behaviour only then (D-25). Another session works on list columns in this
> repository. Keep the changes in `build.ts` and `emit.ts` small, and rebase before you open the pull request.

## 3. Tarol-Net: unique keys

> [preamble, repo `Tarol-Net`, file `tarol-net-01-unique-keys.md`]
> The claim is written in the same transaction as the events, for both stores. The in-memory store and Npgsql behave the
> same. The concurrency test runs on Npgsql (Testcontainers; start `dockerd` if it isn't running). Package checklist:
> conventions §8, PublicAPI, the skill of the package, AOT smoke.

## 4. Tarol-Net: list columns from a referenced aggregate

> [preamble, repo `Tarol-Net`, file `tarol-net-03-reference-columns.md`]
> Start with the design question the request names: how a rebuild keeps the copied value right across streams. Write the
> answer into the migration note before you write code. Then the generator, the in-memory read models, Npgsql, the
> `tarol-queries` skill. Another session works on unique keys (persistence); stay in Tarol.Queries.

## 5. Tarol-Net: value objects and the JSON fast path

> [preamble, repo `Tarol-Net`, file `tarol-net-02-json-fast-path.md`]
> Small: correct the remarks and skills that say `ValueObjectJson.Options(context)` is enough, and add the analyzer the
> request describes, with a code fix and tests that report the default-mode context and pass the metadata-only one. Show
> the round-trip failure in a test first. Stay in Tarol.Validations and Tarol.Persistence docs.

## 6. Tarol-Svelte: a list screen

> [preamble, repo `Tarol-Svelte`, file `tarol-svelte-01-list-screen.md`]
> Read the catalogue's stop-gaps it replaces: `catalogue/ui/src/lib/{rows-list.ts,table.ts,ListScreen.svelte}` on the
> same Tarol-Atlas branch (same `gh api` call, other paths). Measure `DataTable`'s bundle size before and after (gzip and
> brotli). Keep the server-side `list` path unchanged and tested. Run `pnpm verify`, `pnpm api:update` for the API reports.

## 9. Tarol-Net: the change log (history)

> [preamble, repo `Tarol-Net`, file `tarol-net-04-history.md`]
> Stay in Tarol.Audit (and Tarol.Audit.Npgsql for the memberless row). Three parts, one pull request each if they grow:
> memberless events first. For the OpenAPI part, follow how the generated query endpoints describe themselves.

## 10. Tarol-Svelte: a graph component

> [preamble, repo `Tarol-Svelte`, file `tarol-svelte-02-graph.md`]
> Read the catalogue's stop-gaps: `catalogue/ui/src/lib/{graph.ts,graph.test.ts,SystemMap.svelte}` on the same branch.
> Another session works on the list screen (request 01) in this repository: put the graph in its own files. Measure the
> bundle size; `pnpm verify`, `pnpm api:update`.

## 7. Tarol-Language: `unique` (after 3 is merged)

> [preamble, repo `Tarol-Language`, file `tarol-language-03-unique.md`]
> Build against the Tarol-Net version that has unique keys (pack it into a local feed, as `eng/verify-net.sh` documents).
> The generated code uses its declaration. The error code reaches `x-tarol-errors` and the generated messages.

## 8. Tarol-Language: columns from a referenced aggregate (after 4 is merged)

> Work in CLorat/Tarol-Language and follow its AGENTS.md. Tarol-Net now copies a member of a referenced aggregate's row
> into a list row (Tarol-Atlas request `tarol-net-03-reference-columns.md`, read as in the preamble). Add the language form
> (for example `columns system.name`, a path through a reference column) and generate the Tarol-Net declaration. Use the
> example and Tarol-Atlas's `Components` and `Links` lists as test cases. Docs, skill, a check that refuses a path that is
> not a reference, a test that fails without the change.
