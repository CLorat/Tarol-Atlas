#!/usr/bin/env bash
# Downloads the Fields plugin's release archive pinned in fields.version to the given file (default: fields.tar.bz2 next to
# this script) and checks its SHA-256; a file already there with the right checksum is kept. Runs on the host: the GLPI
# container gets the archive as a file (install-fields.sh), it never downloads anything itself.
#
#   deploy/glpi/fetch-fields.sh [file]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=fields.version
. "$here/fields.version"
file=${1:-$here/fields.tar.bz2}
# GLPI's container reads the archive as its own user, while deploy.sh runs with umask 077: a public release, readable by all
if [[ -f "$file" ]] && echo "$FIELDS_SHA256  $file" | sha256sum -c --status; then
  chmod 0644 "$file"
  echo "fields $FIELDS_VERSION: $file is there"
  exit 0
fi
tmp="$file.part"
trap 'rm -f "$tmp"' EXIT
curl -fsSL --retry 3 -o "$tmp" "$FIELDS_URL"
echo "$FIELDS_SHA256  $tmp" | sha256sum -c --status || { echo "fields $FIELDS_VERSION: the download's SHA-256 is not $FIELDS_SHA256" >&2; exit 1; }
chmod 0644 "$tmp"
mv "$tmp" "$file"
echo "fields $FIELDS_VERSION: downloaded to $file"
