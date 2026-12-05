# Operating Tarol Atlas

One process, `atlas-server`, serves the web app and the API. It reads the landscape from a folder or a git repository, checks
it, and re-checks it whenever the source changes. It needs no database and no cloud service; it writes only its git clone.

## Configuration

Settings come from `appsettings.json` next to the binary, environment variables (`Atlas__Source__Path`, double underscore
for each level) and the command line (`--Atlas:Source:Path=…`), in that order of precedence (last wins).
**Secrets – the webhook secret, a token in a repository URL – belong in environment variables, an environment file with
restricted permissions, or user secrets; never in a committed file.**

| Setting | Default | Meaning |
|---|---|---|
| `Atlas:Source:Path` | – | A local folder with `.atlas` files (or prototype `.yaml`), watched for changes. Relative to the working directory. |
| `Atlas:Source:Repository` | – | A git URL (https, ssh, or a local path) cloned into the data directory. Takes precedence over `Path`. |
| `Atlas:Source:Branch` | remote default | The branch to follow. |
| `Atlas:Source:SubPath` | – | The folder inside the repository that holds the landscape. |
| `Atlas:Source:PollInterval` | `00:05:00` | How often the repository is pulled; `00:00:00` turns polling off (webhook only). |
| `Atlas:Source:Debounce` | `00:00:00.400` | Quiet time after a file change before a folder is read again. |
| `Atlas:DataDirectory` | `.atlas-data` | Where git clones live (relative to the app folder; the container uses `/data`). |
| `Atlas:WebhookSecret` | – | Enables `POST /api/webhook` (see below). |
| `Atlas:PathBase` | – | Serve under a sub-path, e.g. `/atlas`. |
| `Atlas:KnownProxies` | – | Addresses of reverse proxies whose `X-Forwarded-*` headers are trusted. |
| `Atlas:ExamplePath` | `<app>/example` | The example offered on first start while no source is configured. |
| `ASPNETCORE_URLS` / `ASPNETCORE_HTTP_PORTS` | `http://localhost:5000` / `8080` in the container | Where Kestrel listens. |

Without a source the server starts empty and the web app offers to load the bundled example.

### Git credentials

Atlas runs the `git` command line, so anything git supports works and nothing is stored by Atlas: an SSH key of the service
user (`ssh://git@host/org/landscape.git`, the host key in `~/.ssh/known_hosts`), a credential helper, or a read-only token in
the URL given through an environment variable (`https://oauth2:<token>@git.example.com/org/landscape.git`). Atlas never shows
credentials: the URL is redacted in the UI, the API and the logs. Prompts are disabled (`GIT_TERMINAL_PROMPT=0`), so a
missing credential is a load error, not a hanging server. A local repository (a path) is read even when it belongs to
another user (a mounted volume).

### Re-reading the source

* **Folder**: watched; a change is picked up after the debounce time.
* **Repository**: pulled every `PollInterval`, and at once on `POST /api/webhook` with one of
  * GitHub: content type JSON, the secret as webhook secret (`X-Hub-Signature-256` is checked);
  * GitLab: the secret as secret token (`X-Gitlab-Token`);
  * anything else: `Authorization: Bearer <secret>`.
  The webhook answers `202` and the reload runs in the background; without `Atlas:WebhookSecret` it is `404`.
* Every hour the analysis is redone when the day changed, because risk acceptances expire by date.

If the source cannot be read (network, credentials, missing folder), the last good state stays served and `GET
/api/landscape` reports `loadError`; the web app shows it. Errors *in* the files are findings, not load errors.

## Login and roles

Without an identity provider (`Atlas:Auth:Provider` = `none`, the default) everyone who reaches the server reads the landscape
and nobody edits. With one, **nothing is readable without a login** (ADR-003): every `/api` call needs a token with the viewer
or the editor role; only `GET /api/auth` (what the web app needs to log in), `POST /api/webhook` (its own secret) and the
health endpoints are open. The web app logs in with the authorization code flow and PKCE; it is a public client, so there is
no client secret anywhere. Tokens stay in the browser's memory.

| Setting | Default | Meaning |
|---|---|---|
| `Atlas:Auth:Provider` | `none` | `none`, `zitadel` or `entra`. Anything else stops the start. |
| `Atlas:Auth:Authority` | – | The issuer, exactly as in the tokens: Zitadel's URL, or `https://login.microsoftonline.com/<tenant>/v2.0`. |
| `Atlas:Auth:Audience` | – | The API's audience: Zitadel's project id; Entra's application id URI (`api://atlas`) or client id. |
| `Atlas:Auth:ProjectFile` | – | Zitadel: a file holding the project id, used when `Audience` is empty (a setup step writes it). |
| `Atlas:Auth:ClientId` | – | The web app's client id. |
| `Atlas:Auth:Scopes` | – | Extra scopes the web app asks for; Entra: `api://atlas/.default`. |
| `Atlas:Auth:Roles:Viewer` / `:Editor` | `viewer` / `editor` | The role values that mean viewer and editor. |
| `Atlas:Auth:AllowHttp` | `false` | Accept an issuer on plain http. Local development only. |

The roles are read from the `roles` or `role` claim (a value or an array) and from Zitadel's
`urn:zitadel:iam:org:project:<id>:roles` claim. An editor is also a viewer. A logged-in user without either role sees "No
access" and gets `403 Auth.NoRole` from the API. The name shown in commits and in an edit session comes from the token's
`name` claim; Zitadel's access tokens have none, so Atlas asks the provider's userinfo endpoint once per user (cached for ten
minutes).

