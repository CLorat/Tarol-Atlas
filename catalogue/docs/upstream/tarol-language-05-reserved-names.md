# Tarol-Language 05: refuse type names that hide a .NET namespace

Prompt for an agent working in **CLorat/Tarol-Language** (its `AGENTS.md`).

## The need

Tarol Atlas named its aggregate `System`. `tarol check` passed and the context project compiled, but the generated tests
(`System.Text.Json.JsonSerializerOptions` in `<Context>.Model.Tests.cs`) failed with CS0426: a type `System` in the context's
namespace hides the `System` namespace in every file of it, hand-written ones included. The application renamed the
aggregate to `SoftwareSystem`; the check should have said so.

## Proposed

`tarol check` refuses a value, enum, record or aggregate (and an entity) named `System`, `Microsoft`, `Tarol` or `Xunit`, or
like the context's own namespace's first segment, with the message
`System hides the .NET namespace System in generated and hand-written code; choose another name (SoftwareSystem)`.
Optionally the generator writes `global::System.…` where it names framework types, so a hand-written project with such a
type still compiles the generated part.

## Tests

A diagnostic test with `aggregate System` (fails today: no diagnostic), and one that `SoftwareSystem` passes.
