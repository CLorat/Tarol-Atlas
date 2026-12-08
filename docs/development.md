# Development

How to work on Atlas itself. Building and testing: [AGENTS.md](../AGENTS.md) and the CI workflow; running it in production:
[operating.md](operating.md).

## The web app against a server

```bash
dotnet run --project src/Tarol.Atlas.Server -- --urls http://localhost:5080 --Atlas:Source:Path=examples/webshop-fra1
cd ui && pnpm dev            # http://localhost:5173, /api proxied to :5080
```

Without an identity provider everyone reads and nobody edits.

## Login and editing on one machine (Aspire)

`eng/AppHost` starts what editing needs, fresh on every run (needs Docker and the .NET SDK):

| Resource | What |
|---|---|
| `postgres` | Zitadel's database |
| `zitadel` | Zitadel v4.20.3 at `http://localhost:8080` (the issuer) |
| `zitadel-setup` | `eng/ZitadelSetup`: the project with the roles `viewer` and `editor`, the web app (PKCE, redirects to `:5080` and `:5173`), test users, two machine users for scripts |
| `atlas` | the server at `http://localhost:5080` with Zitadel, the web app from `src/Tarol.Atlas.Server/wwwroot`, and a local bare repository seeded with the example as its source |

```bash
(cd ui && pnpm build)                        # the web app the server serves
ATLAS_STAY_UP=1 eng/apphost.sh               # starts, waits, prints the users and passwords; Ctrl-C stops everything
```

| User | Roles |
|---|---|
| `jane`, `max` | viewer, editor |
| `vera` | viewer |
| `nora` | none (sees "No access") |

Passwords are generated on each run and printed (also in `<temp>/tarol-atlas-dev/zitadel/users.txt`). Open
`http://localhost:5080` (or `pnpm dev` for `http://localhost:5173`), log in, and open an edit session as Jane; log in as Max
in a private window to edit in the same session. The session branches land in `<temp>/tarol-atlas-dev/landscape.git`
(`git --git-dir=… log --all --oneline`). The Aspire dashboard is at `http://localhost:18888`.

The catalogue (`catalogue/`, the model-generated app with forms) has an AppHost of its own without containers:
`dotnet run --project eng/CatalogueAppHost` (Landscape.Host on `:5081` with the seed, the UI on `http://localhost:5174`;
`catalogue/README.md`). It can run beside this one.

`eng/apphost.sh` without `ATLAS_STAY_UP` is the automated check. It tests these:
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
