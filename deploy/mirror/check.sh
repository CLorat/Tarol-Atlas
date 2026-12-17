#!/usr/bin/env bash
# Every image the Dockerfile, the compose files and the test fixtures name comes from GHCR (D-63): from the mirror, and then
# listed in images.txt, or Atlas's own image, or Microsoft's registry. A Docker Hub image (docker.io/…, or a bare name such
# as mariadb:11.8.9, which Docker reads as Docker Hub) fails, with its file and line.
#
#   deploy/mirror/check.sh [root]   # root: the repository (default: this one)
set -euo pipefail
root=${1:-$(cd "$(dirname "$0")/../.." && pwd)}
mirror=ghcr.io/clorat/mirror/
listed=$(grep -vE '^\s*(#|$)' "$root/deploy/mirror/images.txt" | awk '{print $1}')

# file:line:image, from the places that name images
references() {
  cd "$root"
  find . -name Dockerfile -not -path './node_modules/*' -not -path './ui/node_modules/*' -print0 \
    | xargs -0 -r grep -nHE '^\s*FROM\s' | sed -E 's/^([^:]+:[0-9]+):\s*FROM\s+(--platform=\S+\s+)?(\S+).*/\1:\3/'
  find . \( -name '*compose*.yml' -o -name '*compose*.yaml' \) -not -path '*/node_modules/*' -print0 \
    | xargs -0 -r grep -nHE '^\s*image:\s' | sed -E 's/^([^:]+:[0-9]+):\s*image:\s*(\S+).*/\1:\2/'
  # the test fixtures: every string literal shaped like an image (its tag a version or latest, so "atlas:Roles" is none)
  # in a file that uses Testcontainers
  grep -rlE 'Testcontainers' --include='*.cs' net | xargs -r grep -noHE '"[a-z0-9.-]+(/[a-z0-9._-]+)*:([0-9][A-Za-z0-9._-]*|latest)(@sha256:[0-9a-f]{64})?"' \
    | tr -d '"'
}

status=0
while IFS= read -r reference; do
  [[ -z $reference ]] && continue
  where=$(cut -d: -f1 <<< "$reference")
  line=$(cut -d: -f2 <<< "$reference")
  image=$(cut -d: -f3- <<< "$reference")
  case "$image" in
    '${'*|tarol-atlas|tarol-atlas:*|ghcr.io/clorat/tarol-atlas:*|mcr.microsoft.com/*) continue ;;
    "$mirror"*)
      name=${image#"$mirror"}; name=${name%@*}
      if ! grep -qxF "$name" <<< "$listed"; then
        echo "::error file=${where#./},line=$line::$image is not in deploy/mirror/images.txt, so the mirror never holds it"
        status=1
      fi ;;
    *)
      echo "::error file=${where#./},line=$line::$image comes from Docker Hub; take it from $mirror (deploy/mirror/images.txt, D-63)"
      status=1 ;;
  esac
done < <(references)
exit $status
