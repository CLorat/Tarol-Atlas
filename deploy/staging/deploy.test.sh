#!/usr/bin/env bash
# Runs deploy.sh against a fake docker and checks the reset: only with --reset is the database volume removed, only after a
# dump, never when the dump fails or the database isn't running; .db-password is kept. And GLPI (D-44): its database is
# dumped and its config archived before the upgrade, the last 10 of each kept, glpi-provision.php runs, and a GLPI whose
# status isn't OK fails the deploy; the Fields archive is fetched before the start and the plugin installed before
# provision.php (D-46); the test site runs the images deploy/glpi pins, and Caddy keeps GLPI's older API inside (D-45). CI
# runs it (repository job).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/bin"
cat > "$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
echo "docker $*" >> "$LOG"
case "$*" in
  "compose ps -q --status running postgres") [[ "$PG_UP" == true ]] && echo pg ;;
  *pg_dump*) [[ "$DUMP_FAILS" == true ]] && exit 1; echo dump ;;
  *to_regclass*) [[ "${PSQL_TABLE:-t}" == t ]] && echo t || echo f ;;
  *psql*) # PSQL_FAILS: how many counts fail first (-1: all); PSQL_FAILS_FROM: the counts from this one on fail
    n=$(cat "$LOG.psql" 2>/dev/null || echo 0); echo $((n + 1)) > "$LOG.psql"
    if [[ "${PSQL_FAILS:-0}" == -1 || $n -lt ${PSQL_FAILS:-0} || $n -ge ${PSQL_FAILS_FROM:-999} ]]; then
      echo 'psql: error: FATAL:  sorry, too many clients already' >&2; exit 2
    fi
    echo 107 ;;
  "compose ps -q atlas") echo atlas ;;
  "compose ps -q --status running glpi-db"|"compose ps -q --status running glpi") [[ "$GLPI_UP" == true ]] && echo glpi ;;
  *mariadb-dump*) echo glpi-dump ;;
  *"tar -C /var/glpi"*) echo glpi-config ;;
  "compose ps -q glpi") echo glpi ;;
  *install-fields.sh*) echo "install-fields: fields is enabled" ;;
  *provision.php*) echo "provision: high-level API on" ;;
  *status/all*) printf '{"glpi":{"status":"%s"},"db":{"status":"OK","main":{"status":"OK"}}}' "$GLPI_STATUS" ;;
  inspect*) echo healthy ;;
  "volume inspect"*) exit 1 ;;
esac
exit 0
FAKE
chmod +x "$work/bin/docker"

failures=0
run() { # name, expected exit, PG_UP, DUMP_FAILS, args…
  local name=$1 expected=$2 dir="$work/$1"
  mkdir -p "$dir"
  cp "$here/deploy.sh" "$here/Caddyfile" "$dir/"
  mkdir -p "$dir/glpi"
  printf '#!/usr/bin/env bash\necho "fetch-fields $*" >> "$LOG"\n' > "$dir/glpi/fetch-fields.sh"
  chmod +x "$dir/glpi/fetch-fields.sh"
  printf 'ATLAS_IMAGE_TAG=sha-x\n' > "$dir/.env"
  printf 'secret\n' > "$dir/.db-password"
  if [[ -n "${OLD_BACKUPS:-}" ]]; then # older GLPI backups than the ones this run takes
    mkdir -p "$dir/backups"
    for i in $(seq -w "$OLD_BACKUPS"); do
      touch -d "2026-01-$i" "$dir/backups/glpi-202601${i}T000000Z.sql.gz" "$dir/backups/glpi-config-202601${i}T000000Z.tar.gz"
    done
  fi
  : > "$dir/log"
  set +e
  printf 'user\ntoken\n' | PATH="$work/bin:$PATH" LOG="$dir/log" PG_UP=$3 DUMP_FAILS=$4 GLPI_UP="${GLPI_UP:-true}" \
    GLPI_STATUS="${GLPI_STATUS:-OK}" EVENTS_RETRY_SECONDS=0 "$dir/deploy.sh" "${@:5}" > "$dir/out" 2>&1
  local status=$?
  set -e
  [[ $status == "$expected" ]] || { echo "FAIL $name: exit $status, expected $expected"; cat "$dir/out"; failures=$((failures + 1)); }
  [[ "$(cat "$dir/.db-password")" == secret ]] || { echo "FAIL $name: .db-password changed"; failures=$((failures + 1)); }
}
removed() { grep -q 'volume rm atlas-staging_atlas-db' "$work/$1/log"; }
expect() { # name, description, command…
  local name=$1 what=$2; shift 2
  # a check of the files (workflow) has no run output: the missing file must not end the script under set -e
  "$@" || { echo "FAIL $name: $what"; cat "$work/$name/out" 2>/dev/null || true; failures=$((failures + 1)); }
}

