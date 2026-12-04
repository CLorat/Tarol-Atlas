# Upstream suggestions

What Atlas needed from Tarol-Net and Tarol-Svelte and did not find. Each item says what Atlas did instead; none of it is worked
around inside the frameworks.

## Tarol-Net

1. **`Tarol.Results` shadows ASP.NET Core's `Results`.** Any code in a namespace below `Tarol` that references the
   `Tarol.Results` package and writes `Results.Ok()` gets CS0234/CS0118, because C# finds the namespace `Tarol.Results`
   before the class `Microsoft.AspNetCore.Http.Results`. Atlas (`Tarol.Atlas.*`) uses `TypedResults` instead. Suggestion:
   mention it in the package README and skill, or offer an analyzer code fix; renaming the namespace is a breaking change.
2. **Hosting without aggregates.** Atlas is a read-only, file-backed web app; `AddTarol` assumes an event store. Helpers that
   would be useful on their own: static files with SPA fallback, `UseSystemd`/`UseWindowsService` wiring, `/health/live` +
   `/health/ready` without `TarolBuilder` (ADR-002).
3. **Problem details for non-change endpoints.** Tarol.Changes.AspNetCore writes RFC 9457 problems with `code` and `traceId`
   only for change endpoints. Atlas writes the same shape by hand (`Api/Problem.cs`); a public `TarolProblem` result type
   would keep all Tarol apps consistent.
4. **ETag helpers for read endpoints.** Atlas computes ETags per snapshot revision and query (`AtlasApi.Cached`); a small
   helper for read models would fit next to the change endpoints' concurrency tokens.

## Tarol-Svelte

1. **Typed clients for plain REST endpoints.** `tarol-codegen` covers Tarol-Net's `x-tarol-kind` endpoints only; Atlas's
   read API is hand-typed in the UI (ADR-002).
