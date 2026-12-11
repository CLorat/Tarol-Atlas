# ADR-004: A test deployment after every merge to `main`

* Status: accepted (2026-12-10)
* Decided by the owner (2026-12-10): **option A, one Hetzner Cloud VM**; **basic auth** at the proxy for now (a fixed
  test user behind it, no identity provider yet); the domain **`atlas.lorat.eu`** (the catalogue at
  `catalogue.atlas.lorat.eu`).
* Changed by ADR-005 M7 (2026-12-11): `atlas.lorat.eu` serves the catalogue, the Atlas server moved to
  `legacy.atlas.lorat.eu`, and `catalogue.atlas.lorat.eu` redirects (308) to `atlas.lorat.eu`; the health check follows
  (`deploy/README.md`); the catalogue is published as `tarol-atlas:sha-…`, the Atlas server as `tarol-atlas:legacy-sha-…`
  (O-10). The names below are those of 2026-12-10.
* Built as described below; how to set it up, roll back and tear down: [deploy/README.md](../../deploy/README.md).
* Purpose: try the Atlas server and the catalogue in a browser after every merge. It is for prototyping: simple and cheap
  beat highly available.

## Context

What there is to deploy **[verified by reading]**:

| | Atlas server | Catalogue |
|---|---|---|
| Code | `src/Tarol.Atlas.Server`, `ui/` | `catalogue/net/Landscape.Host`, `catalogue/ui` |
| Image | `Dockerfile` at the root (UI + server + git, non-root, `HEALTHCHECK` on `/health/live`) | none yet |
| Tarol packages | packed from the pinned Tarol-Net tag (`eng/tarol-feed.sh`, no token) | GitHub Packages NuGet (`catalogue/net/nuget.config`, token with `read:packages`) |
| npm `@clorat/*` | GitHub Packages, `NODE_AUTH_TOKEN` build secret | the same |
| State | a git clone in `/data`; the landscape is read from a folder or repository | **everything in memory**: store, read models, audit, search start empty on every start |
| Seed | the bundled example (`/app/example`) | `Catalogue:Seed` runs `seed/example-landscape.json` through the commands before the host listens |
| Sign-in | none by default (read-only for everyone); Zitadel or Entra ID optional (ADR-003) | **Development only** (`DevelopmentSignIn`, every request is `dev` with `viewer,editor`, and `X-Dev-Roles` picks any role). Every other environment registers no scheme and refuses every call |
| Health | `/health/live`, `/health/ready` | none; `/api/me` answers 200 once the seed is in |
| Static files | the server serves `wwwroot` | the host serves no files; `vite preview` proxies `/api` and `/tarol` in the e2e tests |

`ci.yml` already builds and tests everything (jobs `ui`, `catalogue`, `dotnet`, `e2e`, `container`) on every push and pull
request, with `permissions: contents: read` and `packages: read`.

## Decision

### 1. Where: one Hetzner Cloud VM with Docker Compose and Caddy (decided)

#### Comparison

