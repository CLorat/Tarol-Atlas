# Tarol-Net 06 (N-21): `[Read]` on an optional reference

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md`. Build from the code (the `[Read]` attribute
and the pipeline's load step in `src/Changes/`), not from memory. Tarol-Language files it as N-21
(`docs/framework-changes.md`).

**Need.** The catalogue's references are often optional: a link's `account`, an account's `system` and `certificate`, a
system's `vendor`, a component's `vendor`. Nothing checks that a given id exists, because `[Read]` takes only a required
`Id<X>`. Tarol-Language's `reads X at input.x optional` meant "X may be missing", but generated a required input and moved
it first. `tarol check` now refuses `reads` at an optional input **[verified]**, so the catalogue reads none of them.

**Asked.** `[Read]` on an `Option<Id<X>>` input: none reads nothing; some loads X and answers 422 `X.NotFound` when it is
missing (unless `Optional`, which keeps today's meaning). A guard may read the loaded aggregate only after checking it is
there. Then Tarol-Language lifts its refusal and the catalogue adds the reads (an unknown account on a link, an unknown
vendor on a system are refused instead of stored).

## Tests

A command with `[Read] Option<Id<X>>`: none passes without a load, an existing id passes, a missing id answers 422
`X.NotFound` (failing today: the generator refuses the type).
