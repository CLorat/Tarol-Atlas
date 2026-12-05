# Tarol-Language 04: a list of values as a list column (array columns)

Prompt for an agent working in **CLorat/Tarol-Language** (its `AGENTS.md`: docs, skill, example, lock versions, a test that
fails without the change, `eng/verify-net.sh`).

## The need

Tarol Atlas: "who is still on .NET 6?" A component holds the framework majors it uses:

```tarol
record FrameworkUse { framework: Framework  major: MajorVersion }
aggregate Component { frameworks: List<FrameworkUse> … }
list Components of Component {
  columns name sort default, system, kind, state, frameworks   // refused today: "a column holds one value"
  filter system, kind, state, frameworks                       // "uses .NET 6" as a set filter
}
```

Tarol-Net already has array columns with set filters (`T[]` of Guid, string, short, int, long or enum: Tarol.Queries
`Discovery`, TN-6), and keeps other non-scalars in the row's JSON. The language refuses every list column.

## Proposed

* A column of type `List<V>` where `V` is a value, enum, id or builtin that maps to an array column: written as `V[]`
  (`string[]` for a value object of a string, `Guid[]` for ids), filterable with a set filter, never a sort.
* A column of `List<Record>` names the record field to keep: `columns frameworks.major` is ambiguous across frameworks, so
  allow a derived member instead: `derived majors: List<String> = map(frameworks, f => …)` is a bigger step. Minimum
  useful step: allow `List<Record>` as a JSON-only column (in the row's JSON, returned, not filterable), plus the array form
  above for lists of scalars.
* The projection's `When` methods keep the column in step with `add` / `update` / `remove` statements of the events.
* `tarol.lock.json` records the column; changing it needs `version n`.

## Tests

The generated row for both forms (fails today with "a column holds one value"); a filter on an array column through
`eng/verify-net.sh` (a model test cannot query lists today: add a generated projection test or a hand-written one in the
example's tests).
