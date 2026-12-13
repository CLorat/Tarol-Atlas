# Deploying Tarol Atlas

> Cycle 2 (2026-12-13): the test site shows the first cycle, deployed from the branch `legacy/v1` (see `docs/legacy.md`).
> This stack moves to the new product when it has something to show. The new product's image and its PostgreSQL are in
> [atlas/](atlas/compose.yml) (D-15); the files below are the first cycle's.

| Folder / file | For |
|---|---|
| `docker-compose.yml` | Running the Atlas server on your own host, following a landscape repository ([docs/operating.md](https://github.com/CLorat/Tarol-Atlas/blob/legacy/v1/docs/operating.md)) |
| `atlas.service`, `atlas.env.example` | the same as a systemd service |
| `install-windows-service.ps1` | the same as a Windows service |
| `staging/` | **the test site**: both apps after every merge to `main` (below; design in [ADR-004](https://github.com/CLorat/Tarol-Atlas/blob/legacy/v1/docs/adr/004-test-deployment.md)) |

## The test site

After every merge to `main` that passes CI, the Atlas server and the catalogue run on one Hetzner VM:

* <https://atlas.lorat.eu>: the catalogue, the one app (ADR-005), signed in as one fixed test user (`test`, roles `viewer`
  and `editor`).
* <https://legacy.atlas.lorat.eu>: the Atlas server on its bundled example, kept as legacy (ADR-005 O-1; read-only, no
  login of its own).
* <https://catalogue.atlas.lorat.eu>: the catalogue's old name, a permanent redirect (308) to <https://atlas.lorat.eu>
  with the path and query.

Both apps ask for one shared user name and password first (basic auth at the proxy).

> **The catalogue keeps nothing.** Its store, read models, history and search are in memory. Every deploy, every restart
> and every reboot starts again from the example landscape (`catalogue/seed/example-landscape.json`); whatever was entered
> on the test site is lost. It is a place to try things, not to keep them.

### How it works

```
merge to main ─▶ CI: ui, catalogue, .NET, e2e, container image, catalogue image   (any failure: nothing is published)
                  └▶ publish: the tested images → ghcr.io/clorat/tarol-atlas: the catalogue as :sha-<commit> and :main,
                      Atlas (legacy) as :legacy-sha-<commit> and :legacy-main
                      └▶ deploy (deploy.yml, environment "staging"):
                           scp compose.yml, Caddyfile, deploy.sh → /opt/atlas;  .env from the secrets
                           ssh: docker login with the job's token → compose pull → up → recreate caddy if the Caddyfile
                                changed → recreate catalogue → logout
                           health check: https://atlas.lorat.eu/api/me and https://legacy.atlas.lorat.eu/health/ready
                           with the password = 200, without = 401; catalogue.atlas.lorat.eu = 308 to atlas.lorat.eu;
                           otherwise the job fails
```

On the VM (`/opt/atlas`), `compose.yml` runs three containers: `caddy` (ports 80 and 443, certificates from Let's Encrypt
kept in the volume `caddy-data`, basic auth on both apps), `atlas` and `catalogue` (no published ports; reachable only
through Caddy). The catalogue runs as the environment `Staging`: every request is the fixed user `Catalogue:TestUser`, the
header `X-Dev-Roles` is ignored, and the host refuses to start without that user. Development's sign-in never runs there.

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

4. **DNS** for `lorat.eu`: three A records to that address (AAAA to `ipv6` if you like): `atlas.lorat.eu`,
   `legacy.atlas.lorat.eu` and `catalogue.atlas.lorat.eu` (or one `*.atlas.lorat.eu` plus `atlas.lorat.eu`).
   Caddy gets the certificates on the first deploy once the names resolve.

5. **The password**: choose a user name and a password, then hash it:

   ```bash
   docker run --rm caddy:2.10 caddy hash-password --plaintext '<password>'
   ```

6. **GitHub**: *Settings → Environments → New environment* `staging` (optional: *Deployment branches* = `main` only, or a
   required reviewer). Add these **environment secrets**:

   | Secret | Value |
   |---|---|
   | `STAGING_HOST` | the `ipv4` from step 3 |
   | `STAGING_SSH_KEY` | the private key: the whole of `~/.ssh/atlas-deploy` |
   | `STAGING_KNOWN_HOSTS` | the VM's host keys: `ssh-keyscan -t ed25519 <ipv4>` (compare its fingerprint with `ssh root@<ipv4> ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`) |
   | `STAGING_BASIC_AUTH_USER` | the user name of step 5 |
   | `STAGING_BASIC_AUTH_PASSWORD` | the password of step 5 (the health check logs in with it) |
   | `STAGING_BASIC_AUTH_HASH` | the hash of step 5 (`$2a$14$…`) |

   Optional **environment variable** `STAGING_DOMAIN` (default `atlas.lorat.eu`).

   No personal access token is needed: CI pushes to GHCR and reads the `@clorat` and Tarol packages with the workflow's own
   `GITHUB_TOKEN` (`packages: write` only in the `publish` job), and the VM pulls with the deploy job's token, which expires
   when the job ends.

7. **First deploy**: merge to `main`, or *Actions → CI → Run workflow* on `main`.

### Rollback

*Actions → Deploy → Run workflow*, tag `sha-<full commit>` of an earlier `main` commit (the commits of `main`, or the
tags listed under the repository's *Packages*). Only that job runs; it deploys both images of that commit and checks them.
The next merge to `main` deploys the newest again.

A rollback reaches back only to the image rename (ADR-005 M7, O-10): before it, `tarol-atlas:sha-…` was the Atlas server
and there is no `legacy-sha-…` tag, so `docker compose pull` fails and the running containers stay as they are.

### Looking at the VM

```bash
ssh root@<ipv4>
```

```bash
cd /opt/atlas && docker compose ps && docker compose logs --tail 100 catalogue
```

Restart the catalogue from the seed by hand: `docker compose up -d --force-recreate catalogue`. Security updates install
themselves (unattended-upgrades); reboot now and then (`reboot`; the containers come back, the catalogue from the seed).

### Changing the password

Update `STAGING_BASIC_AUTH_PASSWORD` and `STAGING_BASIC_AUTH_HASH`, then run *Deploy* with the current tag: the job rewrites
`.env` and Caddy reads it on restart (`docker compose up -d` recreates `caddy` when its environment changed).

### Tear down

```bash
cd deploy/staging/tofu && tofu destroy
```

Then delete the two DNS records, the GitHub environment `staging`, and, if you like, the packages `tarol-atlas` and
`tarol-atlas-catalogue` (the catalogue's images before ADR-005 M7) under the organisation's *Packages*. Remove the CI jobs `publish` and `deploy` if it is not coming
back.

### Run the stack locally

With images built locally (`docker build … -t ghcr.io/clorat/tarol-atlas:local catalogue` and
`docker build … -t ghcr.io/clorat/tarol-atlas:legacy-local .`), a `.env`
from `.env.example` with `ATLAS_TAG=local` and `ATLAS_DOMAIN=atlas.localhost`, then `docker compose up -d` in
`deploy/staging`: Caddy signs `*.localhost` with its own local CA
(`docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt .` to trust it).

### What it does not do

* No preview per pull request (ADR-004 §2).
* No real login: one shared password and one test user. A real identity provider is its own step (ADR-003, ADR-004 §4).
* No backups and no high availability: there is nothing to keep, and a broken VM is replaced by `tofu apply`.
