# Tarol-Net 01: unique keys claimed in the commit

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md` and `docs/architecture/conventions.md` (§8
checklist): warnings are errors, Native AOT (no reflection), PublicAPI files, XML docs, README and skill of the package, a
migration note listing every public API change, unit tests plus Npgsql integration tests (Testcontainers). Build from the
code (`src/Persistence/Tarol.Persistence/IAggregateStore.cs`, the in-memory and Npgsql stores, the change pipeline in
`src/Changes/Tarol.Changes`), not from memory.

## The need

Some fields must be unique across the streams of an aggregate type in a tenant: a system's name, a component's name within
its system, a customer number. A decision can't check this by reading a projection (it lags the commit, skill
`tarol-queries` rule 9), so applications either accept duplicates or race. Tarol-Language has `unique` planned (N-7 in its
`docs/framework-changes.md`). Minimal example from Tarol Atlas:

```csharp
[Unique(nameof(Name), Error = "SoftwareSystem.NameTaken")]
[Unique(nameof(System), nameof(Name), Error = "Component.NameTakenInSystem", ReleasedIn = [nameof(ComponentState.Decommissioned)])]
public partial class Component : AggregateRoot<Component> { … }
```

## Proposed (choose names that fit Tarol's conventions)

* A declaration on the aggregate: the members forming the key, the error code, optionally the lifecycle states in which the
  claim is released. A source generator emits the key extraction (no reflection).
* The store writes claims **in the same transaction as the events**: Npgsql a table `unique_claims (tenant, aggregate_type,
  scope, key_hash, key_text, stream_id)` with a unique index on `(tenant, aggregate_type, scope, key_hash)`; in memory a
  dictionary under the commit lock. A changed key moves the claim; a release state drops it; erasure and retention drop it.
* A violated claim fails the commit with `Error.Conflict(code)` (409), listed in `x-tarol-errors` for the changes of that
  aggregate (N-2's list).
* Keys are compared after a normalisation the declaration names (`Ordinal`, `OrdinalIgnoreCase`); default ordinal.
* Rebuild: a command to recompute claims from the streams (for an existing store, and after a declaration changes), which
  reports existing duplicates instead of failing silently.

## Tests

* Two creations with the same name: the second gets the conflict; with the attribute removed it succeeds (the test that
  must fail without the feature).
* Concurrent creations (Npgsql): exactly one wins.
* Rename moves the claim (the old name becomes free); a release state frees it; erasing the tenant drops its claims.
* Rebuild finds a planted duplicate. AOT smoke app with a unique aggregate, 0 IL warnings.

## Docs and skills that change

`tarol-primitives` (the attribute), `tarol-persistence` and `tarol-persistence-npgsql` (the claim table, rebuild),
`tarol-changes` (the error), the package READMEs, the migration note.
