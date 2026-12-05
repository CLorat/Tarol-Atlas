# Tarol-Net 05: two OpenAPI details found with 0.1.0-preview.13

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md` and `docs/architecture/conventions.md`. Small;
one PR. Build from the code (`src/Audit/Tarol.Audit` `AuditEndpoints`' OpenAPI description, the queries generator's row
schema), not from memory.

1. **The history's `target` is one UUID in the document.** `MapAudit` reads a repeated `target` (up to `AuditQuery.MaxTargets`)
   and its description says so, but the parameter's schema is `{ "type": "string", "format": "uuid" }`, so tarol-codegen
   types it as one string **[verified: catalogue/ui/openapi.json]**. It should be an array of UUIDs (`explode`, form style),
   as N-19's set-filter parameters are.
2. **A copied column is optional in the row schema.** `[From<TRow>]` members (`SystemName { get; init; } = ""`) are written
   on every row, also before the referenced row exists (`""`), but the schema doesn't list them as required, so the client
   types them `sourceName?: string` **[verified: catalogue's `LinksRow`]**. Mark them required with their declared nullability.

## Tests

The OpenAPI document of a host with `MapAudit` has `target` as an array; a row with `[From]` lists the copy as required (a
snapshot test each, failing today).

3. **A list of ids has no `items`** (found with the accounts, certificates and vendors, D-15 … D-17). A command input or row
   member `IReadOnlyList<Id<X>>` (a certificate's `installedOn`, a system's `supportBy`) was written as `{ "type": "array" }`;
   tarol-codegen refuses an array without items, also without `--strict` **[verified]**. **Fixed** on Tarol-Net's branch
   `claude/inspiring-newton-c8cinr` ("openapi: describe the items of a list of ids", test
   `EdgeTests.A_list_of_ids_describes_its_items`, failing without the fix **[verified]**), not released. The catalogue's
   `ui/openapi.json` and `ui/src/lib/api.ts` were generated from a host built against a local pack of that branch
   (`0.1.0-preview.13.1`); the committed `TarolVersion` stays `0.1.0-preview.13`, which runs the same at runtime. Regenerate
   with the release that carries the fix.
