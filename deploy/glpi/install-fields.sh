#!/usr/bin/env bash
# Installs and activates the Fields plugin inside the GLPI container (D-46), from the archive fetch-fields.sh downloaded,
# mounted at /opt/atlas/fields.tar.bz2, with fields.version at /opt/atlas/fields.version. Checks the archive's SHA-256 again,
# unpacks it into GLPI's marketplace when that holds another version, then installs (or updates) and activates the plugin.
# Idempotent: a second run changes nothing. Run before provision.php, which sets up the Atlas id field.
#
#   docker compose exec -T glpi bash /opt/atlas/install-fields.sh
set -euo pipefail
. /opt/atlas/fields.version
archive=/opt/atlas/fields.tar.bz2
echo "$FIELDS_SHA256  $archive" | sha256sum -c --status || { echo "install-fields: $archive is not fields $FIELDS_VERSION" >&2; exit 1; }
target="$GLPI_MARKETPLACE_DIR/fields"
if ! grep -q "'PLUGIN_FIELDS_VERSION', '$FIELDS_VERSION'" "$target/setup.php" 2>/dev/null; then
  rm -rf "$target"
  mkdir -p "$GLPI_MARKETPLACE_DIR"
  tar -xjf "$archive" -C "$GLPI_MARKETPLACE_DIR"
fi
cd /var/www/glpi
status=$(bin/console plugin:list --no-interaction 2>/dev/null | awk -F'|' '$2 ~ /^ *fields *$/ { gsub(/ /, "", $5); print $5 }')
if [[ "$status" != Enabled ]]; then
  bin/console plugin:install fields --username=glpi --force --no-interaction --quiet
  bin/console plugin:activate fields --no-interaction --quiet
fi
echo "install-fields: fields $FIELDS_VERSION is enabled"