| | **A. Hetzner Cloud VM** (recommended) | **B. Azure Container Apps** |
|---|---|---|
| What runs | one CX23 (2 vCPU, 4 GB, 40 GB disk, Nuremberg/Falkenstein/Helsinki) with Docker; `caddy`, `atlas`, `catalogue` in one compose project | a Container Apps environment (consumption) with two apps; built-in ingress and TLS |
| Monthly cost | **≈ €6** (CX23 €5.99 incl. IPv4 after Hetzner's 2026 price change, billed hourly with that monthly cap) **[unverified]**: the price is from third-party pages, check Hetzner's price list. Backups +20 %, not needed (nothing to keep). Traffic: 20 TB included | **≈ $0 – 25**, depending on replicas. Two apps at 0.5 vCPU / 1 GiB with one replica always on: ≈ 2.4 M vCPU-s and 4.8 M GiB-s above the free grant (180 000 vCPU-s, 360 000 GiB-s a month), ≈ $22 a month if idle, more when active. Scale to zero costs almost nothing but cold-starts both apps (a .NET start, a git clone, the seed) on the first request **[unverified]**: the free grant is from Microsoft's billing page, the per-second rates are from memory; the price page shows them only in its calculator. Plus Log Analytics ingestion (small) |
| Setup effort | small: `tofu apply` (server, firewall, SSH key, cloud-init that installs Docker), one DNS record, five GitHub secrets | medium: resource group, environment, two apps, a user-assigned identity or app registration with a federated credential for GitHub OIDC, a role assignment, GHCR credentials on the apps, Bicep |
| Clicked by hand once | Hetzner: create a project and an API token. DNS: one A record (or a wildcard) | Azure: subscription and resource group; Entra: an app registration (or managed identity) with a federated credential for `repo:CLorat/Tarol-Atlas:ref:refs/heads/main` and *Contributor* on the resource group; custom domain validation if a domain is wanted |
| How a deploy works | CI pushes images to GHCR; the deploy job copies `compose.yml` and `Caddyfile` over SSH, logs the VM in to GHCR with the job's short-lived token, `docker compose pull && up -d`, logs out | CI pushes images to GHCR; `azure/login` (OIDC) and `az containerapp update --image …` per app |
| TLS and a domain | Caddy gets Let's Encrypt certificates automatically for `atlas.lorat.eu` and `catalogue.atlas.lorat.eu`. Without a domain, `<ip>.sslip.io` names work **[unverified]** | `*.azurecontainerapps.io` with TLS for free; a custom domain needs a TXT/CNAME validation and a managed certificate |
| The lock | Caddy `basic_auth` on both sites, one user, bcrypt hash; optional IP allowlist. Standard and tested locally | no basic auth in the ingress; IP restrictions on the ingress, or *Easy Auth* with Entra ID (a real login, but more setup, and the apps still see no user of their own) |
| Fits the product | Atlas targets on-premise Linux with Docker or systemd (ADR-002, `docs/operating.md`): the test VM is the same shape as a customer installation | a cloud runtime Atlas is not built for (git clone in an ephemeral replica, SSE and SignalR through a managed ingress) |
| Rollback | redeploy an earlier `sha-…` tag (workflow input) | the same, or switch revisions |
| Tear down | `tofu destroy` (or delete the server in the console); delete the DNS record and the GHCR packages if wanted | delete the resource group; remove the app registration / federated credential |
| Lock-in, surprises | none; the VM is yours to `ssh` into and debug (`docker compose logs`) | billing that depends on activity; cold starts; ingress and replica behaviour to learn |

**Recommendation: A, Hetzner.** A fixed €6 a month, a setup that is a page of OpenTofu and cloud-init, a lock that is a
standard proxy feature, and an installation that looks like the on-premise one Atlas is built for. Azure is attractive only
with scale to zero, and then every first visit waits for two cold starts and a fresh seed. App Service (B1, ≈ $13 a month
per plan **[unverified]**) has the same lock problem and adds nothing here.

### 2. Images and the pipeline (`ci.yml` extended, not duplicated)

* The existing `container` job builds the Atlas image; a new **`catalogue-image`** job builds the catalogue's (new
  `catalogue/Dockerfile`, §3) and starts it once with the seed, checking `/api/me` like `container` checks `/health/ready`.
* A new **`publish`** job, only on `push` to `main`, `needs` every test job (`ui`, `catalogue`, `dotnet`, `e2e`,
  `container`, `catalogue-image`). It builds and pushes both images to GHCR as `ghcr.io/clorat/tarol-atlas` and
  `ghcr.io/clorat/tarol-atlas-catalogue`, tagged `sha-<commit>` and `main`. Permission `packages: write` for this job
  only; the token is the job's `GITHUB_TOKEN`, no personal token. A failing job anywhere before it means nothing is pushed
  and nothing deployed.
