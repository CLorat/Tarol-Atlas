#!/usr/bin/env bash
# Runs on the VM in /opt/atlas/legacy, called by .github/workflows/deploy.yml over SSH after it copied compose.yml and this
# script and wrote .env (ATLAS_IMAGE_TAG). Reads the GitHub user and the job's GITHUB_TOKEN (packages: read, valid only while
# the job runs) from stdin, one per line, and logs docker in to GHCR only for the pull. Ends when the catalogue is healthy
# (its image's health check: /api/me as the test user), or fails after two minutes.
#
#   printf '%s\n%s\n' "$GITHUB_ACTOR" "$GITHUB_TOKEN" | deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
IFS= read -r user
IFS= read -r token
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
printf '%s' "$token" | docker login ghcr.io --username "$user" --password-stdin >/dev/null
unset token

# the network main's Caddy reaches the catalogue on; whichever stack deploys first creates it
docker network inspect edge >/dev/null 2>&1 || docker network create edge >/dev/null
docker compose pull --quiet
# The catalogue is in memory: recreate it even when its image did not change, so every deploy starts from the seed.
docker compose up -d --remove-orphans --force-recreate
container=$(docker compose ps -q catalogue)
for _ in $(seq 60); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$container")
  [[ "$status" == healthy ]] && break
  sleep 2
done
docker compose ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
[[ "$status" == healthy ]] || { echo "the catalogue is $status after two minutes" >&2; docker compose logs --tail 50 catalogue >&2; exit 1; }
