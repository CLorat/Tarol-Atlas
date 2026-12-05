# Tarol-Language 02: guards and mappings read the fields of a `reads` aggregate

Prompt for an agent working in **CLorat/Tarol-Language**. Follow its `AGENTS.md`: the generator writes what a person would
write, deterministic output, every check has a test that fails without it, update `docs/language.md`,
`skills/tarol-model/SKILL.md` and the example, a decision with its date in `docs/decisions.md`. Build from the code
(`packages/language/src/build.ts`, `typing.ts`, `packages/generator-net/src/emit.ts`), not from memory. Verify with
`npm test`, `npm run typecheck`, `eng/verify-net.sh examples/rentals [feed]`.

## The need

A decision often depends on another aggregate's state. Tarol Atlas: a component may not be added to a retired system.

```tarol
command AddComponent creates Component {
  system: SoftwareSystem
  name: ComponentName
  reads SoftwareSystem at input.system
  guard systemInService: SoftwareSystem.state != Retired raises SystemRetired at system   // refused today
  emits Added { system <- input.system  name <- input.name … }
}
```

Today `reads` loads the aggregate (`[Read]`, `X.NotFound` when missing) and `does` arguments may read its fields
(`Child.status`), but a guard or an `emits` mapping can't: the scope that `build.ts` checks guards and mappings in has no
`reads` (only `scope0`, used for keys and `does`, has them), so `SoftwareSystem.state` is "unknown name". The language
reference lists "reading another aggregate's fields in expressions" as not yet in the language. Every application with a
reference wants this (a booking on a closed room, an order for a discontinued product).

## Proposed

* Guards, `skip when` and `emits` mappings may read `<Aggregate>.<field>` and `<Aggregate>.state` of a `reads` aggregate,
  also `state in (…)` on it (`SoftwareSystem.state in (Planned, Live)`).
* An `optional` read is `T?`: reading its fields needs `<Aggregate> != null and …`, or is an error.
* The generator passes the read aggregate to the behaviour (it already does when its fields are read, D-25) and writes
  `if (softwareSystem.State == SoftwareSystemState.Retired) return …;`.
* Two reads of one type stay refused for field access (D-25); a later step may name reads (`reads source: Component at …`).
* A read is a snapshot at load time (no lock on the other stream). Say so in the reference: the guard is a check, not an
  invariant across aggregates.

## Tests

* A model with the guard above checks, and generates the behaviour with the read parameter and the condition.
* Without the change, the same model fails with `unknown name SoftwareSystem.state` (the test must fail on today's code).
* A guard reading an optional read's field without the null check is refused.
* A model test (`given` a retired system, `when AddComponent`, `then error SystemRetired`) runs green through
  `eng/verify-net.sh`; the rentals example gets a read guard (e.g. a damage report refused for a bike in the depot).

## Row for `docs/framework-changes.md`

Not a framework change: Tarol-Net's `ChangeContext.Read<T>()` already provides the aggregate. If the snapshot semantics need
a framework guarantee, add it there.
