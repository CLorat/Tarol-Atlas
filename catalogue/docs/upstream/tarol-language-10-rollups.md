# Tarol-Language 10: rollup columns in lists and reverse questions in findings (N-23)

For an agent working in **CLorat/Tarol-Language**. Follow its `AGENTS.md`: update `docs/language.md` (§6 lists, §14
findings), the `tarol-model` skill (`reference/lists.md`, `reference/findings.md`, `reference/cannot-say.md`) and the rentals
example together, build the generated C# against Tarol-Net (`eng/verify-net.sh`), and give every new check a test that
fails on a broken model. Write from Tarol-Net's code: `src/Queries/Tarol.Queries/Attributes.cs` (`CountAttribute<TFrom>`,
`CollectAttribute<TFrom>`) and `docs/migration/queries.md` §23 (what a rollup is, which references and members it takes).

## The need

Tarol-Net has rollup columns since 0.1.0-preview.16 (CLorat/Tarol-Net#162): `[Count<TFrom>(reference, Where = …)]` and
`[Collect<TFrom>(reference, member, Where = …)]` on a list row, kept in step by the stores, filterable and sortable like any
column. The language doesn't write them (`docs/framework-changes.md` N-23: "the language doesn't generate them yet"), so
`tarol check` refuses a reverse question (`any(Links where target == c)`), and a list can't have a column computed from the
rows that refer to its row.

Tarol Atlas's catalogue computes these columns in the browser over every row of every list (`catalogue/ui/src/lib/lists.ts`,
658 lines, over `landscape.ts` and `parties.ts`), and keeps 6 findings in the UI only because they are reverse questions.
Its model as of 0.1.0-preview.19 is in `catalogue/model/` (lists in each aggregate's file, findings in `findings.tarol`).

## The columns the catalogue computes

Each row names the list it would be a column of, what it counts or collects, and the existing list and column that refer
to the row (all of them are filtered columns already, except where said).

| List | Column (lists.ts) | Rollup | Over (referencing list.column) | Where |
|---|---|---|---|---|
| Systems | `components` | count | `Components.system` | `state == Active` |
| Systems | `frameworks` (`Name major` of its components) | collect `frameworks` (records), or `usesFrameworks` (ids) | `Components.system` | `state == Active` |
| Components | `needs` (`System/component (kind)`) | collect `id` (or `target`, `kind`) | `Links.source` | `state == Active`, and the target active (a copy: `target.state`) |
| Components | `neededBy` | collect `id` (or `source`, `kind`) | `Links.target` | `state == Active`, and the source active (`source.state`) |
| Databases and shares | `users` (the same as `neededBy`) | collect | `Links.target` | as above |
| Frameworks by major | `usedBy`, `systems` | collect `id`, `systemName` | `Components.usesFrameworks` (an id array) | `state == Active`; per major needs the major in the element (see below) |
| Accounts | `usedBy` (`source → target`) | collect `id` | `Links.account` | `state == Active` |
| Certificates | `accounts` | collect `name` | `Accounts.certificate` | none |
| Vendors | `makes` (systems) | collect `name` | `Systems.vendor` | none |
| Vendors | `makes` (components) | collect `name` | `Components.vendor` | none |
| Vendors | `supports` | collect `name` | `Systems.supportBy` (an id array) | none |

Not rollups, and staying in the client: `protection` (a component inherits the highest needs of the systems it serves,
along every chain of links, D-11: transitive), `rotationDue` and `noticeBy` (dates; `noticeBy` reads a period in months,
Tarol-Language 08), a certificate's `daysLeft`.

A major's users need the major too: `Components.usesFrameworks` holds frameworks, not majors. A collect over a list of
records (`frameworks`, `FrameworkUse { framework, major }`) keyed by two members, or a derived `map(frameworks, u => …)` of
a text `framework/major`, would do; say which the language offers.

## The findings that wait for it

| Code | Question |
|---|---|
| `unused-database`, `unused-share` | an active database or share that no active link of an active source targets |
| `interface-unused` | an active interface of an active component that no active link of an active source reaches |
| `account-unused` | an active account no active link uses |
| `shared-account` | active links of more than one system use the same account (a count of collected `source.systemName` > 1) |
| `certificate-unused` | an active certificate, not an authority, installed on no active component and named by no active account |

## Asked

* A list column that counts or collects the rows of another list that refer to the row, with a condition over that list's
  columns, generating `[Count<TFrom>]` / `[Collect<TFrom>]` (and the `Where` column it needs) in both rows and the
  projection registration Tarol-Net asks for. A sketch, not a decision:
  `columns …, count Components by system where state == Active as activeComponents`,
  `collect Links.source by target where state == Active as neededBy`.
* In a finding, a reverse question (`not any(Links where target == c and state == Active)`) written through such a column:
  either the finding's row gets a rollup of its own, or it reads one of a list (as copies do, D-34); `tarol check` names
  the column to add.
* A column `version` rule in the lock for rollups (a changed condition rebuilds the projection), and the codegen's types
  (a count is a number, a collect an array) in the OpenAPI document.
* Tests: a count and a collect built and run against Tarol-Net, and a reverse finding with `then finding … at …`.

## Then

The catalogue writes these columns into its lists and the 6 findings into `findings.tarol`; `lists.ts` loses the reverse
columns and `landscape.ts`/`parties.ts` their joins (the inheritance stays). Each list can then be a server list
(`ScreenList`, with its tabs and paging) where nothing else is computed: Accounts, Certificates and Vendors first.