run plain 0 true false
expect plain "keeps the volume" bash -c "! grep -q 'volume rm' '$work/plain/log'"
expect plain "counts the events" grep -q '107 before, 107 after' "$work/plain/out"

run reset 0 true false --reset
expect reset "removes the volume" removed reset
expect reset "dumps before it removes" bash -c "grep -n pg_dump '$work/reset/log' | head -1 | cut -d: -f1 | \
  xargs -I{} awk -v d={} '/volume rm/ { exit !(NR > d) }' '$work/reset/log'"
expect reset "starts from an empty store" grep -q '0 before, 107 after' "$work/reset/out"

run dump-fails 1 true true --reset
expect dump-fails "keeps the volume" bash -c "! grep -q 'volume rm' '$work/dump-fails/log'"

run no-database 1 false false --reset
expect no-database "keeps the volume" bash -c "! grep -q 'volume rm' '$work/no-database/log'"
expect no-database "says why" grep -q 'reset refused' "$work/no-database/out"

run unknown-argument 2 true false --wipe
expect unknown-argument "keeps the volume" bash -c "! grep -q 'volume rm' '$work/unknown-argument/log'"

# a count psql can't give is never 0 events (the deploy of 3c37a8f read "1028 before, 0 after"): its error is shown, it is
# tried again, and a count that keeps failing fails the deploy as such, not as a loss
PSQL_FAILS=2 run count-retried 0 true false
expect count-retried "shows psql's error" grep -q 'counting failed (try 1 of 5): psql: error: FATAL:  sorry, too many clients' "$work/count-retried/out"
expect count-retried "counts once psql answers" grep -q '107 before, 107 after' "$work/count-retried/out"
PSQL_FAILS=-1 run count-fails 1 true false
expect count-fails "says the count failed" grep -q 'the events could not be counted before the upgrade' "$work/count-fails/out"
expect count-fails "reports no loss" bash -c "! grep -q 'lost events' '$work/count-fails/out'"
expect count-fails "changes nothing" bash -c "! grep -q 'compose up' '$work/count-fails/log'"
PSQL_FAILS_FROM=1 run count-fails-after 1 true false
expect count-fails-after "says the count failed, not a loss" grep -q 'could not be counted after the start (107 before): a failed count, not a loss' "$work/count-fails-after/out"
expect count-fails-after "reports no loss" bash -c "! grep -q 'lost events' '$work/count-fails-after/out'"
PSQL_TABLE=f run no-table-yet 0 true false
expect no-table-yet "counts 0 before Atlas made its table" grep -q 'events in the store: 0 before' "$work/no-table-yet/out"

# GLPI: backed up before the upgrade, set up again after it, and its health in the log
OLD_BACKUPS=12 run glpi 0 true false
expect glpi "dumps GLPI's database" grep -qE '^backup: backups/glpi-[0-9TZ]+\.sql\.gz' "$work/glpi/out"
expect glpi "archives GLPI's config" grep -qE '^backup: backups/glpi-config-[0-9TZ]+\.tar\.gz' "$work/glpi/out"
expect glpi "backs up before it pulls" bash -c "d=\$(grep -n mariadb-dump '$work/glpi/log' | head -1 | cut -d: -f1); \
  p=\$(grep -n 'compose pull' '$work/glpi/log' | head -1 | cut -d: -f1); [[ -n \$d && -n \$p && \$d -lt \$p ]]"
expect glpi "keeps the last 10 dumps" test "$(ls "$work/glpi/backups"/glpi-*.sql.gz | wc -l)" = 10
expect glpi "keeps the last 10 configs" test "$(ls "$work/glpi/backups"/glpi-config-*.tar.gz | wc -l)" = 10
expect glpi "runs provision.php" grep -q 'exec -T glpi php /opt/atlas/provision.php' "$work/glpi/log"
before() { # name, first pattern, second pattern: both in the log, the first earlier
  bash -c "a=\$(grep -n -- '$2' '$work/$1/log' | head -1 | cut -d: -f1); b=\$(grep -n -- '$3' '$work/$1/log' | head -1 | cut -d: -f1); \
    [[ -n \$a && -n \$b && \$a -lt \$b ]]"; }
