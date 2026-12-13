# Tarol Atlas catalogue

The application landscape as an event-sourced domain model: systems, components, frameworks and what components need from
each other. The model (`model/*.tarol`, Tarol language v2) is the truth; `tarol generate` writes the Tarol-Net backend
(`net/`) and the Tarol-Svelte client files (`ui/`). There is no git storage: a text format comes later as export and import.

The prototype beside it (`../src`, `../ui`, network-first, git-backed) is the functional reference only.

* [docs/model.md](docs/model.md): the aggregates and why they are cut this way, and the invariants (no findings: D-22).
* [seed/example-landscape.json](seed/example-landscape.json): the example landscape (6 teams with 14 people, 8 systems, 29 components, 12 hosts, 3 sites, 2 site connections, 6 segments, 3 client networks, 8 identity providers, 10 sign-ins, 13 frameworks, 17 interfaces, 28 links, 15 accounts, 6 certificates, 8 vendors; a component's `needs` become `AddLink` commands).

```bash
# @clorat/tarol (package.json), the version of TarolVersion in net/Directory.Build.props (lockstep: tarol refuses another);
# GitHub Packages needs NODE_AUTH_TOKEN with read:packages (.npmrc)
npm install
npm run model:check                              # diagnostics
npm run model:generate                           # net/, ui/src/lib/tarol and ../.claude/skills/tarol-model (the agents' skill)
npm run model:verify                             # in CI: fails on any difference
# from a Tarol-Language checkout
eng/verify-net.sh <this folder> [feed]          # build with warnings as errors, run the model's tests
eng/client.sh <this folder> <Tarol-Svelte>      # OpenAPI → ui/src/lib/api.ts
```

`tarol generate` also writes the `tarol-model` skill to `.claude/skills/tarol-model/` at the repository's root
(`skills` in `tarol.json`): a generated folder like `net/` (its `tarol.generated.json`), never edited by hand, replaced
when `@clorat/tarol` is upgraded.

`net/` holds the generated context (`Landscape`, owned files listed in `tarol.generated.json`), its tests and a minimal host;
the project files and the host are hand-written. Tarol is pinned to 0.1.0-preview.25 (`net/Directory.Build.props`), and so is `@clorat/tarol`; the host also uses Tarol.Audit of the same version
(not part of the `Tarol` package).

## Run it

With Aspire (no Docker needed): `eng/CatalogueAppHost` starts the host with the seed and the UI's dev server, and shows
both in the Aspire dashboard.

```bash
(cd catalogue/ui && NODE_AUTH_TOKEN=<read:packages token> pnpm install)   # once, from the repository's root
dotnet run --project eng/CatalogueAppHost                             # UI http://localhost:5174, API :5081, dashboard link in the output
```

The host restores Tarol from GitHub Packages (`net/nuget.config`, source `github`): give that source your user name and a
token with `read:packages` in your user-level NuGet config (`packageSourceCredentials`), never in the repository. Ctrl-C
stops both; the next run starts from the seed again.

Or by hand, in two terminals:

```bash
cd net && ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS=http://127.0.0.1:5080 \
  Catalogue__Seed=../seed/example-landscape.json dotnet run --project Landscape.Host
cd ui && NODE_AUTH_TOKEN=<read:packages token> pnpm install && pnpm dev   # http://127.0.0.1:5174, /api and /tarol proxied to the host
```

In Development the host signs every request in as `dev` with the roles `viewer,editor` (`Catalogue:Dev`, or the
`X-Dev-Roles` header). In `Staging` (the locked test site, ADR-004) it signs every request in as the fixed user
`Catalogue:TestUser` (`:User` required, `:Roles`, `:Tenant`) and ignores the header; it belongs only behind a proxy that asks
for a password. Elsewhere it needs a real authentication scheme. The store is in memory: a restart reloads the seed.

`Dockerfile` builds one image with the host, the built app (served from `wwwroot`) and the seed:
`docker build --secret id=packages_token,env=NODE_AUTH_TOKEN -t tarol-atlas-catalogue catalogue` (a token with
`read:packages`). After every merge to `main` it runs on the test site: [deploy/README.md](../deploy/README.md).

The app is tarol-components' `ScreenApp` over the model's screens (`model/screens.tarol`): its navigation, routes, detail
pages and command forms. It opens on the landscape map (`#/map`: every system a box with its active components inside, laid out by ELK in a web
worker, with colour by, search, isolate (either way, what a box needs or what needs it, `?isolate=…&follow=…&hops=…`), only, hide,
collapse and an SVG download; `src/lib/map/`); a system's page is `#/systems/<id>` (facts, components with
their protection needs, its context on the same engine with each link ending at its interface's port, neighbours, history,
and the system's changes in "Actions"). The lists are the catalogue's
own, computed over a snapshot of every list: `#/systems`, `#/components`, `#/components/links`, `#/frameworks` (by major),
`#/accounts`, `#/certificates`, `#/vendors` with the model's create buttons, and `#/stores`. The other
aggregates' pages are the generated ones (`#/components/<id>`, `#/frameworks/<id>`, …), with their changes. The header's search box finds a
system, component, interface, framework, account, certificate or vendor by its name (`GET /api/search`, the model's
`searchable`) and opens its page. Another person's change shows after Reload (no push since D-22); the menu closes to its icons.

`ui`: `pnpm verify` (format, lint, typecheck, unit tests, build); `pnpm e2e` starts the host and the built app and runs the
Playwright tests (`PW_CHROMIUM=<chromium>` where Playwright's own browser is not installed). The lists are computed in the
browser from every row of the generated lists (`src/lib/landscape.ts`): the inherited protection needs and what a rollup
can't say yet; a system's components, a certificate's accounts and what a vendor makes or supports are the server's
rollup columns.
The look is Atlas's (ADR-005 §2): `src/atlas-theme.css` sets tarol-design's tokens; `e2e/a11y.spec.ts` runs axe (WCAG 2.1 AA)
over the main pages, in CI too (`catalogue end-to-end`).
A list's filters, search, sort and tab are in the URL (`?list=…` before the hash), so a filtered list is a link; "Show on
map" highlights the systems of the rows shown (`src/lib/url-state.ts`).
Screenshots: [docs/screenshots](docs/screenshots).

