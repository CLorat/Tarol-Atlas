# Deploying Tarol Atlas

> Cycle 2: the test site runs the new product from `main` (D-16), and the first cycle beside it from the branch `legacy/v1`
> (`docs/legacy.md`). The new product's image with its PostgreSQL for your own machine is [atlas/](atlas/compose.yml)
> (D-15).

| Folder / file | For |
|---|---|
| `atlas/` | running the image with PostgreSQL on your own machine (D-15) |
| `staging/` | **the test site**: Atlas after every merge to `main` (below) |
| `glpi/` | GLPI 12 with MariaDB for development and the tests, set up without a browser (D-44; [glpi/README.md](glpi/README.md)) |
| `docker-compose.yml`, `atlas.service`, `atlas.env.example`, `install-windows-service.ps1` | the first cycle's Atlas server on your own host ([docs/operating.md](https://github.com/CLorat/Tarol-Atlas/blob/legacy/v1/docs/operating.md) on `legacy/v1`) |

## The test site

One Hetzner VM runs both cycles:

* <https://atlas.lorat.eu>: **Atlas**, this branch's product, after every merge to `main` that passes CI. Signed in as one
  fixed test user (`test`, roles `viewer` and `editor`; `Atlas__TestUser__…`).
* <https://legacy.atlas.lorat.eu>: the first cycle's catalogue, after every merge to `legacy/v1` (its own stack and
  deploy, `deploy/README.md` there).
* <https://catalogue.atlas.lorat.eu>: the catalogue's old name, a permanent redirect (308) to
  <https://legacy.atlas.lorat.eu> with the path and query.
* <https://check.lorat.eu>: **Tarol Workbook** (the warehouse's checklists), deployed from its own repository
  CLorat/Tarol-Workbook into `/opt/atlas/workbook`; this stack's Caddy routes the name to it on the network `edge`. 502
  until Workbook's first deploy (its `deploy/README.md`).
* <https://glpi.lorat.eu>: **GLPI 12** (D-44), the asset and service management Atlas will push to; deployed with
  Atlas, its data in MariaDB on the VM. Sign in as `glpi` with `STAGING_GLPI_ADMIN_PASSWORD` (below).

All of them ask for one shared user name and password first (basic auth at the proxy).

> **Atlas keeps its data** in PostgreSQL on the VM (D-15): a deploy, a restart or a reboot keeps what was entered. The
> organisation file (`seed/organisation.json`) is loaded only into an empty database, so a changed seed reaches the test
> site only after a reset (below). The first cycle's catalogue keeps nothing, as before.

### How it works

```
merge to main ─▶ CI: repository, model and backend, web app, container image (with PostgreSQL)  (any failure: nothing is published)
                  └▶ publish: the tested image → ghcr.io/clorat/tarol-atlas:sha-<commit> and :main
                      └▶ deploy (deploy.yml, environment "staging"):
                           scp compose.yml, Caddyfile, deploy.sh, glpi/provision.php → /opt/atlas;  .env from the secrets
                           ssh deploy.sh: the database password (made on the first deploy) → docker login with the job's
                                token → pg_dump to backups/, GLPI's MariaDB and config too → compose pull → up
                                --remove-orphans → recreate caddy if the Caddyfile changed → wait until atlas is healthy →
                                as many events as before or more → wait until glpi is healthy → glpi-provision.php →
                                "glpi health: glpi OK,db OK" → logout
                           check.sh: https://atlas.lorat.eu/api/me and https://legacy.atlas.lorat.eu/api/me with the
                           password = 200, without = 401; catalogue.atlas.lorat.eu = 308 to legacy.atlas.lorat.eu;
                           https://glpi.lorat.eu/api.php/status/all 200 and 401 (skipped with a warning while
                           the name doesn't resolve); otherwise the job fails
```

On the VM:

