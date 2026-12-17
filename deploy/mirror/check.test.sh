#!/usr/bin/env bash
# check.sh fails on a Docker Hub image in a Dockerfile, a compose file or a test fixture, and on a mirror image that
# images.txt doesn't list; it passes on this repository (D-63).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

tree() { # a small repository: what the check reads, all from the mirror
  rm -rf "$work/repo"; mkdir -p "$work/repo/deploy/mirror" "$work/repo/net/Tests"
  printf 'mariadb:11.8.9  docker.io/library/mariadb:11.8.9\n' > "$work/repo/deploy/mirror/images.txt"
  printf 'FROM ghcr.io/clorat/mirror/mariadb:11.8.9 AS db\nFROM mcr.microsoft.com/dotnet/aspnet:11.0\n' > "$work/repo/Dockerfile"
  printf 'services:\n  db:\n    image: ghcr.io/clorat/mirror/mariadb:11.8.9\n' > "$work/repo/deploy/compose.yml"
  printf 'using DotNet.Testcontainers;\nclass F { const string I = "ghcr.io/clorat/mirror/mariadb:11.8.9"; const string K = "atlas:Roles"; }\n' > "$work/repo/net/Tests/F.cs"
}
expect() { # name, wanted exit code
  local code=0
  "$here/check.sh" "$work/repo" > "$work/out" 2>&1 || code=$?
  if [[ $code == "$2" ]]; then echo "ok: $1"; else echo "FAILED: $1 (exit $code, wanted $2)"; cat "$work/out"; failures=$((failures + 1)); fi
}

tree; expect "a repository that takes every image from the mirror passes" 0
tree; sed -i 's#ghcr.io/clorat/mirror/mariadb#mariadb#' "$work/repo/Dockerfile"; expect "a bare name in a Dockerfile is Docker Hub" 1
tree; sed -i 's#ghcr.io/clorat/mirror/mariadb#docker.io/library/mariadb#' "$work/repo/deploy/compose.yml"; expect "docker.io in a compose file fails" 1
tree; sed -i 's#"ghcr.io/clorat/mirror/mariadb:11.8.9"#"testcontainers/ryuk:0.14.0"#' "$work/repo/net/Tests/F.cs"; expect "a Docker Hub image in a fixture fails" 1
tree; sed -i 's#mirror/mariadb:11.8.9#mirror/caddy:2.10#' "$work/repo/deploy/compose.yml"; expect "a mirror image images.txt doesn't list fails" 1
expect_repo() { local code=0; "$here/check.sh" > "$work/out" 2>&1 || code=$?; [[ $code == 0 ]] && echo "ok: this repository passes" || { cat "$work/out"; failures=$((failures + 1)); }; }
expect_repo
exit $failures
