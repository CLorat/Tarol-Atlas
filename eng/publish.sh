#!/usr/bin/env bash
# Publishes the server and the CLI for one runtime into artifacts/publish/<rid>: self-contained, with the web app.
#   eng/publish.sh linux-x64 | linux-arm64 | win-x64 | osx-arm64
# Builds the web app first unless SKIP_UI=1 (it needs NODE_AUTH_TOKEN for GitHub Packages on a fresh install).
set -euo pipefail
rid="${1:?runtime identifier, e.g. linux-x64}"
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/artifacts/publish/$rid"
if [[ "${SKIP_UI:-0}" != 1 ]]; then
  (cd "$root/ui" && pnpm install --frozen-lockfile && pnpm build)
fi
"$root/eng/tarol-feed.sh"
rm -rf "$out"
for project in Tarol.Atlas.Server Tarol.Atlas.Cli; do
  dotnet publish "$root/src/$project" -c Release -r "$rid" --self-contained -o "$out" --nologo -v quiet
done
echo "published to $out"
