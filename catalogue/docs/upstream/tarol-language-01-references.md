# Tarol-Language 01: references between aggregates (enum keys, Guid columns, reads, test events)

**Status: done.** Implemented by this application's session (commit `1b37db1`), merged in CLorat/Tarol-Language#1 into
its default branch `claude/tarol-language-framework-review-qr3g37` (not yet in `main`). Kept here as the record.

## The need

Tarol Atlas models "component A needs component B" as an aggregate `Link` keyed by both components and a kind:

```tarol
aggregate Link {
  key source, target, kind
  source: Component  target: Component  kind: LinkKind
  …
}
command AddLink on Link key (input.source, input.target, input.kind) orStart {
  source: Component  target: Component  kind: LinkKind
  reads Component at input.source
  reads Component at input.target
  …
}
list Links of Link { columns source, target, kind sort default, state  filter source, target }
```

`tarol check` passed; generating and building against Tarol-Net 0.1.0-preview.10 failed in four places:

| Gap | Symptom |
|---|---|
| an enum in a key | `Id<Link>.Derive("link", …, kind)`: `IdPart` takes no enum, CS1503 |
| a reference column in a list row | `Id<Component> Source` has no column in Tarol.Queries (`Discovery.Column`), so it stays in the row's JSON and `?source=` matches nothing |
| `reads` passed to the behaviour | `AddComponent(Id<System> system, …, System system)` and `AddLink(…, Component component, Component component)`: CS0100 |
| `then emits Added` in a test | resolved to the first aggregate with an event `Added` (Component's), then `generate` crashed on a field; `tarol check` passed |

## What was done (D-23 … D-26 in Tarol-Language's `docs/decisions.md`)

* An enum key part is passed by its name (`kind.ToString()`): reordering members keeps every id.
* A reference in a list row is its `Guid` (`Source = e.Source.Value`), and the query's filter is `Guid?`.
* A `reads` is passed to the behaviour only when the behaviour reads its fields (always to a hand-written one), named
  `<aggregate>Aggregate` beside an input of the same name, fetched with `context.Read<T>(nameof(Member))` when there are
  several of one type; reading the fields of one of two reads of a type is refused by `tarol check`.
* `then emits E` names an event of the aggregate the step before acts on; `tarol check` refuses an unknown event or field.

Tests: `test/references.test.ts` (8; 7 fail on the generator before the change). `eng/verify-net.sh` passes for rentals
(21 tests, output unchanged) and for this catalogue (13 tests). Docs: `docs/language.md` §3, §5, §6, §9, §12; the skill
`tarol-model` rules 9 and 11.

## After the merge

No stop-gap is left. Link's events stay `LinkAdded`, `LinkChanged`, `LinkRemoved`: they could be `Added` … now, but nothing
requires the change, and once events are stored their names are kept.
