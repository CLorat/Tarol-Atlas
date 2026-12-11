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
# A changed Caddyfile is a bind mount, not a new container: reload it (a running Caddy keeps its old config on an error).
# A Caddy just recreated by up may not listen on its admin port yet: retry a few times, then fail the deploy.
for i in 1 2 3 4 5 6; do
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile && break
  [ "$i" = 6 ] && exit 1
  sleep 2
done
# The catalogue is in memory: recreate it even when its image did not change, so every deploy starts from the seed.
docker compose up -d --force-recreate --no-deps catalogue
# Unused images built more than a week ago go (until = creation time); a rollback to an older tag pulls it again.
docker image prune --all --force --filter "until=168h" >/dev/null
docker compose ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
