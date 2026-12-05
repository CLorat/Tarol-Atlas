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
5. **Application events to the UI without an event store** (milestone 2, ADR-003 §2). `Tarol.Messaging.SignalR` pushes only
   contracts forwarded from the outbox of an event-store commit over a transport; an app without a store cannot announce
   "edit applied in session X" to its users. Requested in parallel; the full prompt is
   [upstream/tarol-app-events.md](upstream/tarol-app-events.md) (backend-defined typed events, an injectable publisher, keyed
   topics with per-key authorization, `x-tarol-topics`, a Svelte keyed subscribe). Until it lands Atlas uses its server-sent
   events (`/api/events`), extended per session, behind one interface so the switch is local.
6. **Token claims for display names.** Zitadel's JWT access tokens carry `sub` and the roles but no `name`/`email`; an app
   that records who changed something must call userinfo. Atlas does it once per user with a ten-minute cache
   (`Auth/UserInfo.cs`, on `JwtBearerEvents.OnTokenValidated`). If `Tarol.Security.Zitadel` resolves the user's display
   name, Atlas would use that instead.

## Tarol-Svelte

0. **Keyed subscribe for application events** – the Svelte part of Tarol-Net item 5, same prompt.

1. **Typed clients for plain REST endpoints.** `tarol-codegen` covers Tarol-Net's `x-tarol-kind` endpoints only; Atlas's
   read API is hand-typed in the UI (ADR-002).
2. **`ThemeRoot` fills no height.** It renders `<div class="t-root">` without a height, so a full-window app inside it
   collapses to zero height and an SVG canvas with `height: 100%` is blank. Atlas adds `#app > .t-root { height: 100% }`
   (`ui/src/app.css`). Suggestion: a `fill` prop or a documented class for full-viewport apps. [verified] (blank canvas
   without the rule).
3. **Accessible colours for status text.** The status colours Atlas took from the prototype (amber `#d97706`, sky
   `#0284c7`, green `#16a34a`) are below 4.5:1 as text on white; Atlas darkens them only where they are text
   (`ui/src/lib/view/contrast.ts`). If the design tokens define status colours, a text variant of each with ≥ 4.5:1 would
   save every app this step. [unverified] whether Tarol-Svelte's tokens have the same issue – not measured.
4. **An Entra ID preset in `@clorat/tarol-oidc`** (milestone 2). The package has a Zitadel preset (scopes, roles claim);
   Microsoft Entra ID needs the API scope `api://<app>/.default` and reads app roles from `roles`. Atlas passes the scopes
   from `GET /api/auth` to the generic `createOidc` (`ui/src/lib/auth.ts`). Suggestion: `entra({ tenant, clientId,
   apiScope })` next to `zitadel()`.
5. **`restore()`'s reachability probe shows as a console error.** Before the silent `prompt=none` redirect, `restore()` sends
   a bare `HEAD` to the authorization endpoint; Zitadel answers `400`, which is "reachable" for the library but logged by the
   browser as "Failed to load resource" on every reload. [verified] in the Atlas AppHost (eng/apphost.sh). Suggestion: probe
   the discovery document (already fetched, answers `200`) or send the probe with `mode: 'no-cors'`.
6. **The Zitadel preset asks for no `profile`/`email` scope.** Zitadel's access tokens carry no name; a backend that shows
   who changed something reads it from userinfo, which answers only what the token's scopes allow. Atlas adds `profile` and
   `email` through the preset's `scopes` option. Suggestion: mention it in the preset's docs (or a `profile: true` option).
