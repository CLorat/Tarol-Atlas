#!/usr/bin/env bash
# Runs deploy.sh against a fake docker and checks the reset: only with --reset is the database volume removed, only after a
# dump, never when the dump fails or the database isn't running; .db-password is kept. CI runs it (repository job).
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
  *psql*) echo 107 ;;
  "compose ps -q atlas") echo atlas ;;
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
  printf 'ATLAS_IMAGE_TAG=sha-x\n' > "$dir/.env"
  printf 'secret\n' > "$dir/.db-password"
  : > "$dir/log"
  set +e
  printf 'user\ntoken\n' | PATH="$work/bin:$PATH" LOG="$dir/log" PG_UP=$3 DUMP_FAILS=$4 "$dir/deploy.sh" "${@:5}" \
    > "$dir/out" 2>&1
  local status=$?
  set -e
  [[ $status == "$expected" ]] || { echo "FAIL $name: exit $status, expected $expected"; cat "$dir/out"; failures=$((failures + 1)); }
  [[ "$(cat "$dir/.db-password")" == secret ]] || { echo "FAIL $name: .db-password changed"; failures=$((failures + 1)); }
}
removed() { grep -q 'volume rm atlas-staging_atlas-db' "$work/$1/log"; }
expect() { # name, description, command…
  local name=$1 what=$2; shift 2
  "$@" || { echo "FAIL $name: $what"; cat "$work/$name/out" 2>/dev/null; failures=$((failures + 1)); }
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

# a push deploy is called from ci.yml with the tag only, and deploy.yml resets only on workflow_dispatch
expect workflow "ci.yml passes the tag only" bash -c "sed -n '/uses: .\/.github\/workflows\/deploy.yml/,/secrets:/p' \
  '$here/../../.github/workflows/ci.yml' | grep -E '^ +[a-z_]+:' | grep -vE '^ +(uses|with|tag|secrets):' | grep -q . && exit 1 || exit 0"
expect workflow "deploy.yml resets only by hand" \
  grep -qF "RESET: \${{ github.event_name == 'workflow_dispatch' && inputs.reset == true }}" "$here/../../.github/workflows/deploy.yml"

(( failures == 0 )) && echo "deploy.sh: all reset checks passed"
exit $(( failures > 0 ))