* A new **`deploy`** job `needs: publish`, runs in the GitHub *environment* `staging` (its secrets, and optionally a
  required reviewer), and over SSH:
  1. copies `deploy/staging/compose.yml` and `deploy/staging/Caddyfile` to `/opt/atlas`;
  2. writes the tag to `.env` (`ATLAS_TAG=sha-…`);
  3. `docker login ghcr.io` with the job's `GITHUB_TOKEN` (valid for the job only), `docker compose pull`,
     `docker compose up -d --force-recreate catalogue` and `up -d` for the rest, `docker logout ghcr.io`.
* **Health check** after the deploy, from the runner through the public URLs with the basic-auth credentials:
  `https://atlas.lorat.eu/health/ready` and `https://catalogue.atlas.lorat.eu/api/me` (200 with the test user), and both
  must answer 401 without the password. The job retries for two minutes and fails otherwise.
* **Rollback**: a `workflow_dispatch` input `tag` (e.g. `sha-3f74acb…`) runs only `deploy` with that tag. Every pushed
  `sha-` tag stays in GHCR until deleted.
* Concurrency group `deploy-staging`, not cancelled in progress, so two merges deploy one after the other.
* **Preview per pull request: not now.** It needs a host name and a compose project per PR and cleanup when the PR closes,
  and GitHub does not give pull requests from forks the secrets. It can be added later on the same VM.

### 3. The catalogue's image: one image, the host serves the app

`catalogue/Dockerfile` (context `catalogue/`):

1. `node:22` stage: `pnpm install --frozen-lockfile` with the `npm_token` secret, `pnpm build` → `dist/`.
2. `dotnet/sdk:11.0` stage: restore with the same `packages_token` secret as NuGet's per-source credential variable
   (`NuGetPackageSourceCredentials_github`) **only in that `RUN`** (a secret mount, never a layer), then
   `dotnet publish Landscape.Host -c Release`.
3. `dotnet/aspnet:11.0` runtime: the host, `dist/` as `wwwroot`, `seed/example-landscape.json` at `/app/seed/`, user
   `app`, port 8080, `Catalogue__Seed=/app/seed/example-landscape.json` by default.

Backend change (hand-written host, not generated): `Program.cs` serves `wwwroot` (`UseDefaultFiles`, `UseStaticFiles`) when
it exists. The app uses hash routes (`#/map`) and relative asset paths (`base: './'`), so no fallback route is needed; `/api`
and `/tarol` are the host's own, as with `vite preview`. One origin, no CORS.

**The catalogue's data is lost on every restart, every deploy and every VM reboot.** The deploy recreates the container on
purpose, so every deploy starts from the example landscape. Nothing anyone types on the test site is kept.

### 4. Access: basic auth at the proxy, a fixed test user behind it

The smallest safe option, in two layers:

