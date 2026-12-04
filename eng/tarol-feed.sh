#!/usr/bin/env bash
# Packs the Tarol-Net packages Atlas uses, at the version pinned in Directory.Build.props, into artifacts/tarol-feed.
# Idempotent: does nothing when the packages are already there. Needs git and the .NET SDK; no token.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
version="$(sed -n 's:.*<TarolVersion>\(.*\)</TarolVersion>.*:\1:p' "$root/Directory.Build.props")"
feed="$root/artifacts/tarol-feed"
packages=(Options/Tarol.Options Results/Tarol.Results)
if [[ -f "$feed/Tarol.Results.$version.nupkg" && -f "$feed/Tarol.Options.$version.nupkg" ]]; then
  echo "tarol-feed: $version already packed"; exit 0
fi
src="$root/eng/.tarol-net"
if [[ ! -d "$src/.git" ]]; then
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "v$version" "${TAROL_NET_REPOSITORY:-https://github.com/CLorat/Tarol-Net.git}" "$src"
fi
mkdir -p "$feed"
for p in "${packages[@]}"; do
  name="${p#*/}"
  dotnet pack "$src/src/$p/$name.csproj" -c Release -o "$feed" -p:MinVerVersionOverride="$version" --nologo -v quiet
done
echo "tarol-feed: packed $version into $feed"
