# Deploying Tarol Atlas

| Folder / file | For |
|---|---|
| `docker-compose.yml` | Running the Atlas server on your own host, following a landscape repository ([docs/operating.md](../docs/operating.md)) |
| `atlas.service`, `atlas.env.example` | the same as a systemd service |
| `install-windows-service.ps1` | the same as a Windows service |
| `staging/` | **the test site's legacy part**: this branch's catalogue after every push to `legacy/v1` (below; design in [ADR-004](../docs/adr/004-test-deployment.md)); `staging/tofu` creates the VM |

## The test site

> **Since 2026-12-13 this branch is legacy** on the test site. The owner: "I want the new product cycle on main and
> atlas.lorat.eu, and the previous one on legacy.atlas.lorat.eu." The proxy (Caddy, TLS, the password), atlas.lorat.eu
> and the VM's setup belong to `main` now (its `deploy/README.md`); this branch deploys only its catalogue, below it.
> The Atlas server (`legacy-sha-…`, ADR-005 O-1) is retired: it is no longer published or deployed.

* <https://legacy.atlas.lorat.eu>: this branch's catalogue, signed in as one fixed test user (`test`, roles `viewer` and
  `editor`), behind main's password.
* <https://catalogue.atlas.lorat.eu>: the catalogue's old name, a permanent redirect (308) to legacy.atlas.lorat.eu
  (main's Caddyfile).

> **The catalogue keeps nothing.** Its store, read models, history and search are in memory. Every deploy, every restart
> and every reboot starts again from the example landscape (`catalogue/seed/example-landscape.json`); whatever was entered
> on the test site is lost. It is a place to try things, not to keep them.

### How it works

```
push to legacy/v1 ─▶ CI: ui, catalogue, .NET, e2e, container image, catalogue image   (any failure: nothing is published)
                     └▶ publish: the tested catalogue → ghcr.io/clorat/tarol-atlas:v1-sha-<commit> and :v1-main
                         └▶ deploy (deploy.yml, environment "staging"):
                              scp compose.yml, deploy.sh → /opt/atlas/legacy (compose project atlas-legacy);  .env: the tag
                              ssh: create the docker network "edge" if missing → docker login with the job's token →
                                   compose pull → up (the catalogue recreated: from the seed) → logout →
                                   wait until the container's health check (/api/me) is healthy, else fail
```

The catalogue publishes no port: it is on the network `edge` as `legacy-catalogue`, where main's Caddy (`/opt/atlas`,
compose project `atlas-staging`) reaches it. The health check runs on the VM because `legacy.<domain>` is main's to serve;
main's deploy checks that name through the proxy, with and without the password.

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

7. **First deploy**: main's deploy (the proxy and the new product), then a push to `legacy/v1` (or *Actions → CI → Run
   workflow* on `legacy/v1`) for the legacy catalogue.

### Rollback

*Actions → Deploy → Run workflow* on `legacy/v1`, tag `v1-sha-<full commit>` of an earlier `legacy/v1` commit, or
`sha-<full commit>` for the catalogue's images from before the second cycle took the domain. Only that job runs.

### Looking at the VM

```bash
cd /opt/atlas/legacy && docker compose ps && docker compose logs --tail 100 catalogue
```

Restart the catalogue from the seed by hand: `docker compose up -d --force-recreate catalogue`.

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
