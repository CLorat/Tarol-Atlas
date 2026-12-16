# GLPI for development and tests

Atlas leads and pushes its items to GLPI; it may read a few facts back for display, never to change an Atlas item (D-44).
This folder is the GLPI Atlas talks to on your own machine and in the tests: **GLPI 12.0.3**, the official image
[`glpi/glpi`](https://hub.docker.com/r/glpi/glpi) pinned to its digest, with **MariaDB 11.8.9**. The test site runs the same
images at glpi.atlas.lorat.eu ([../README.md](../README.md#glpi)).

| File | For |
|---|---|
| `compose.yml` | GLPI and MariaDB, each with a named volume; GLPI on <http://localhost:8081> |
| `provision.php` | the setup a browser would otherwise do: the API, the passwords, Atlas's API user and OAuth client |
| `.env.example` | the secrets both need; copy it to `.env` (ignored by git) and fill it in |

## Start it

```bash
cd deploy/glpi
cp .env.example .env   # then choose the values
docker compose up -d --wait
```

On the first start the image's entrypoint installs the database (`bin/console database:install`, about 20 seconds); on a
later start with a newer image it updates it. `--wait` returns once GLPI answers. Until `provision.php` has run, the default
accounts have their documented passwords (`glpi`/`glpi` and others): keep the port on your machine.

## Finish the setup without a browser

```bash
set -a; . ./.env; set +a
docker compose exec -e GLPI_ADMIN_PASSWORD -e ATLAS_API_PASSWORD -e ATLAS_API_CLIENT_ID -e ATLAS_API_CLIENT_SECRET \
  glpi php /opt/atlas/provision.php
```

It prints four lines and no secret, and can run again at any time (it sets the same state; a changed secret is taken over):

1. **The API**: GLPI 12's high-level API (`/api.php`, OAuth 2) on; the legacy REST API (`apirest.php`) off, Atlas does not
   use it.
2. **The default accounts**: `glpi` (Super-Admin) gets `GLPI_ADMIN_PASSWORD`; `tech`, `normal` and `post-only` are
   deactivated.
3. **The API user** `atlas-sync` (or `ATLAS_API_USER`), profile *Admin* on the root entity and below, password
   `ATLAS_API_PASSWORD`.
4. **The OAuth client** *Tarol Atlas*: grant `password`, scopes `api` and `status`, id `ATLAS_API_CLIENT_ID` and secret
   `ATLAS_API_CLIENT_SECRET`. In GLPI: *Setup → OAuth clients*.

GLPI 12.0.3's console has no command for steps 2 … 4, so the script boots GLPI's kernel and uses its own classes
(`Config`, `Auth`, `GLPIKey`, `OAuthClient`); the client secret is stored encrypted with the instance's key, as GLPI does.

## Use the API

A token for the API user (valid one hour):

```bash
curl -s -X POST http://localhost:8081/api.php/token \
  --data-urlencode grant_type=password --data-urlencode scope=api \
  --data-urlencode "client_id=$ATLAS_API_CLIENT_ID" --data-urlencode "client_secret=$ATLAS_API_CLIENT_SECRET" \
  --data-urlencode username=atlas-sync --data-urlencode "password=$ATLAS_API_PASSWORD"
```

Then `Authorization: Bearer <access_token>` on every call, with the version in the path: Atlas pins **3.0**
(`/api.php/v3.0/…`; without a version GLPI answers with its newest). For example `POST /api.php/v3.0/Dropdowns/Location`
with `{"name": "…"}` answers `201` and the new id; `GET /api.php/v3.0/Dropdowns/Location/<id>` reads it back. The whole API
is described at <http://localhost:8081/api.php/doc> (Swagger UI) and `/api.php/doc.json` (OpenAPI);
`/api.php/status/all` answers without a token.

## In the tests

`net/Atlas.Tests/GlpiFixture.cs` does the same with Testcontainers: MariaDB and GLPI (the images pinned in `compose.yml`,
read from that file) on a network of their own, `provision.php` copied in and run with secrets made up for the run, and an
`HttpClient` signed in for API version 3.0. `GlpiTests` (trait `Category=Integration`, needs Docker) writes a location and
reads it back, and is refused a token with a wrong client secret. They run with the other tests:

```bash
dotnet test --solution net/Atlas.slnx
```

## Stop it, start over

```bash
docker compose down      # keeps the volumes: GLPI and its database stay
docker compose down -v   # removes them: the next start installs a new GLPI
```
