#!/usr/bin/env bash
# Copies the images of images.txt from Docker Hub to the mirror on GHCR (D-63), keeping their digests.
#
#   deploy/mirror/mirror.sh            # copies only what the mirror lacks: needs no Docker Hub once the mirror is full
#   deploy/mirror/mirror.sh --refresh  # copies every tag again (a tag such as node:22-bookworm-slim moves upstream)
#
# Needs docker buildx and a login to ghcr.io that may write packages (CI's GITHUB_TOKEN with packages: write). A copy is
# checked by its digest: the mirror's manifest must be the source's, byte for byte, so a pinned @sha256 still matches.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
prefix=${MIRROR_PREFIX:-ghcr.io/clorat/mirror}
refresh=false
[[ ${1:-} == --refresh ]] && refresh=true

digest() { docker buildx imagetools inspect --raw "$1" | sha256sum | cut -d' ' -f1; }

# GHCR can refuse the first pushes to a package it is still creating (403 permission_denied: write_package) until the
# package is linked to this repository; a later attempt goes through. Three tries, a minute apart.
copy() {
  local attempt
  for attempt in 1 2 3; do
    docker buildx imagetools create --tag "$2" "$1" && return 0
    [[ $attempt == 3 ]] || { echo "copy of $1 refused (attempt $attempt); trying again in 60 s"; sleep 60; }
  done
  return 1
}

status=0
while read -r name source; do
  [[ -z ${name:-} || $name == \#* ]] && continue
  target="$prefix/$name"
  if ! $refresh && docker buildx imagetools inspect "$target" > /dev/null 2>&1; then
    echo "in the mirror: $target"
    continue
  fi
  if ! copy "$source" "$target"; then
    echo "::error::could not copy $source (Docker Hub may be refusing); the mirror keeps what it has"
    status=1
    continue
  fi
  want=$(digest "$source")
  have=$(digest "$target")
  if [[ $want != "$have" ]]; then
    echo "::error::$target is sha256:$have, $source is sha256:$want"
    status=1
  else
    echo "copied: $source -> $target (sha256:$have)"
  fi
done < "$here/images.txt"
exit $status
