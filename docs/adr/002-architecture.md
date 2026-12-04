# ADR-002: Architecture – solution layout, where analysis runs, API shape

* Status: accepted (2026-12-04)

## Context

Atlas is a web app: one Tarol-Net based process serves the Svelte UI and the API, on premise, on Linux or Windows, as a container
or a plain service, behind any reverse proxy, without cloud services. It reads a git repository of landscape files. A CLI runs the
same checks in CI. Tarol-Net offers conventions, `Tarol.Results` and patterns, but no hosting package and nothing for a read-only,
file-backed app (analysis §2.1).

## Decision

### Solution layout

```
Tarol.Atlas.slnx
src/Tarol.Atlas.Language/   lexer, parser, binder (DSL → node tree), YAML reader, printer, diagnostics, folder loader
src/Tarol.Atlas.Analysis/   resolver, checks, CIA, risks, access, views (network/systems/servers), flows, CSV, search
src/Tarol.Atlas.Server/     ASP.NET Core host: landscape source (path or git), watcher, webhook, REST API, the built UI
src/Tarol.Atlas.Cli/        `atlas check | rules | export | convert | format`
tests/<Project>.Tests/      xUnit v3 on Microsoft.Testing.Platform + Shouldly (Tarol-Net conventions)
ui/                         Svelte 5 SPA on Tarol-Svelte (Vite, pnpm), built into the server's wwwroot
examples/webshop-fra1/      the prototype's example landscape (demo and test fixture)
eng/                        scripts: Tarol feed, publish, packaging
```

Project name = assembly name = root namespace (Tarol-Net conventions). Language and Analysis have no ASP.NET dependency, so the
CLI and tests use them directly.

### Where analysis runs

**On the server (and in the CLI), in .NET.** The server keeps one immutable `Snapshot` (revision, files, node tree, resolved
model, findings, views on demand) and swaps it atomically after every successful reload. A reload that fails to read the source
keeps the last snapshot and reports the error in `/api/landscape`. The browser only lays out and filters: layout (elkjs),
collapse, isolate, system filter and search highlighting are interactive and stay client-side, so the server never has to know
the viewer's state.

### Source of the landscape

`Atlas:Source:Path` (a folder, git or not) or `Atlas:Source:Repository` (+ `Branch`, `SubPath`): cloned into
`Atlas:DataDirectory`, pulled every `PollInterval` and on `POST /api/webhook`. Git is used through the `git` command line (no
native library to ship per platform; container image and docs include git). Local folders are watched with `FileSystemWatcher`,
debounced. Without a configured source the server starts empty and the UI offers the bundled example (onboarding).

### API shape

Plain minimal APIs under `/api`, JSON with source-generated `System.Text.Json` contexts, camelCase. Tarol-Net's REST conventions
that apply:

* errors are RFC 9457 problems in the shape `Tarol.Changes.AspNetCore` writes (`type`, `title`, `status`, `code`, `detail`,
  `traceId`), so `@clorat/tarol-client` reads them as `Violation`s;
* every GET carries an `ETag` (the snapshot revision + query), and `If-None-Match` answers `304`;
* `/health/live` and `/health/ready` (ready = a snapshot is loaded), as in `Tarol.Operations`;
* OpenAPI at `/openapi/v1.json` (`Microsoft.AspNetCore.OpenApi`).

| Endpoint | Returns |
|---|---|
| `GET /api/landscape` | title, revision, source, loaded at, counts, diagram defaults, load error |
| `GET /api/model` | the resolved model + analysis maps (connection rules, filtered, rule usage, exposed, reachability) |
| `GET /api/findings` | findings (`severity`, `code`, `accepted` filters) and the risk register |
| `GET /api/views/{network\|systems\|servers}` | a view model (`?open=<system>` for systems) |
| `GET /api/flows`, `GET /api/flows.csv` | required server-to-server flows, JSON or CSV |
| `GET /api/search?q=` | ids, names, tags, tech, owners, IPs, CIDRs |
| `GET /api/sources/{**path}` | the text of a landscape file (to show a finding in context) |
| `POST /api/webhook` | re-read the source now (shared secret or GitHub/GitLab signature) |
| `POST /api/example` | load the bundled example, only while no source is configured |

The UI hand-writes typed `ReadRequest`s for these with `@clorat/tarol-client` (Tarol-Svelte's codegen only covers Tarol-Net's
`x-tarol-kind` endpoints).

### Hosting

`WebApplication.CreateSlimBuilder`, Kestrel, `UseForwardedHeaders` (configurable known proxies), `UsePathBase` from
`Atlas:PathBase` for sub-path reverse proxies, static files from `wwwroot` with SPA fallback to `index.html`,
`UseSystemd()` and `UseWindowsService()` (each a no-op when not run by that service manager). Configuration through
`appsettings.json`, environment variables (`Atlas__Source__Repository` …) and the command line. No authentication by default:
it is an internal read-only tool behind the reverse proxy, which can add SSO; an `IAccessPolicy` hook is reserved
(`docs/extensions.md`).

### Packaging

* Container: `Dockerfile` (multi-stage: pnpm build of `ui/`, `dotnet publish`, runtime image with git), non-root, port 8080.
* Plain service: `dotnet publish` per runtime (`linux-x64`, `win-x64` …), self-contained, with a systemd unit and a Windows
  service script in `deploy/`.

## Consequences

* Atlas does not use `AddTarol`, because there are no aggregates. If Atlas ever edits the landscape (out of scope), edits become
  git commits, not events.
* Static-file/SPA hosting, systemd/Windows-service support and a health-check helper without `TarolBuilder` are candidates
  for Tarol-Net (`docs/upstream-suggestions.md`).