1. **Caddy** asks for basic auth on both sites (one user, password hashed with `caddy hash-password`; the hash is a GitHub
   secret written to the VM's `.env`, never in git). Only Caddy publishes ports (80, 443); `atlas` and `catalogue` are on the
   compose network only. The Hetzner firewall allows 22, 80, 443, and 22 can be restricted to known addresses.
2. **Catalogue, environment `Staging`** (new): signs every request in as one **fixed test user** from configuration
   (`Catalogue:TestUser:User`, `:Roles`, `:Tenant`), with the role header **ignored**. Development keeps its behaviour
   (`X-Dev-Roles`); Production keeps refusing every call. The host refuses to start in Staging without
   `Catalogue:TestUser:User` configured, so a misconfiguration fails loudly instead of serving anonymously. Development
   sign-in is never run publicly as it is.
   Tests: `catalogue/net/Landscape.Tests/SignInTests.cs` (Staging ignores `X-Dev-Roles`, refuses to start without the user,
   Production signs nobody in), and CI's `catalogue image` job checks the same on the built image.

   The Atlas server runs without an identity provider (`Atlas:Auth:Provider=none`): read-only for everyone who passes
   Caddy, on the bundled example (`Atlas__Source__Path=/app/example`).

Everyone with the password is the same user; the history shows `test` for every change. That is enough for a prototype.

**A real identity provider instead** is more work than it looks for the catalogue: its app has no login (`@clorat/tarol-oidc`
is used only by the Atlas viewer), the host would need JwtBearer and a role mapping, and the IdP itself must run somewhere
(Zitadel Cloud's free tier, or Entra ID). The Atlas server already supports both (ADR-003). Worth doing as its own step
once the catalogue needs real users; it is not needed for a test site. Gap recorded in `docs/upstream-suggestions.md`: a
"fixed user for a locked test environment" scheme, and health endpoints, are things every Tarol app host writes by hand.

### 5. Infrastructure as code

* `deploy/staging/tofu/`: OpenTofu with the `hetznercloud/hcloud` provider: the owner's SSH key (root, for maintenance), a
  firewall (22, 80, 443), one `cx23` server with `cloud-init.yaml` (Docker and Compose from Ubuntu's archive, a `deploy`
  user in the `docker` group with the deploy key, `/opt/atlas`, unattended upgrades, SSH password login off). State stays
  local (one person, one VM); the `HCLOUD_TOKEN` stays on the owner's machine, not in GitHub. The `deploy` user can run
  docker and is therefore as powerful as root on the VM: the deploy key is the key to the machine, and it is the only
  secret that is.
* DNS is not in code (where `lorat.eu` is hosted is not part of this repository): two manual records.

Secrets (GitHub → Settings → Environments → `staging`):

| Secret | What | Permissions |
|---|---|---|
| `STAGING_HOST` | the VM's host name or IP | – |
| `STAGING_SSH_KEY` | private half of a new ed25519 key, only for deploys | logs in as `deploy` (docker group) on that VM only |
| `STAGING_KNOWN_HOSTS` | the VM's host key line (`ssh-keyscan`), so the job does not trust on first use | – |
| `STAGING_BASIC_AUTH_USER`, `STAGING_BASIC_AUTH_PASSWORD` | the lock's credentials, used by the health check | – |
| `STAGING_BASIC_AUTH_HASH` | `caddy hash-password` of that password, written to the VM | – |
| variable `STAGING_DOMAIN` (optional) | default `atlas.lorat.eu` → `atlas.lorat.eu`, `catalogue.atlas.lorat.eu` | – |

No personal access token: pushing to GHCR and reading `@clorat` npm and Tarol NuGet packages use the workflow's
`GITHUB_TOKEN` (`packages: write` in `publish`, `packages: read` elsewhere), and the VM pulls with the deploy job's token.

### 6. What the owner does once by hand (option A)

1. Hetzner Console: create a project, create an API token (*Read & Write*), keep it locally as `HCLOUD_TOKEN`.
2. `ssh-keygen -t ed25519 -f atlas-deploy` locally; `tofu apply` in `deploy/staging/tofu` (prints the IP).
3. DNS for `lorat.eu`: A records `atlas.lorat.eu` and `catalogue.atlas.lorat.eu` → that IP.
4. GitHub: create the environment `staging` with the secrets above; `ssh-keyscan <ip>` for `STAGING_KNOWN_HOSTS`.
5. Merge to `main`, or run the workflow by hand.

Tear down: `tofu destroy`, delete the DNS record, the `staging` environment, and optionally the GHCR packages.

## Consequences

* Every merge to `main` that passes CI is on the test site within minutes, both apps; the catalogue restarts from the seed.
* Cost ≈ €6 a month, fixed; one VM to keep patched (unattended upgrades).
* The test site is one shared identity behind one password: fine for trying things, wrong for anything with real data.
