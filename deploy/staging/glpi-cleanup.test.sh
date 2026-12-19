#!/usr/bin/env bash
# Runs glpi-cleanup.sh against a fake docker (D-94): a dry run backs nothing up and asks the host for a dry run; trash backs
# GLPI up first and only then asks for trash, and changes nothing when the backup fails or a service is down; an unknown mode
# changes nothing. And the workflow: a dry run unless trash is chosen, one run at a time with the deploys. CI runs it.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/bin"
cat > "$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
echo "docker $*" >> "$LOG"
case "$*" in
  "compose ps -q --status running "*) [[ " $DOWN " == *" ${*: -1} "* ]] || echo up ;;
  *mariadb-dump*) [[ "$DUMP_FAILS" == true ]] && exit 1; echo glpi-dump ;;
  *"tar -C /var/glpi"*) echo glpi-config ;;
  *"Atlas.Host glpi-cleanup"*) echo "Total: 3 to the trash, 1 to get the current Atlas id, 0 left." ;;
esac
exit 0
FAKE
chmod +x "$work/bin/docker"

failures=0
run() { # name, expected exit, args…  (DUMP_FAILS, DOWN from the environment)
  local name=$1 expected=$2 dir="$work/$1"
  mkdir -p "$dir"
  cp "$here/glpi-cleanup.sh" "$dir/"
  : > "$dir/log"
  set +e
  PATH="$work/bin:$PATH" LOG="$dir/log" DUMP_FAILS="${DUMP_FAILS:-false}" DOWN="${DOWN:-}" "$dir/glpi-cleanup.sh" "${@:3}" > "$dir/out" 2>&1
  local status=$?
  set -e
  [[ $status == "$expected" ]] || { echo "FAIL $name: exit $status, expected $expected"; cat "$dir/out"; failures=$((failures + 1)); }
}
expect() { # name, description, command…
  local name=$1 what=$2; shift 2
  "$@" || { echo "FAIL $name: $what"; cat "$work/$name/out" 2>/dev/null || true; failures=$((failures + 1)); }
}
asked() { grep -q "Atlas.Host glpi-cleanup $2\$" "$work/$1/log"; }
untouched() { ! grep -q 'Atlas.Host glpi-cleanup' "$work/$1/log"; }

run dry 0 dry-run
expect dry "asks the host for a dry run" asked dry dry-run
expect dry "backs nothing up" bash -c "! grep -q mariadb-dump '$work/dry/log'"
expect dry "prints the host's report" grep -q '^Total: 3 to the trash' "$work/dry/out"

run trash 0 trash
expect trash "asks the host for trash" asked trash trash
expect trash "dumps GLPI's database and archives its config" bash -c "grep -qE '^backup: backups/glpi-[0-9TZ]+\.sql\.gz' '$work/trash/out' \
  && grep -qE '^backup: backups/glpi-config-[0-9TZ]+\.tar\.gz' '$work/trash/out'"
expect trash "backs up before it trashes" bash -c "d=\$(grep -n mariadb-dump '$work/trash/log' | head -1 | cut -d: -f1); \
  t=\$(grep -n 'Atlas.Host glpi-cleanup trash' '$work/trash/log' | head -1 | cut -d: -f1); [[ -n \$d && -n \$t && \$d -lt \$t ]]"

DUMP_FAILS=true run dump-fails 1 trash
expect dump-fails "trashes nothing without a backup" untouched dump-fails
expect dump-fails "says why" grep -q 'the GLPI backup failed; nothing was changed' "$work/dump-fails/out"

DOWN=glpi run glpi-down 1 trash
expect glpi-down "changes nothing while GLPI is down" untouched glpi-down
expect glpi-down "backs nothing up" bash -c "! grep -q mariadb-dump '$work/glpi-down/log'"

run unknown 2 purge
expect unknown "changes nothing" untouched unknown
run none 2
expect none "changes nothing without a mode" untouched none

workflow="$here/../../.github/workflows/glpi-cleanup.yml"
expect workflow "the workflow is a dry run unless trash is chosen" bash -c "grep -qE '^ +default: dry-run$' '$workflow' \
  && grep -qE '^ +options: \[dry-run, trash\]$' '$workflow'"
expect workflow "the workflow runs one at a time with the deploys" grep -qE '^ +group: deploy-staging$' "$workflow"
expect workflow "the workflow passes the mode it was given" grep -qF 'ssh staging /opt/atlas/glpi-cleanup.sh "$MODE"' "$workflow"

(( failures == 0 )) && echo "glpi-cleanup.sh: all checks passed"
exit $(( failures > 0 ))