**Zitadel**: a project with the roles `viewer` and `editor` and "assert roles on authentication" on; an application of type
*User Agent* (PKCE, authentication method *none*) with JWT access tokens, "add user roles to the access token" on, and the
app's URL (e.g. `https://atlas.example.com/`, with the path base if any) as redirect and post-logout URI. Grant users the
roles in the project. `Audience` is the project id.

**Microsoft Entra ID**: one app registration for the API and the web app is enough:
1. *Expose an API*: application id URI `api://atlas` (or keep the default `api://<client id>`).
2. *App roles*: `Atlas.Viewer` and `Atlas.Editor`, allowed member types *Users/Groups*; assign them to users or groups under
   *Enterprise applications → Users and groups*. Turn on *Assignment required* there so nobody else can sign in.
3. *Authentication*: platform *Single-page application*, redirect URI the app's URL (`https://atlas.example.com/`).
4. *Manifest*: `"accessTokenAcceptedVersion": 2`, so the issuer is the v2.0 endpoint configured as authority.

```bash
Atlas__Auth__Provider=entra
Atlas__Auth__Authority=https://login.microsoftonline.com/<tenant id>/v2.0
Atlas__Auth__Audience=<client id>          # v2 tokens carry the client id as audience
Atlas__Auth__ClientId=<client id>
Atlas__Auth__Scopes__0=api://atlas/.default
Atlas__Auth__Roles__Viewer=Atlas.Viewer
Atlas__Auth__Roles__Editor=Atlas.Editor
```

To try login and editing on one machine, see [development.md](development.md) (Zitadel under Aspire).

## Running it

### Container

```bash
docker build --secret id=npm_token,env=NODE_AUTH_TOKEN -t tarol-atlas .
```

```bash
docker run -d -p 8080:8080 -v atlas-data:/data -e Atlas__Source__Repository=https://git.example.com/infra/landscape.git tarol-atlas
```

`NODE_AUTH_TOKEN` (read:packages) is needed to install the web app's `@clorat` packages from GitHub Packages; it is a build
secret and not stored in the image. The image runs as the non-root user `app`, listens on 8080, keeps clones in the volume
`/data`, contains git and has a health check. `deploy/docker-compose.yml` is a ready example.

### Linux service (systemd)

```bash
eng/publish.sh linux-x64
```

Copy `artifacts/publish/linux-x64` to `/opt/tarol-atlas`, then follow the comments in `deploy/atlas.service` (service
user, `/etc/tarol-atlas/atlas.env` from `deploy/atlas.env.example`). The unit uses `Type=notify`: the server reports
readiness to systemd and logs to the journal.

### Windows service

```bash
eng/publish.sh win-x64
```

Copy `artifacts/publish/win-x64`, then run `deploy/install-windows-service.ps1 -Path <folder> -Source <folder>` (or
`-Repository <url>`) as administrator. Git for Windows must be installed for a repository source.

### Behind a reverse proxy

Run Atlas on `127.0.0.1` and let the proxy terminate TLS and add authentication (SSO) – Atlas has no login of its own
(ADR-002). Set `Atlas:KnownProxies` to the proxy's address so client addresses and schemes are right, and
`Atlas:PathBase` when it is published on a sub-path. Server-sent events (`/api/events`) must not be buffered
(nginx: `proxy_buffering off` for that location; Atlas sends `X-Accel-Buffering: no`).

## API

`GET /openapi/v1.json` describes it. All landscape GETs carry an `ETag` and answer `304 Not Modified` to `If-None-Match`.
Errors are RFC 9457 problems with a `code` (`Landscape.NotLoaded`, `View.Unknown`, …).

| Endpoint | Returns |
|---|---|
| `GET /api/landscape` | source, revision, load error, counts, problems summary |
| `GET /api/model` | the resolved model with the analysis |
| `GET /api/findings?severity=&code=&accepted=` | findings and the risk register |
| `GET /api/views/{network\|systems\|servers}[?open=<system>]` | a view |
| `GET /api/flows[?missing=true]`, `GET /api/flows.csv` | required firewall flows |
| `GET /api/search?q=` | search by id, name, tag, technology, owner, IP address, network |
| `GET /api/sources/{file}` | the text of a landscape file |
| `GET /api/events` | server-sent events: `revision` after every reload (with a provider the token goes in `?access_token=`, as `EventSource` cannot send headers; only `/events` paths accept it) |
| `GET /api/auth` | the provider's login settings, the user and their roles, whether editing is possible |
| `/api/drafts…` | edit sessions (editor role to change): see [ADR-003](adr/003-editing.md) |
| `POST /api/webhook`, `POST /api/example` | reload now; load the example |
| `GET /health/live`, `GET /health/ready` | liveness; readiness (a landscape is loaded) |

## Command line in CI

`atlas` (published next to the server) runs the same checks:

```bash
atlas check landscape/ --strict --format gnu
```

Exit codes: `0` ok, `1` the check failed (errors; warnings with `--strict`; flows not allowed for `atlas rules`), `2` usage
(also an option the command does not know, so a typo such as `atlas format --chek` never rewrites files).
`--format gnu` prints `file:line:column: severity: message [code]`, which most CI systems and editors turn into
annotations. See `atlas --help`.
