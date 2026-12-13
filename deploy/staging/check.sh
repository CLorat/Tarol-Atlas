#!/usr/bin/env bash
# The test site's health check through the proxy (D-16), run by the deploy job after deploy.sh: both apps answer /api/me
# with 200 with the password and 401 without, and the catalogue's old name redirects to legacy.<domain> (308, path and query
# kept). AUTH_USER and AUTH_PASSWORD come from the environment. Retries while Caddy starts or gets its certificates.
#
#   AUTH_USER=… AUTH_PASSWORD=… deploy/staging/check.sh atlas.lorat.eu [https]
set -euo pipefail
domain=$1
scheme=${2:-https}
netrc="$(mktemp)"
trap 'rm -f "$netrc"' EXIT
for host in "$domain" "legacy.$domain"; do
  printf 'machine %s login %s password %s\n' "$host" "$AUTH_USER" "$AUTH_PASSWORD" >> "$netrc"
done
atlas_url="$scheme://$domain/api/me"
legacy_url="$scheme://legacy.$domain/api/me"
# curl prints 000 and fails while Caddy starts or gets its certificates: keep retrying
check() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$@" || true; }
for i in $(seq 24); do
  atlas=$(check --netrc-file "$netrc" "$atlas_url")
  legacy=$(check --netrc-file "$netrc" "$legacy_url")
  echo "attempt $i: atlas $atlas, legacy $legacy"
  [[ "$atlas" == 200 && "$legacy" == 200 ]] && break
  sleep 5
done
[[ "$atlas" == 200 && "$legacy" == 200 ]] || { echo "::error::the test site did not answer after the deploy"; exit 1; }
# the lock is on: without the password both apps answer 401
for url in "$atlas_url" "$legacy_url"; do
  code=$(check "$url")
  [[ "$code" == 401 ]] || { echo "::error::$url answered $code without a password"; exit 1; }
done
# the catalogue's old name redirects to legacy.<domain>, keeping the path and query
moved=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 "$scheme://catalogue.$domain/api/me?x=1" || true)
[[ "$moved" == "308 https://legacy.$domain/api/me?x=1" ]] || {
  echo "::error::$scheme://catalogue.$domain answered '$moved', not a permanent redirect to https://legacy.$domain"; exit 1; }
echo "the test site answers: Atlas at https://$domain, the first cycle at https://legacy.$domain"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  echo "Deployed: Atlas at https://$domain, the first cycle at https://legacy.$domain" >> "$GITHUB_STEP_SUMMARY"
fi