expect glpi "fetches the Fields archive before the start" before glpi 'fetch-fields glpi/fields.tar.bz2' 'compose up'
expect glpi "installs Fields before provision.php" before glpi 'install-fields.sh' 'provision.php'
expect workflow "Caddy refuses GLPI's older API from outside" bash -c "grep -q '@olderApi path /apirest.php /apirest.php/\* /api.php/v1 /api.php/v1/\*' '$here/Caddyfile' && grep -q 'respond @olderApi 403' '$here/Caddyfile'"
expect glpi "logs GLPI's health" grep -qx 'glpi health: glpi OK,db OK' "$work/glpi/out"

GLPI_STATUS=PROBLEM run glpi-unwell 1 true false
expect glpi-unwell "says why" grep -q 'glpi is not OK' "$work/glpi-unwell/out"

GLPI_UP=false run glpi-first 0 true false
expect glpi-first "has nothing to back up on the first deploy" bash -c "! grep -q mariadb-dump '$work/glpi-first/log'"

# fetch-fields.sh runs under deploy.sh's umask 077, but GLPI's container reads the archive as its own user: a downloaded
# archive, and one kept from an earlier deploy, must be readable by others (the deploy of 1d888b6 stopped on it)
fields="$work/fields"
mkdir -p "$fields/bin" "$fields/kept"
cp "$here/../glpi/fetch-fields.sh" "$fields/"
printf 'fields archive\n' > "$fields/archive"
printf 'FIELDS_VERSION=0.0.0\nFIELDS_URL=https://example.invalid/fields.tar.bz2\nFIELDS_SHA256=%s\n' \
  "$(sha256sum "$fields/archive" | cut -d' ' -f1)" > "$fields/fields.version"
printf '#!/usr/bin/env bash\nwhile [[ $1 != -o ]]; do shift; done\ncp "%s" "$2"\n' "$fields/archive" > "$fields/bin/curl"
chmod +x "$fields/bin/curl"
readable() { [[ "$(stat -c %A "$1")" == ???????r?? ]]; }
(umask 077 && PATH="$fields/bin:$PATH" "$fields/fetch-fields.sh" "$fields/fields.tar.bz2") > "$fields/out" 2>&1
expect fields "a downloaded archive is readable by GLPI's user" readable "$fields/fields.tar.bz2"
(umask 077 && cp "$fields/archive" "$fields/kept/fields.tar.bz2" && chmod 600 "$fields/kept/fields.tar.bz2" \
  && PATH="$fields/bin:$PATH" "$fields/fetch-fields.sh" "$fields/kept/fields.tar.bz2") > "$fields/out" 2>&1
expect fields "a kept archive is readable by GLPI's user" readable "$fields/kept/fields.tar.bz2"

# the test site runs the GLPI and MariaDB the tests run (deploy/glpi/compose.yml)
images() { grep -oE 'image: \S*(glpi/glpi|mariadb):\S+' "$1" | sort; }
expect workflow "the test site's GLPI images are deploy/glpi's" \
  test "$(images "$here/compose.yml")" = "$(images "$here/../glpi/compose.yml")"

# D-71: Atlas's pool stays well below PostgreSQL's max_connections, so the deploy's psql and pg_dump get in (the deploy of
# 3c37a8f could not count: Atlas's pool, 100 by Npgsql's default, filled PostgreSQL's 100)
for file in "$here/compose.yml" "$here/../atlas/compose.yml"; do
  pool=$(grep -oE 'Maximum Pool Size=[0-9]+' "$file" | grep -oE '[0-9]+$' || echo 100)
  max=$(grep -oE 'max_connections=[0-9]+' "$file" | grep -oE '[0-9]+$' || echo 100)
  expect workflow "$(basename "$(dirname "$file")")'s Atlas pool ($pool) leaves 50 of PostgreSQL's $max connections free" \
    test $((max - pool)) -ge 50
done

# a push deploy is called from ci.yml with the tag only, and deploy.yml resets only on workflow_dispatch
expect workflow "ci.yml passes the tag only" bash -c "sed -n '/uses: .\/.github\/workflows\/deploy.yml/,/secrets:/p' \
  '$here/../../.github/workflows/ci.yml' | grep -E '^ +[a-z_]+:' | grep -vE '^ +(uses|with|tag|secrets):' | grep -q . && exit 1 || exit 0"
expect workflow "deploy.yml resets only by hand" \
  grep -qF "RESET: \${{ github.event_name == 'workflow_dispatch' && inputs.reset == true }}" "$here/../../.github/workflows/deploy.yml"

(( failures == 0 )) && echo "deploy.sh: all reset checks passed"
exit $(( failures > 0 ))
