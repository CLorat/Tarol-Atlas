# Tarol-Net 04: the change log shows every event and is part of the API description

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md` and `docs/architecture/conventions.md` (§8
checklist): warnings are errors, Native AOT, PublicAPI files, XML docs, the `tarol-audit` skill, a migration note listing
every public API and behaviour change, tests for both audit stores. Build from the code (`src/Audit/Tarol.Audit`:
`AuditHost.Collect`, `AuditEndpoints`), not from memory.

## The need

Tarol Atlas's catalogue shows a system's history with `MapAudit("/api/history", policy)` (`catalogue/net/Landscape.Host`).
Three things are missing.

1. **An event without members writes no row.** `AuditHost.Collect` writes one row per member of the event. A lifecycle step
   such as `WentLive { -> Live }`, `RetirementStarted` or `Retired` has no members, so the log never shows that a system
   went live or was retired: the history of "Legacy Intranet" shows its planning and nothing else
   **[verified by reading and in the running host]**. These are the facts a person looks for first.
2. **The endpoint is not in the OpenAPI document.** `MapAudit` maps a `RequestDelegate`, so it has no response schema. The
   generated TypeScript client has no `history` read; the catalogue types the rows by hand from `AuditEndpoints.Write`
   (`catalogue/ui/src/lib/history.ts`).
3. **One target per query.** A system's page shows the system's, its components' and their links' changes: one request per
   item (about 15 for one system). A list of targets, or "the streams whose rows reference this id", would make it one.

## Proposed (choose names that fit Tarol's conventions)

1. An event with no audited member writes one row: kind `Changed` (or `Created` for a stream's first event), `Field` null,
   `Event` the alias, no values. A state change the event declares (`-> Live`) could be a `state` field with before and
   after, if the codec knows it; otherwise the alias alone is enough. Rebuilds (`a.Version`) produce the same rows.
2. `MapAudit` describes its query parameters, its answer `{ items: AuditEntry[], next }` and its errors (`x-tarol-errors`)
   in the OpenAPI document, as the generated query endpoints do, so `tarol-codegen` writes a typed read.
3. `target` may repeat (`?target=a&target=b`, up to a limit), or a filter by stream ids. Keep the cursor working across them.

## Tests

* A memberless event writes exactly one row, in both stores; a test fails without the change.
* The OpenAPI document of a host with `MapAudit` has the endpoint and the row schema; `tarol-codegen` generates a read.
* Several targets in one query, paged, give the same rows as the separate queries merged.
