#!/usr/bin/env bash
# The test site's health check through the proxy (D-16), run by the deploy job after deploy.sh: both apps answer /api/me
# with 200 with the password and 401 without, and the catalogue's old name redirects to legacy.<domain> (308, path and query
# kept). GLPI (D-44) answers /api.php/status/all at its own name (and refuses its older API from outside, D-45) (the second argument, glpi.lorat.eu) the same way; until
# that name resolves (its DNS record is the owner's), it is skipped with a warning, and deploy.sh has checked GLPI from
# inside already. AUTH_USER and AUTH_PASSWORD come from the environment. Retries while Caddy starts or gets its certificates.
#
#   AUTH_USER=… AUTH_PASSWORD=… deploy/staging/check.sh atlas.lorat.eu glpi.lorat.eu [https]
set -euo pipefail
domain=$1
glpi_domain=$2
scheme=${3:-https}
netrc="$(mktemp)"
trap 'rm -f "$netrc"' EXIT
for host in "$domain" "legacy.$domain" "$glpi_domain"; do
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
# GLPI behind the same lock, once its name resolves
glpi_url="$scheme://$glpi_domain/api.php/status/all"
if getent hosts "$glpi_domain" > /dev/null; then
  for i in $(seq 24); do
    glpi=$(check --netrc-file "$netrc" "$glpi_url")
    echo "attempt $i: glpi $glpi"
    [[ "$glpi" == 200 ]] && break
    sleep 5
  done
  [[ "$glpi" == 200 ]] || { echo "::error::$glpi_url answered $glpi with the password"; exit 1; }
  code=$(check "$glpi_url")
  [[ "$code" == 401 ]] || { echo "::error::$glpi_url answered $code without a password"; exit 1; }
  # GLPI's older API is for Atlas inside the stack only (D-45): refused from outside, even with the password
  for path in apirest.php/initSession api.php/v1/initSession; do
    code=$(check --netrc-file "$netrc" "$scheme://$glpi_domain/$path")
    [[ "$code" == 403 ]] || { echo "::error::$scheme://$glpi_domain/$path answered $code from outside"; exit 1; }
  done
  echo "older API refused from outside: 403 (apirest.php, api.php/v1)"
  echo "glpi answers at https://$glpi_domain"
else
  echo "::warning::$glpi_domain does not resolve: add its DNS record (deploy/README.md); GLPI was checked inside the VM only"
fi
echo "the test site answers: Atlas at https://$domain, the first cycle at https://legacy.$domain"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  echo "Deployed: Atlas at https://$domain, the first cycle at https://legacy.$domain" >> "$GITHUB_STEP_SUMMARY"
fi
