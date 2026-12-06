# Tarol-Net 03: list columns that take a value from a referenced aggregate

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md` and `docs/architecture/conventions.md` (§8
checklist): warnings are errors, Native AOT (no reflection; the projection generator writes the code), PublicAPI files,
XML docs, the `tarol-queries` skill, a migration note listing every public API change, unit tests plus Npgsql integration
tests (Testcontainers). Build from the code (`src/Queries/Tarol.Queries`, `Tarol.Queries.Generators`, `Tarol.Queries.Npgsql`,
the TQRY003 diagnostic), not from memory.

## The need

A row belongs to one aggregate's stream, and a `When` for another aggregate's event is refused (TQRY003). So a list of
components can't show its system's name, and a list of links can't show the names of its two components. In Tarol Atlas, a
landscape catalogue, every list needs this: "component — system", "link: Webshop/shop-api → CRM/crm-api". Today the
browser reads the referenced aggregates' lists too and joins them (`catalogue/ui/src/lib/landscape.ts`). That works for
hundreds of rows. It can't filter or sort on the server by a referenced name, and every client repeats the join.

```csharp
[Projection("components", Version = 2)]
public sealed partial record ComponentsRow(Guid Id, [Sort] string Name, Guid System, ComponentKind Kind, ComponentState State)
{
    [From<SoftwareSystem>(nameof(System))]           // kept equal to the referenced system's name
    [Sort] public string SystemName { get; init; } = "";
}
```

## Proposed (choose names that fit Tarol's conventions)

* A declaration on a row member: it copies a member of the row of another aggregate's projection, found through a reference
  column (`System` holds the system's id). The generator writes the code. No reflection.
* It is kept in step: when the referenced row changes (a rename), every row that references it is updated. Npgsql uses one
  `UPDATE … WHERE system = @id` in the same projection batch; the in-memory store does the same in memory. When a row is
  created, the referenced value is read once. If the referenced row doesn't exist yet (ordering across streams), the value
  stays empty until it appears.
* Ordering: the projection consumes the global feed, so the referenced projection's state at that position is the truth.
  Say how a rebuild gets this right (both projections are rebuilt from the start together, or the lookup reads the other
  projection's table at the same position).
* The column filters and sorts like any scalar.
* An erased or retained referenced stream clears the value.

## Tests

* Rename a system: the components' rows show the new name, and a test fails without the update.
* A component created before its system's row exists gets the name once the system's row is created.
* Sorting and filtering by the copied column, on Npgsql.
* Rebuilding the projection gives the same rows.