| Where | What |
|---|---|
| `/opt/atlas` | compose project `atlas-staging` (`staging/compose.yml`): `caddy` (ports 80 and 443, Let's Encrypt certificates in the volume `caddy-data`, basic auth), `atlas` and `postgres` (17, data in the volume `atlas-staging_atlas-db`), `glpi` (12.0.3, files and its encryption key in `atlas-staging_glpi-data`) and `glpi-db` (MariaDB 11.8.9, data in `atlas-staging_glpi-db`); no other published ports |
| `/opt/atlas/.env` | written by every deploy: image tag, domain, basic auth user and hash, the GLPI secrets, and the database password |
| `/opt/atlas/glpi-provision.php` | `deploy/glpi/provision.php`, run in the `glpi` container after every start (the API, the passwords, Atlas's API user and client) |
| `/opt/atlas/.db-password` | the database password (0600), made on the first deploy; **keep a copy**: without it the next deploy stops (below) |
| `/opt/atlas/backups/` | `atlas-<UTC time>.dump`, one per deploy (`pg_dump -Fc`, taken before the upgrade), the last 10 kept; beside them `glpi-<UTC time>.sql.gz` (`mariadb-dump`) and `glpi-config-<UTC time>.tar.gz` (GLPI's config with its encryption key, without which the stored secrets can't be read), the last 10 of each |
| `/opt/atlas/legacy` | compose project `atlas-legacy`: the first cycle's catalogue, deployed from `legacy/v1` |
| `/opt/atlas/workbook` | compose project `workbook-staging`: Tarol Workbook and its PostgreSQL, deployed from CLorat/Tarol-Workbook |
| network `edge` | shared by the projects: Caddy reaches the catalogue there as `legacy-catalogue:8080` and Workbook as `workbook:8080` |

Atlas runs as the environment `Staging`: every request is the fixed user `Atlas:TestUser`, the header `X-Dev-Roles` is
ignored, and the host refuses to start without that user.

**Order on the first deploy**: `legacy/v1`'s deploy has to have run once with its own stack (the catalogue on `edge`)
before `main`'s, or Caddy has nothing behind `legacy.<domain>` and the health check fails. `--remove-orphans` then takes
the first cycle's containers out of `atlas-staging`; their volume `atlas-staging_atlas-data` stays and can go
(`docker volume rm atlas-staging_atlas-data`).

### Setting it up once

You need: the Hetzner account, OpenTofu (or Terraform) on your machine, the DNS zone of `lorat.eu`, and admin rights on
the GitHub repository.

1. **Hetzner**: in the Console create a project (e.g. `atlas`), then *Security → API tokens → Generate*, permission
   **Read & Write**. Keep it on your machine only:

   ```bash
   export HCLOUD_TOKEN=<the token>
   ```

2. **Deploy key**: a new key, only for deploys (no passphrase: GitHub Actions uses it):

   ```bash
   ssh-keygen -t ed25519 -N '' -C atlas-deploy -f ~/.ssh/atlas-deploy
   ```

3. **The VM**:

   ```bash
   cd deploy/staging/tofu
   ```

   ```bash
   tofu init
   ```

   ```bash
   tofu apply -var admin_ssh_public_key="$(cat ~/.ssh/id_ed25519.pub)" -var deploy_ssh_public_key="$(cat ~/.ssh/atlas-deploy.pub)"
   ```

   It prints `ipv4` (and `ipv6`). A CX23 in Nuremberg costs about €6 a month. cloud-init needs a minute or two after
   that to install Docker; `ssh root@<ipv4> cloud-init status --wait` waits for it. The state (`terraform.tfstate`) stays
   in that folder, ignored by git; keep it, `tofu destroy` needs it.

4. **DNS** for `lorat.eu`: four A records to that address (AAAA to `ipv6` if you like): `atlas.lorat.eu`,
   `legacy.atlas.lorat.eu`, `catalogue.atlas.lorat.eu` (or one `*.atlas.lorat.eu` plus `atlas.lorat.eu`) and
   `glpi.lorat.eu`; a fifth, `check.lorat.eu`, for Tarol Workbook.
   Caddy gets the certificates on the first deploy once the names resolve.

5. **The password**: choose a user name and a password, then hash it:

   ```bash
   docker run --rm caddy:2.10 caddy hash-password --plaintext '<password>'
   ```

6. **GitHub**: *Settings → Environments → New environment* `staging` (optional: a required reviewer; if *Deployment
   branches* is restricted, allow both `main` and `legacy/v1`). Add these **environment secrets**:

   | Secret | Value |
   |---|---|
   | `STAGING_HOST` | the `ipv4` from step 3 |
   | `STAGING_SSH_KEY` | the private key: the whole of `~/.ssh/atlas-deploy` |
   | `STAGING_KNOWN_HOSTS` | the VM's host keys: `ssh-keyscan -t ed25519 <ipv4>` (compare its fingerprint with `ssh root@<ipv4> ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`) |
   | `STAGING_BASIC_AUTH_USER` | the user name of step 5 |
   | `STAGING_BASIC_AUTH_PASSWORD` | the password of step 5 (the health check logs in with it) |
   | `STAGING_BASIC_AUTH_HASH` | the hash of step 5 (`$2a$14$…`) |
   | `STAGING_GLPI_DB_PASSWORD` | GLPI's MariaDB password; fixed when the database is first made (changing it: below) |
   | `STAGING_GLPI_ADMIN_PASSWORD` | the password of GLPI's `glpi` account (Super-Admin), to sign in at glpi.lorat.eu |
   | `STAGING_GLPI_API_PASSWORD` | the password of GLPI's API user `atlas-sync` |
   | `STAGING_GLPI_API_CLIENT_SECRET` | the secret of GLPI's OAuth client *Tarol Atlas* (id `tarol-atlas-staging`) |

   Make each GLPI value with `openssl rand -hex 24` (12 characters at least; no quote: the job writes them in single
   quotes). The deploy stops while one of them is missing.

   Optional **environment variables** `STAGING_DOMAIN` (default `atlas.lorat.eu`) and `STAGING_GLPI_DOMAIN` (GLPI's
   name, default `glpi.lorat.eu`).

   No personal access token is needed: CI pushes to GHCR and reads the `@clorat` and Tarol packages with the workflow's own
   `GITHUB_TOKEN` (`packages: write` only in the `publish` job and the image mirror's jobs), and the VM pulls with the
   deploy job's token, which expires when the job ends. That login covers the mirror's images too (D-63).

7. **First deploy**: merge to `legacy/v1` first, then to `main` (or *Actions → CI → Run workflow* on each, in that order).

### Rollback

*Actions → Deploy → Run workflow* on `main`, tag `sha-<full commit>` of an earlier `main` commit (the commits of `main`, or
the tags listed under the repository's *Packages*). Only that job runs; it backs up, deploys that image and checks it. The
next merge to `main` deploys the newest again.

The database stays as it is: events are upcast, never rewritten, so an older image reads it only if no event version
changed since. If it doesn't start, restore the backup taken before the newer deploy (below).

The first cycle's tags are `v1-sha-<commit>` (deploy from `legacy/v1`). `sha-…` tags from before 2026-12-13 are the first
cycle's catalogue: don't deploy them here.

### Looking at the VM

```bash
ssh root@<ipv4>
```

```bash
cd /opt/atlas && docker compose ps && docker compose logs --tail 100 atlas
```

Security updates install themselves (unattended-upgrades); reboot now and then (`reboot`; the containers come back with
their data).

### Backups and the database

Restore a backup (Atlas stopped, so nothing writes meanwhile):

```bash
cd /opt/atlas && docker compose stop atlas
```

```bash
docker compose exec -T postgres pg_restore -U atlas -d atlas --clean --if-exists < backups/atlas-<time>.dump && docker compose start atlas
```

**Start again from the seed**: *Actions → Deploy → Run workflow* on `main` with the current tag and **reset** ticked.
`deploy.sh --reset` dumps the database as on every deploy, then runs `docker compose down`, removes the volume
`atlas-staging_atlas-db` (`.db-password` stays) and starts again: the empty store gets the seed, and the log shows "0 before,
N after". It refuses when the database isn't running or the dump fails, and a deploy after a push never resets (the input
exists only when the workflow is started by hand). Everything entered is gone; the dump in `backups/` is the way back
(restore above). `deploy/staging/deploy.test.sh` checks this against a fake docker (CI's repository job).

**`.db-password` lost**: the deploy stops with "the database volume exists but … .db-password is missing". The running
database container still has it: `docker exec atlas-staging-postgres-1 printenv POSTGRES_PASSWORD > .db-password && chmod
600 .db-password` (PostgreSQL keeps the password it was created with, whatever the environment says later). Otherwise reset
the database as above and restore a dump. The backups are on the same VM: copy one off it when it matters (`scp root@<ipv4>:/opt/atlas/backups/…`).

### GLPI

GLPI 12.0.3 and MariaDB 11.8.9, the images `deploy/glpi/compose.yml` pins (CI checks they are the same; D-44). The image
installs the database on the first deploy and updates it when a newer image comes. Every deploy then, in order:
`glpi/fetch-fields.sh` downloads the Fields plugin's archive pinned in `deploy/glpi/fields.version` to
`/opt/atlas/glpi/fields.tar.bz2` and checks its SHA-256 (kept while it holds), before the start; `install-fields.sh`
installs or updates the plugin in GLPI (D-46); `provision.php` turns the newer API on and the older one on for Atlas's API
client only (D-45), gives `glpi` its password, deactivates `tech`, `normal` and `post-only`, gives `atlas-sync` its profile
*Atlas sync* and its password, the OAuth client *Tarol Atlas* its secret and the scopes `api`, `status`, `graphql`, and sets
up the Fields block *Atlas* with the field *Atlas id*, which only *Atlas sync* writes. A changed secret takes effect with
the next deploy. So the secrets are the passwords: **a password changed in GLPI's web interface** (for `glpi` or
`atlas-sync`) **is overwritten by the next deploy**; change the secret instead. The deploy log shows `fields 1.25.1: …`,
`install-fields: fields 1.25.1 is enabled`, `provision: …` (six lines, no secret) and `glpi health: glpi OK,db OK`.
`STAGING_GLPI_API_CLIENT_SECRET` is also the older API's app token; no other secret is needed for it.

* **Atlas reaches GLPI inside the VM** at `http://glpi/api.php` (the project's network), with a token for `atlas-sync`
  (`deploy/glpi/README.md`), and at `http://glpi/apirest.php` for what the newer API can't (D-45), from the project's
  addresses (`172.16.0.0-172.31.255.255`) with the app token. From outside, the lock's basic auth takes the `Authorization`
  header a token needs, so the API is for Atlas only; Caddy refuses the older API (`/apirest.php`, `/api.php/v1`) from
  outside with 403, since behind the proxy every caller has Caddy's address, which that range admits; `check.sh` checks it.
  The web interface works behind the lock.
* **Atlas syncs with GLPI** (D-47) through `Atlas__Glpi__*` on the `atlas` service, from the secrets above
  (`STAGING_GLPI_API_CLIENT_SECRET`, `STAGING_GLPI_API_PASSWORD`); no other secret. *GLPI → Sync with GLPI* on the test site,
  first as a dry run; *GLPI sync runs* shows whether the run finished, and a run that could not reach GLPI says why.
* **Restore** a GLPI backup (GLPI stopped, so nothing writes meanwhile), and its config if the volume `glpi-data` was lost:

  ```bash
  cd /opt/atlas && docker compose stop glpi
  ```

  ```bash
  gunzip -c backups/glpi-<time>.sql.gz | docker compose exec -T glpi-db sh -c 'mariadb -uglpi -p"$MARIADB_PASSWORD" glpi' && docker compose start glpi
  ```

  ```bash
  docker compose exec -T glpi tar -C /var/glpi -xzf - < backups/glpi-config-<time>.tar.gz
  ```

* **Changing `STAGING_GLPI_DB_PASSWORD`**: don't, after the first deploy, unless the database changes with it. MariaDB keeps
  the password from its first start; a new secret alone leaves GLPI unable to connect. Change it in the database
  first (`docker compose exec glpi-db sh -c 'mariadb -uglpi -p"$MARIADB_PASSWORD" -e "SET PASSWORD = PASSWORD(\"<new>\")"'`), then the secret, then deploy.
* **After a reset of Atlas** (D-94): GLPI keeps what the earlier Atlas wrote, under Atlas ids no current item has: the
  assets beside the new ones, and the old Locations and Groups, which block the new tree (the twin to-dos). *Actions → GLPI
  clean-up → Run workflow* on `main`, mode **dry-run** (the default), prints per type what would go to GLPI's trash, which
  Location or Group would get the Atlas id of the current item of its name and parent (the sync then takes it over), and
  what is left; mode **trash** backs GLPI up first (`backups/glpi-<time>.sql.gz` and its config, as a deploy does) and does
  it. Only items with an Atlas id are looked at, never one made by hand, a change or a ticket; nothing is purged (*Restore*
  in GLPI's trash undoes it, the backup undoes the rest). The work is the running image's `Atlas.Host glpi-cleanup`,
  started by `glpi-cleanup.sh` in the `atlas` container with Atlas's settings; it refuses when Atlas holds no items.
* **Start GLPI again from nothing**: `docker compose stop glpi glpi-db && docker compose rm -f glpi glpi-db && docker volume
  rm atlas-staging_glpi-data atlas-staging_glpi-db`, then deploy. Atlas is not touched.

### Changing the password

Update `STAGING_BASIC_AUTH_PASSWORD` and `STAGING_BASIC_AUTH_HASH`, then run *Deploy* with the current tag: the job rewrites
`.env` and Caddy reads it on restart (`docker compose up -d` recreates `caddy` when its environment changed).

### Tear down

```bash
cd deploy/staging/tofu && tofu destroy
```

That deletes the databases (Atlas's and GLPI's) with the VM. Then delete the DNS records, the GitHub environment `staging`, and, if you like, the
packages `tarol-atlas` and `tarol-atlas-catalogue` (the catalogue's images before legacy/v1's ADR-005 M7) under the
organisation's *Packages*. Remove the CI jobs `publish` and `deploy` if it is not coming back.

### Run the stack locally

Every image comes from GHCR (D-63): Atlas's own, Microsoft's .NET images, and the Docker Hub images Atlas uses, copied to
`ghcr.io/clorat/mirror` (the list: [mirror/images.txt](mirror/images.txt)). Its packages take this repository's
visibility, public today, so pulling needs no login; should they become private, a machine outside CI logs in once with a
token that may read packages (`docker login ghcr.io`, a personal access token with `read:packages`, kept out of git).

With the image built locally (`docker build --secret id=packages_token,env=NODE_AUTH_TOKEN -t
ghcr.io/clorat/tarol-atlas:local .`), a `.env` from `staging/.env.example` with `ATLAS_IMAGE_TAG=local`,
`ATLAS_DOMAIN=atlas.localhost` and a database password, `docker network create edge`, then `docker compose up -d` in
`deploy/staging`: Caddy signs `*.localhost` with its own local CA
(`docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt .` to trust it). `legacy.atlas.localhost` answers
502 unless legacy/v1's stack runs on `edge` too. For Atlas alone, `deploy/atlas/compose.yml` is simpler.

### What it does not do

* No preview per pull request (legacy/v1 ADR-004 §2).
* No real login: one shared password and one test user. A real identity provider is its own step.
* No backups off the VM and no high availability: the dumps sit next to the database; a broken VM is replaced by
  `tofu apply` and starts again from the seed.

## Switching on Entra ID (later)

Atlas can sign people in with Microsoft Entra ID (D-78, Tarol's `Tarol.Security.EntraId`). It is wired, **not configured**:
the test site keeps its fixed test user behind Caddy's lock. Once both values below are set, Entra ID replaces the test user;
while either is empty, nothing changes.

1. In Entra ID, register Atlas: one app registration, `"requestedAccessTokenVersion": 2` in its manifest (v1.0 tokens are
   refused); under *Expose an API* the App ID URI `api://<its client id>` and the scope **`access_as_user`**; the app roles
   **`viewer`** and **`editor`** (Atlas's roles), assigned to the users or groups who may read and change; under
   *Authentication* a **single-page application** platform with the site's address (`https://<host>/`) as redirect URI. One
   directory only: Atlas has one tenant, the directory's (`EntraIdTenants.Of`).
2. Set the GitHub environment **variables** (not secrets; they are ids) of `staging`:
   `STAGING_ENTRA_TENANT_ID` (the directory's tenant id) and `STAGING_ENTRA_CLIENT_ID` (the API's application id). The deploy
   writes them as `ATLAS_ENTRA_TENANT_ID` and `ATLAS_ENTRA_CLIENT_ID` into `.env`; `compose.yml` passes them as
   `Atlas__EntraId__TenantId` and `Atlas__EntraId__ClientId`. Other keys of `Atlas:EntraId` are Tarol's `EntraIdOptions`
   (`Audiences`, `GroupRoles`, `Instance`).
3. Nothing to build: the web app asks the host at start (`GET /api/sign-in`) and, when Entra ID is configured, signs in
   with Tarol-Svelte's Entra preset (`@clorat/tarol-oidc/entra-id`, PKCE, tokens in memory) and sends its access token.
   The scope it asks for is `api://<client id>/access_as_user` unless `ATLAS_ENTRA_API_SCOPE` in `.env` (`Atlas__EntraId__ApiScope`) says otherwise. Without
   Entra the host answers `{"entraId":null}` and the app calls the API as today.
4. Users then sign in as `Actor.User(oid)`. The seed's data stays in the test user's tenant; with Entra the tenant is the
   directory's, so a test site switched over starts from a reset (or the data moved), which the owner decides then.
