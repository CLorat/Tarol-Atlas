# Tarol-Net 07: list columns computed from the rows that reference this row

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md` and `docs/architecture/conventions.md` (§8
checklist): warnings are errors, Native AOT (no reflection; the projection generator writes the code), PublicAPI files,
XML docs, the `tarol-queries` skill, a migration note listing every public API change, unit tests plus Npgsql integration
tests (Testcontainers), a CHANGELOG entry under `[Unreleased]`. Build from the code, not from memory: `src/Queries/Tarol.Queries`
(`Attributes.cs`, `Copies.cs`: `[From<T>]` and `ProjectionCopies`), `Tarol.Queries.Generators`, `Tarol.Queries.Npgsql`,
`docs/architecture/queries.md` and `docs/migration/queries.md` §21 (how copies are ordered and rebuilt). Work on the
session's branch; one PR for this feature; never merge, tag or publish.

## The need

`[From<T>]` (Tarol-Net 03) copies a value **down** a reference: a component row shows its system's name. The opposite
direction is still missing: a row can't show anything computed **from the rows that reference it**. A row is one stream's
state, and `When` on another aggregate's event is refused (TQRY003). `ISqlProjection` is the escape hatch, but then the app
writes the table, the DDL, the upsert and the rebuild by hand.

So Tarol Atlas's catalogue reads every list in full plus one details request per component and per framework
(`catalogue/ui/src/lib/load.ts`), and computes these columns in the browser (`catalogue/ui/src/lib/landscape.ts`,
`systemRows`, `componentRows`, `majorRows`, `storeRows`; about 200 lines plus their tests):

| List | Column | Computed from |
|---|---|---|
| Systems | `components`: active components | count of `Components` rows with `system = id` and `state = Active` |
| Systems | `frameworks`: `Name major` used by its active components | the union of those rows' framework uses |
| Components | `needs` / `neededBy` | `Links` rows with `source = id` / `target = id`, state Active |
| Framework majors | `usedBy`, `systems` | `Components` rows that use the framework and major |
| Vendors | systems it supplies or supports | `Systems` rows with `vendor = id` or `id ∈ supportBy` |
| Certificates | accounts that use it | `Accounts` rows with `certificate = id` |

None of these lists can be filtered or sorted on the server by these columns ("systems with no active component", "majors
in use"). Every client repeats the same joins, and the catalogue has to load everything before it shows a single list.

## Asked

A declaration on a row member: the value is an **aggregate over the rows of another projection that reference this row**
through one of their reference columns. The generator writes the code, and the stores keep the value in step. Choose names
that fit Tarol's conventions. A sketch:

```csharp
[Projection("systems", Version = 3)]
public sealed partial record SystemsRow(Guid Id, [Sort] string Name, SoftwareSystemState State)
{
    [Count<ComponentsRow>(nameof(ComponentsRow.System), Where = nameof(ComponentsRow.IsActive))]
    [Sort] public int Components { get; init; }
}

[Projection("components", Version = 3)]
public sealed partial record ComponentsRow(Guid Id, [Sort] string Name, Guid System, ComponentState State)
{
    public bool IsActive => State == ComponentState.Active;   // a column, so the store can filter on it

    [Collect<LinksRow>(nameof(LinksRow.Target), nameof(LinksRow.Source), Where = nameof(LinksRow.IsActive))]
    public IReadOnlyList<Guid> NeededBy { get; init; } = [];
}
```

* Aggregates, smallest useful set first:
  * `Count`;
  * `Collect` of one member, distinct and sorted, as an array column, so a set filter works on it like any list column;
  * if cheap, `Any` (exists), `Min`, `Max`.
* The filter is a boolean **column** of the referencing row, not a lambda. The store evaluates it in SQL, and no
  expression trees or reflection are needed.
* The reference may be a single id or a list of ids, e.g. `supportBy: List<Vendor>`, which is a `uuid[]` column already.
* **Kept in step.** When a referencing row is created, changed (state, reference moved) or removed, the rows it referenced
  before and after are recomputed:
  * in Npgsql, in the same projection batch and transaction, with one `UPDATE … SET col = (SELECT count(*) … ) WHERE id = ANY(@touched)`
    or equivalent;
  * in memory, the same.

  Reuse the "touched ids" machinery `ProjectionCopies` already has for the opposite direction.
* **Ordering and rebuild.** Copies' rules (`queries.md` §21) apply mirrored. Say how a rebuild of either projection makes
  the value right: rebuild together, or recompute all rollups once the referencing projection has caught up. Until then
  the endpoint answers `503` + `Retry-After` as for a new version. Prove it with a test that rebuilds the referenced side
  while the other is current.
* **Chains.** A rollup over a copied column, or a copy of a rollup, works or is refused by a diagnostic. No silent
  half-support.
* **OpenAPI** describes the columns like any other: a count is an `integer`, a collected id list is an array of
  `uuid`. A `Collect` of ids is a reference column too, so a later `[From<T>]` could resolve names. Leave that out unless
  it's trivial.
* **Out of scope:** transitive closures. The catalogue's inherited protection needs (D-10) follow links through any number
  of hops and stay app code (or an `ISqlProjection`). Write down in the PR whether a later step should do them.

## Tests

* Generator: the attributes produce the rollup metadata. Diagnostics, each with a test that triggers it:
  * the referencing projection is unknown;
  * the reference member isn't a reference column;
  * the filter member isn't a `bool` column;
  * a rollup type isn't supported.
* In memory and Npgsql (Testcontainers). Each step below changes the count and the list:
  * add two components to a system;
  * decommission one;
  * move one to another system;
  * erase one (the retention or erasure path);
  * a link whose target changes;
  * a list-of-ids reference that drops an id.
* Two runners in the same batch don't double count (the projection's checkpoint guard).
* Rebuild of each side alone ends with the same values as a full replay.
* A filter and a sort on a rollup column (`components = 0`, sorted by `components`).
* A test that fails without the keep-in-step code, e.g. by disabling the recompute in a test-only store.

## Then

Tarol-Language gets syntax for it, e.g. `columns count(Components where state == Active) as components`. The catalogue
drops the joins in `landscape.ts` and the per-row details requests in `load.ts`. Record it as N-22 in Tarol-Language's
`docs/framework-changes.md` once the PR exists.
