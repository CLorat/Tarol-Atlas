#!/usr/bin/env bash
# Runs on the VM in /opt/atlas, called by .github/workflows/glpi-cleanup.yml over SSH after it copied this script (D-94).
# Clears GLPI of the items whose Atlas id names no current Atlas item (what Atlas wrote before a reset of its store):
#
#   glpi-cleanup.sh dry-run   # prints, per type, what would go to the trash, get its twin's Atlas id or be left
#   glpi-cleanup.sh trash     # backs GLPI up first, then does it
#
# The work is the host's command `Atlas.Host glpi-cleanup` (net/Atlas.Host/Glpi/GlpiCleanup.cs), run beside the running
# Atlas in its container, so it reads Atlas's current items and reaches GLPI with Atlas's own settings; no secret passes
# through here. `trash` dumps GLPI's database and archives its config first, as deploy.sh does (the same files, the last
# 10 of each kept), and refuses without that backup. GLPI's trash is reversible; nothing is purged.
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-}" in
  dry-run | trash) mode=$1 ;;
  *) echo "usage: glpi-cleanup.sh dry-run|trash" >&2; exit 2 ;;
esac
umask 077

for service in atlas glpi glpi-db; do
  [[ -n "$(docker compose ps -q --status running "$service" 2>/dev/null)" ]] || {
    echo "$service is not running; nothing was changed" >&2; exit 1; }
done

if [[ "$mode" == trash ]]; then
  mkdir -p backups
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  glpi_dump="backups/glpi-$stamp.sql.gz"
  glpi_config="backups/glpi-config-$stamp.tar.gz"
  if ! docker compose exec -T glpi-db sh -c 'mariadb-dump -uglpi -p"$MARIADB_PASSWORD" --single-transaction --routines glpi' \
      | gzip > "$glpi_dump" || ! docker compose exec -T glpi tar -C /var/glpi -czf - config > "$glpi_config" \
      || [[ ! -s "$glpi_dump" || ! -s "$glpi_config" ]]; then
    echo "the GLPI backup failed; nothing was changed" >&2
    exit 1
  fi
  echo "backup: $glpi_dump ($(du -h "$glpi_dump" | cut -f1))"
  echo "backup: $glpi_config ($(du -h "$glpi_config" | cut -f1))"
  ls -1t backups/glpi-*.sql.gz | tail -n +11 | xargs -r rm --
  ls -1t backups/glpi-config-*.tar.gz | tail -n +11 | xargs -r rm --
fi

# the report only: the host's request logging stays out of it
docker compose exec -T -e Logging__LogLevel__Default=Warning atlas /app/Atlas.Host glpi-cleanup "$mode"
