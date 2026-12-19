# GLPI for development and tests

Atlas leads and pushes its items to GLPI; it may read a few facts back for display, never to change an Atlas item (D-44).
This folder is the GLPI Atlas talks to on your own machine and in the tests: **GLPI 12.0.3**, the official image
[`glpi/glpi`](https://hub.docker.com/r/glpi/glpi) pinned to its digest, with **MariaDB 11.8.9**. The test site runs the same
images at glpi.lorat.eu ([../README.md](../README.md#glpi)).

| File | For |
|---|---|
| `compose.yml` | GLPI and MariaDB, each with a named volume; GLPI on <http://localhost:8081> |
| `provision.php` | the setup a browser would otherwise do: the APIs, the passwords, Atlas's API user and its profile, the OAuth and API clients, the Atlas id field |
| `fields.version` | the Fields plugin (D-46) Atlas's id lives in: release, archive and its SHA-256 |
| `fetch-fields.sh` | downloads that archive next to it (`fields.tar.bz2`, ignored by git) and checks it, on the host |
| `install-fields.sh` | installs and activates the plugin from that archive, inside the GLPI container |
| `.env.example` | the secrets both need; copy it to `.env` (ignored by git) and fill it in |

## Start it

```bash
cd deploy/glpi
cp .env.example .env   # then choose the values
./fetch-fields.sh      # the Fields plugin's archive, checked against fields.version
docker compose up -d --wait
```

The folder is mounted read-only at `/opt/atlas` in the GLPI container, so the scripts and the archive are there.

On the first start the image's entrypoint installs the database (`bin/console database:install`, about 20 seconds); on a
later start with a newer image it updates it. `--wait` returns once GLPI answers. Until `provision.php` has run, the default
accounts have their documented passwords (`glpi`/`glpi` and others): keep the port on your machine.

## Finish the setup without a browser

```bash
docker compose exec glpi bash /opt/atlas/install-fields.sh
set -a; . ./.env; set +a
docker compose exec -e GLPI_ADMIN_PASSWORD -e ATLAS_API_PASSWORD -e ATLAS_API_CLIENT_ID -e ATLAS_API_CLIENT_SECRET \
  glpi php /opt/atlas/provision.php
```

`install-fields.sh` checks the archive again, unpacks it into GLPI's marketplace when it holds another version, and installs
and activates the plugin. `provision.php` prints a line per step and no secret. Both can run again at any time (they set the
same state; a changed secret is taken over):

1. **The APIs**: GLPI 12's newer API (`/api.php`, OAuth 2) on. The older REST API (`apirest.php`, also `/api.php/v1`) on
   too, for what the newer one has no route for (D-45): signing in with a password, only for the API client *Tarol Atlas*
   (callers from `ATLAS_API_NETWORK`, default `172.16.0.0-172.31.255.255`, Docker's private range, with
   `ATLAS_API_CLIENT_SECRET` as app token; in GLPI: *Setup → General → API*). GLPI's own client *full access from
   localhost* is switched off.
2. **The default accounts**: `glpi` (Super-Admin) gets `GLPI_ADMIN_PASSWORD`; `tech`, `normal` and `post-only` are
   deactivated.
3. **The API user** `atlas-sync` (or `ATLAS_API_USER`), password `ATLAS_API_PASSWORD`, with a profile of its own, *Atlas
   sync*: Admin's rights (copied again on every run), on the root entity and below.
4. **The OAuth client** *Tarol Atlas*: grant `password`, scopes `api`, `status` and `graphql`, id `ATLAS_API_CLIENT_ID` and
   secret `ATLAS_API_CLIENT_SECRET`. In GLPI: *Setup → OAuth clients*.
5. **The asset type *Equipment*** (D-74): infrastructure GLPI has no type for (a UPS, SAN storage, other), typed by Atlas's
   kind, in impact analysis; GLPI's own network devices, PDUs and Racks (D-76) get the statuses *Planned*, *Operational*
   and *Decommissioned* and, like it, the Atlas id. In GLPI: *Setup → Asset definitions*.
6. **The Atlas id** (D-46), when the Fields plugin is active: the block *Atlas* with the text field *Atlas id*
   (`atlasidfield`) on Computer, Peripheral, Supplier, Software, DatabaseInstance and Cluster, shown in the item's form;
   only *Atlas sync* writes it, every other profile reads it. In GLPI: *Setup → Additional fields*.

GLPI 12.0.3's console has no command for steps 2 … 6, so the script boots GLPI's kernel and uses its own classes
(`Config`, `Auth`, `GLPIKey`, `OAuthClient`, `ProfileRight`, the plugin's `PluginFieldsContainer` and `PluginFieldsField`);
the secrets are stored encrypted with the instance's key, as GLPI does.

## Use the API

A token for the API user (valid one hour):

```bash
curl -s -X POST http://localhost:8081/api.php/token \
  --data-urlencode grant_type=password --data-urlencode scope='api graphql' \
  --data-urlencode "client_id=$ATLAS_API_CLIENT_ID" --data-urlencode "client_secret=$ATLAS_API_CLIENT_SECRET" \
  --data-urlencode username=atlas-sync --data-urlencode "password=$ATLAS_API_PASSWORD"
```

Then `Authorization: Bearer <access_token>` on every call, with the version in the path: Atlas pins **3.0**
(`/api.php/v3.0/…`; without a version GLPI answers with its newest). For example `POST /api.php/v3.0/Dropdowns/Location`
with `{"name": "…"}` answers `201` and the new id; `GET /api.php/v3.0/Dropdowns/Location/<id>` reads it back. The whole API
is described at <http://localhost:8081/api.php/doc> (Swagger UI) and `/api.php/doc.json` (OpenAPI);
`/api.php/status/all` answers without a token. GraphQL takes the same token: `POST /api.php/GraphQL` with
`{"query": "{ Ticket_Item { itemtype items_id ticket { id } } }"}` and the content type exactly `application/json` (with a
`charset` GLPI takes the whole body as the query).

The older API (only what the newer one can't, D-45), from inside Docker's network:

```bash
curl -s -u "atlas-sync:$ATLAS_API_PASSWORD" -H "App-Token: $ATLAS_API_CLIENT_SECRET" http://localhost:8081/apirest.php/initSession
```

gives a `session_token` for the header `Session-Token`; `POST /apirest.php/OperatingSystem` with `{"input": {"name": "…"}}`
adds an operating system entry, `PUT /apirest.php/Computer/<id>` with `{"input": {"atlasidfield": "atlas:…"}}` writes the
Atlas id.

## Sync Atlas with it

A host started with `Atlas__Glpi__Url=http://localhost:8081/`, `Atlas__Glpi__ClientId`, `Atlas__Glpi__ClientSecret` and
`Atlas__Glpi__Password` (the values of `.env`; `Atlas__Glpi__User` defaults to `atlas-sync`) writes its sites and spaces to
this GLPI (D-47): *GLPI → Sync with GLPI* in the web app, or

```bash
curl -s -X POST http://127.0.0.1:5080/api/glpi-sync-runs -H 'Content-Type: application/json' \
  -H 'X-Dev-Roles: editor,viewer' -d '{"dryRun": true}'
```

A dry run only records what differs; `"dryRun": false` writes. *GLPI sync runs* shows each run's counts, *GLPI* each item
with its GLPI id and note, and the overview's to-dos what differs or what GLPI refused. A reseeded Atlas has new ids: its
sites then meet the Locations of the last seed by name, and each is a to-do until its Atlas id is entered (tab *Atlas*) or the old Location is
renamed (or `docker compose down -v` starts GLPI afresh). The clean-up does both at once (D-94): with the host's settings,

```bash
dotnet artifacts/bin/Atlas.Host/debug/Atlas.Host.dll glpi-cleanup dry-run   # then: glpi-cleanup trash
```

reports, then moves to GLPI's trash every item whose Atlas id no current Atlas item has, and gives an old Location or Group
the Atlas id of the current one of its name and parent.

## In the tests

`net/Atlas.Tests/GlpiFixture.cs` does the same with Testcontainers: MariaDB and GLPI (the images pinned in `compose.yml`,
read from that file) on a network of their own; the Fields archive downloaded once per machine and checked against
`fields.version`; `install-fields.sh` and `provision.php` copied in and run with secrets made up for the run. Its client is
Atlas's own, `Atlas.Hosting.Glpi.GlpiClient` (`net/Atlas.Host/Glpi`). `GlpiTests` (trait `Category=Integration`, needs
Docker) writes and reads through the newer API, is refused a token with a wrong secret, writes an operating system entry, a
contract's supplier and an item into an appliance through the older API, reads a ticket's items and an appliance's items
through GraphQL, finds an item by its Atlas id (anchored: a prefix finds nothing), and checks that GLPI's Super-Admin cannot
change an Atlas id. They run with the other tests:

```bash
dotnet test --solution net/Atlas.slnx
```

## Stop it, start over

```bash
docker compose down      # keeps the volumes: GLPI and its database stay
docker compose down -v   # removes them: the next start installs a new GLPI
```
