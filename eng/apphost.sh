#!/usr/bin/env bash
# Starts Atlas with Zitadel and a local repository under Aspire (eng/AppHost, needs Docker) and checks login, roles and an
# edit session over HTTP with Zitadel tokens and in a browser, and editing by two people in a browser (eng/apphost-edit.cjs).
# ATLAS_STAY_UP=1 starts, checks readiness, prints the users and stays up until Ctrl-C (docs/development.md).
# usage: eng/apphost.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
dev="${TMPDIR:-/tmp}/tarol-atlas-dev"; zt="$dev/zitadel"; log="$(mktemp)"; shots="${ATLAS_SHOTS:-$root/artifacts/apphost}"
export ASPIRE_ALLOW_UNSECURED_TRANSPORT=true DOTNET_DASHBOARD_UNSECURED_ALLOW_ANONYMOUS=true DOTNET_CLI_TELEMETRY_OPTOUT=1
export ASPNETCORE_URLS=http://localhost:18888 ASPIRE_DASHBOARD_OTLP_HTTP_ENDPOINT_URL=http://localhost:18890
dotnet build "$root/eng/AppHost/Tarol.Atlas.AppHost.csproj" -v q -nologo || exit 1
[ -f "$root/src/Tarol.Atlas.Server/wwwroot/index.html" ] || { echo "build the web app first: (cd ui && pnpm build)"; exit 1; }
limit=600; [ "${ATLAS_STAY_UP:-}" = 1 ] && limit=0
( cd "$root/artifacts/bin/Tarol.Atlas.AppHost/debug" && exec timeout "$limit" dotnet Tarol.Atlas.AppHost.dll --ui false > "$log" 2>&1 ) &
apphost=$!
trap 'kill $apphost 2>/dev/null; wait $apphost 2>/dev/null' EXIT
for i in $(seq 1 300); do curl -sf http://localhost:5080/health/ready >/dev/null && break; sleep 1; done
echo "atlas /health/ready: $(curl -s -o /dev/null -w '%{http_code}' http://localhost:5080/health/ready) after ${i}s"
if [ "${ATLAS_STAY_UP:-}" = 1 ]; then
  echo "up: Atlas http://localhost:5080, Zitadel http://localhost:8080, Aspire dashboard http://localhost:18888"
  echo "    users (login password roles):"; awk '{print "      " $2, $3, $4}' "$zt/users.txt"
  echo "    repository $dev/landscape.git; Ctrl-C stops"
  wait $apphost; exit 0
fi

fails=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected $2, got $3"; fails=$((fails + 1)); fi; }
token() { read -r _ _ cid sec _ < <(grep "^client $1 " "$zt/clients.txt")
  curl -s -u "$cid:$sec" -d grant_type=client_credentials \
    --data-urlencode "scope=openid profile urn:zitadel:iam:org:projects:roles urn:zitadel:iam:org:project:id:$(cat "$zt/project.txt"):aud" \
    http://localhost:8080/oauth/v2/token | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])'; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
viewer=$(token viewer-bot); editor=$(token editor-bot)
check "no login: landscape refused" 401 "$(code http://localhost:5080/api/landscape)"
check "viewer reads" 200 "$(code -H "Authorization: Bearer $viewer" http://localhost:5080/api/landscape)"
check "viewer cannot open a session" 403 "$(code -H "Authorization: Bearer $viewer" -H 'content-type: application/json' -d '{"title":"t","reason":"r"}' http://localhost:5080/api/drafts)"
check "editor's name from userinfo" editor-bot "$(curl -s -H "Authorization: Bearer $editor" http://localhost:5080/api/auth | python3 -c 'import json,sys; print(json.load(sys.stdin)["user"]["name"])')"
draft=$(curl -s -H "Authorization: Bearer $editor" -H 'content-type: application/json' -d '{"title":"Add a cache","reason":"Checkout is slow at peak hours"}' http://localhost:5080/api/drafts)
branch=$(echo "$draft" | python3 -c 'import json,sys; print(json.load(sys.stdin)["branch"])')
check "editor opens a session" atlas/edit/editor-bot/add-a-cache "$branch"
for i in $(seq 1 20); do git --git-dir="$dev/landscape.git" rev-parse -q --verify "refs/heads/$branch" >/dev/null && break; sleep 0.5; done
check "the session's branch is pushed" "The example landscape" "$(git --git-dir="$dev/landscape.git" log -1 --skip=1 --format=%s "$branch" 2>/dev/null)"
mkdir -p "$shots"
logins=$(node "$root/eng/apphost-login.cjs" "$zt/users.txt" "$shots" jane vera nora)
echo "$logins" | sed 's/^/     browser /'
check "browser: jane logs in" "jane: JD Jane Doe Log out" "$(echo "$logins" | grep '^jane:')"
check "browser: vera logs in" "vera: VV Vera Viewer Log out" "$(echo "$logins" | grep '^vera:')"
check "browser: nora has no access" 1 "$(echo "$logins" | grep -c '^nora: No access to Tarol Atlas')"
edits=$(node "$root/eng/apphost-edit.cjs" "$zt/users.txt" "$shots")
echo "$edits" | sed 's/^/     browser /'
edit() { echo "$edits" | grep "^$1: " | head -1 | sed "s/^$1: //"; }
check "browser: the toolbar is one row at 1440 px" 1 "$(edit "toolbar rows")"
check "browser: jane opens a session" yes "$(edit "session opened")"
check "browser: vera joins read-only" true "$(edit "vera read-only")"
check "browser: both are present" "Jane Doe, Vera Viewer" "$(edit present)"
check "browser: vera sees jane's edit live" team-platform "$(edit "vera sees the owner")"
check "browser: an interface is added" admin "$(edit "interface added")"
check "browser: completion from the server" "redundancy (none | active-passive | active-active | cluster)" "$(edit completion)"
check "browser: typing in the code editor fires no shortcut" false "$(edit "typing opened a panel")"
check "browser: the code is auto-saved" "redundancy active-passive" "$(edit "code saved")"
check "browser: the impact lists the interface" true "$(edit "impact lists the interface")"
check "browser: no new error" 0 "$(edit errors)"
check "browser: discard goes back to main" yes "$(edit discarded)"
echo "$fails failed; screenshots in $shots"
exit $((fails > 0))
