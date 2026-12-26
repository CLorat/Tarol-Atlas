# Deploying Tarol Atlas

> Cycle 2: the test site runs the new product from `main` (D-16), and the first cycle beside it from its last image
> (`docs/legacy.md`). Since D-105 this repository only publishes the image; the private repository **CLorat/tarol-deploy**
> deploys it. The new product's image with its PostgreSQL for your own machine is [atlas/](atlas/compose.yml) (D-15).

| Folder / file | For |
|---|---|
| `atlas/` | running the image with PostgreSQL on your own machine (D-15) |
| `glpi/` | GLPI 12 with MariaDB for development and the tests, set up without a browser (D-44; [glpi/README.md](glpi/README.md)) |
| `docker-compose.yml`, `atlas.service`, `atlas.env.example`, `install-windows-service.ps1` | the first cycle's Atlas server on your own host ([docs/operating.md](https://github.com/CLorat/Tarol-Atlas-Legacy/blob/main/docs/operating.md) on `legacy/v1`) |

## The test site

The VM, its proxy, the stacks and every deploy live in **CLorat/tarol-deploy** (D-105; its `README.md`), with the one GitHub
environment `development` and its secrets. This repository's CI publishes `tarol-atlas:sha-<commit>` and `:main` after a
merge to `main` (the first cycle's images are `v1-sha-<commit>` and `v1-main`; no new ones come); tarol-deploy deploys a new `:main` within the hour, at once
when started by hand there, and rolls back by tag.

* <https://atlas.dev.lorat.eu>: **Atlas** from `main`, signed in as one fixed test user (`test`, roles `viewer` and
  `editor`; `Atlas__TestUser__…`). Its data stays in PostgreSQL on the VM across deploys; the seed is loaded only into an
  empty store (a reset is a deploy by hand in tarol-deploy, after a backup).
* <https://glpi.dev.lorat.eu>: **GLPI 12** (D-44) with MariaDB, set up on every deploy by `provision.php` and
  `install-fields.sh`, which tarol-deploy takes from [glpi/](glpi/README.md) (its CI warns when they differ: change them
  here, then there).
* <https://legacy.dev.lorat.eu>: the first cycle's catalogue, from its last image `v1-main`.

All ask for one shared user name and password first (basic auth at the proxy). Until D-105 this repository deployed itself
to `atlas.lorat.eu`, `glpi.lorat.eu` and `legacy.atlas.lorat.eu` (`deploy/staging`, `deploy.yml`, `glpi-cleanup.yml`; in
git's history); that VM is gone, and its data with it.

## Switching on Entra ID (later)

Atlas can sign people in with Microsoft Entra ID (D-78, Tarol's `Tarol.Security.EntraId`). It is wired, **not configured**:
the test site keeps its fixed test user behind Caddy's lock. Once both values below are set, Entra ID replaces the test user;
while either is empty, nothing changes.

1. In Entra ID, register Atlas: one app registration, `"requestedAccessTokenVersion": 2` in its manifest (v1.0 tokens are
   refused); under *Expose an API* the App ID URI `api://<its client id>` and the scope **`access_as_user`**; the app roles
   **`viewer`** and **`editor`** (Atlas's roles), assigned to the users or groups who may read and change; under
   *Authentication* a **single-page application** platform (not *Web*: the browser redeems the code itself, with PKCE) with
   the site's root (`https://<host>/`, with the trailing slash) as its one redirect URI. The app sends exactly this on every
   page and comes back to the page it was opened on through the login's state (D-120), so no other path is registered. One
   directory only: Atlas has one tenant, the directory's (`EntraIdTenants.Of`).
2. Set the GitHub environment **variables** (not secrets; they are ids) of `development` in tarol-deploy:
   `ATLAS_ENTRA_TENANT_ID` (the directory's tenant id) and `ATLAS_ENTRA_CLIENT_ID` (the API's application id). Its deploy
   writes them into the Atlas stack's `.env`, whose `compose.yml` passes them as `Atlas__EntraId__TenantId` and
   `Atlas__EntraId__ClientId`. Other keys of `Atlas:EntraId` are Tarol's `EntraIdOptions`
   (`Audiences`, `GroupRoles`, `Instance`).
3. Nothing to build: the web app asks the host at start (`GET /api/sign-in`) and, when Entra ID is configured, signs in
   with Tarol-Svelte's Entra preset (`@clorat/tarol-oidc/entra-id`, PKCE, tokens in memory) and sends its access token.
   The scope it asks for is `api://<client id>/access_as_user` unless `Atlas__EntraId__ApiScope` says otherwise (tarol-deploy doesn't set it yet). Without
   Entra the host answers `{"entraId":null}` and the app calls the API as today.
4. Whoever is not signed in sees *Sign in to Atlas* with *Sign in with Microsoft*; when Entra ID refuses, the page says why
   in plain words (D-120). An account without `viewer` or `editor` is told to ask for
   one; assign the roles (or set *Assignment required* on the enterprise application so that only assigned users get in).
   Users then sign in as `Actor.User(oid)`. The seed's data stays in the test user's tenant; with Entra the tenant is the
   directory's, so a test site switched over starts from a reset (or the data moved), which the owner decides then.
