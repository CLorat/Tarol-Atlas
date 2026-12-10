#!/usr/bin/env bash
# Runs on the VM in /opt/atlas, called by .github/workflows/deploy.yml over SSH after it copied compose.yml, Caddyfile and
# this script and wrote .env (ATLAS_TAG and the rest). Reads the job's GITHUB_TOKEN (packages: read, valid only while the
# job runs) from stdin and logs docker in to GHCR only for the pull.
#
#   deploy.sh <github user> <<< "$GITHUB_TOKEN"
set -euo pipefail
cd "$(dirname "$0")"
user="${1:?github user}"
IFS= read -r token
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
printf '%s' "$token" | docker login ghcr.io --username "$user" --password-stdin >/dev/null
unset token

docker compose pull --quiet
docker compose up -d --remove-orphans
# The catalogue is in memory: recreate it even when its image did not change, so every deploy starts from the seed.
docker compose up -d --force-recreate --no-deps catalogue
# Old images stay a week, so a rollback to a recent tag needs no pull.
docker image prune --all --force --filter "until=168h" >/dev/null
docker compose ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
