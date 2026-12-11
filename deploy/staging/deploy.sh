#!/usr/bin/env bash
# Runs on the VM in /opt/atlas, called by .github/workflows/deploy.yml over SSH after it copied compose.yml, Caddyfile and
# this script and wrote .env (ATLAS_TAG and the rest). Reads the GitHub user and the job's GITHUB_TOKEN (packages: read, valid
# only while the job runs) from stdin, one per line, and logs docker in to GHCR only for the pull.
#
#   printf '%s\n%s\n' "$GITHUB_ACTOR" "$GITHUB_TOKEN" | deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
IFS= read -r user
IFS= read -r token
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
printf '%s' "$token" | docker login ghcr.io --username "$user" --password-stdin >/dev/null
unset token

docker compose pull --quiet
docker compose up -d --remove-orphans
# Caddy reads its Caddyfile only when it starts, and compose doesn't see a changed bind-mounted file: recreate it when the
# Caddyfile changed since the last deploy (a fresh container also sees a file scp replaced). Its certificates stay in the
# volume caddy-data.
caddyfile=$(sha256sum Caddyfile)
if [[ "$caddyfile" != "$(cat .caddyfile.sha256 2>/dev/null || true)" ]]; then
  docker compose up -d --force-recreate --no-deps caddy
  printf '%s\n' "$caddyfile" > .caddyfile.sha256
fi
# The catalogue is in memory: recreate it even when its image did not change, so every deploy starts from the seed.
docker compose up -d --force-recreate --no-deps catalogue
# Unused images built more than a week ago go (until = creation time); a rollback to an older tag pulls it again.
docker image prune --all --force --filter "until=168h" >/dev/null
docker compose ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
