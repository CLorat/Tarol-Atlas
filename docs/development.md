# Development

How to work on Atlas itself. Building and testing: [AGENTS.md](../AGENTS.md) and the CI workflow; running it in production:
[operating.md](operating.md).

## Running it locally (Aspire)

`eng/AppHost` starts everything with one command and shows it in the Aspire dashboard (`http://localhost:18888`): the
server, the web app with hot reload and, with login, Zitadel. Everything starts fresh on each run.

Once, before the first run (in Git Bash on Windows):

```bash
eng/tarol-feed.sh                            # the Tarol-Net packages Atlas uses, into artifacts/tarol-feed
cd ui && corepack enable && pnpm install     # needs NODE_AUTH_TOKEN with read:packages (Tarol-Svelte is on GitHub Packages)
```

Then one of these (or F5 in Visual Studio or Rider with the profile `login` or `no-login`, or `aspire run` in `eng/AppHost`):

```bash
dotnet run --project eng/AppHost --launch-profile no-login     # no Docker: read-only, no login
```

```bash
dotnet run --project eng/AppHost --launch-profile login        # login and editing with Zitadel (needs Docker)
```

```bash
dotnet run --project eng/AppHost --launch-profile no-login -- --landscape <folder>   # your own landscape; without it, the example
```

| Option | Default | What |
|---|---|---|
| `--login true\|false` | `true` | with login: PostgreSQL and Zitadel as containers, the Zitadel setup, a local git repository seeded with the landscape, Atlas with editing on; without: no containers, Atlas reads the folder in place and reloads when a file changes |
| `--landscape <folder>` | `examples/webshop-fra1` | the landscape, absolute or relative to the repository; with login it is copied into the repository, so your folder is never changed |
| `--ui false` | | no Vite dev server; the server serves the web app as `pnpm build` wrote it (the automated check uses this) |

| URL | What |
|---|---|
| `http://localhost:5173` | the web app (Vite, hot reload; proxies `/api` and `/tarol` to Atlas) – open this one |
| `http://localhost:5080` | Atlas: the API, and the built web app if `pnpm build` ran |
| `http://localhost:8080` | Zitadel (login only) |
| `http://localhost:18888` | the Aspire dashboard: resources, logs, traces |

The build prints one warning, `ASPIRE010` (below); it does not stop anything. The profile `no-login` sets the variable
`login=false` rather than an argument, because arguments after `--` replace a profile's arguments. On Windows, git marks
its object files read-only, so the AppHost and the server clear that before they delete a repository from an earlier run.
If a process from the last run still holds a file there, the AppHost says so: stop it and run again.

On Windows, start the terminal or the IDE **without** "Run as administrator". Elevated, Aspire 13.6.1 and later cannot start
its orchestrator (DCP): it waits two minutes and fails with `TimeoutRejectedException` in `EnsureKubernetesAsync`, and DCP's
log says `restricted file path traverses a reparse point` for every path
([microsoft/dcp#296](https://github.com/microsoft/dcp/issues/296),
[microsoft/aspire#20845](https://github.com/microsoft/aspire/issues/20845); fixed in DCP, not yet in an Aspire release).
Moving `TEMP` does not help.

The ports are fixed: `5173` and `5080` are the login's redirect URIs and `8080` is the issuer. Stop another process on
them first.

### With login

| Resource | What |
|---|---|
| `postgres` | Zitadel's database |
| `zitadel` | Zitadel v4.20.3 at `http://localhost:8080` (the issuer) |
| `zitadel-setup` | `eng/ZitadelSetup`: the project with the roles `viewer` and `editor`, the web app (PKCE, redirects to `:5080` and `:5173`), test users, two machine users for scripts |
| `atlas` | the server at `http://localhost:5080` with Zitadel and a local bare repository seeded with the landscape as its source |
| `ui` | Vite at `http://localhost:5173` |

| User | Roles |
|---|---|
| `jane`, `max` | viewer, editor |
| `vera` | viewer |
| `nora` | none (sees "No access") |

Passwords are generated on each run, in `<temp>/tarol-atlas-dev/zitadel/users.txt` (`eng/apphost.sh` with
`ATLAS_STAY_UP=1` also prints them). Open `http://localhost:5173`, log in, and open an edit session as Jane; log in as Max
in a private window to edit in the same session. The session branches land in `<temp>/tarol-atlas-dev/landscape.git`
(`git --git-dir=… log --all --oneline`).

### Without Aspire

```bash
dotnet run --project src/Tarol.Atlas.Server -- --urls http://localhost:5080 --Atlas:Source:Path=examples/webshop-fra1
cd ui && pnpm dev            # http://localhost:5173, /api proxied to :5080
```

Without an identity provider everyone reads and nobody edits.

## The automated check

`eng/apphost.sh` runs the AppHost with login and without Vite (`--ui false`, after `cd ui && pnpm build`) and tests these:
* without a login, the API answers 401;
* the viewer reads but cannot open a session;
* the editor's name comes from userinfo;
* a session's branch is pushed to the repository;
* Jane, Vera and Nora log in through Zitadel's login page in a browser;
* editing in the browser (`eng/apphost-edit.cjs`): Jane opens a session and Vera joins it read-only, both are shown as
  present, Jane's field edit reaches Vera's sidebar without a reload, an interface is added, the code editor completes from
  the server and saves by itself, typing in it fires no shortcut, the impact lists the change, no new error, discard goes
  back to `main`.

Its screenshots go to `artifacts/apphost/`; the `editing-*.png` there are the ones in `docs/screenshots/`. It needs Playwright's Chromium (`ui/node_modules`).

The AppHost is not in `Tarol.Atlas.slnx`, so the product's build does not restore Aspire. It builds with one warning,
`ASPIRE010` (the Aspire CLI bundle is off), from Aspire's own build targets; Tarol-Net's sample AppHost has the same. It
turns reflection-based JSON back on (`JsonSerializerIsReflectionEnabledByDefault`), because Aspire's orchestrator needs it;
the product keeps it off.
