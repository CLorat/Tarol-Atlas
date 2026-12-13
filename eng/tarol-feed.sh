#!/usr/bin/env bash
# Packs the Tarol-Net packages Atlas uses, at the version pinned in Directory.Build.props, into artifacts/tarol-feed.
# Idempotent: does nothing when the packages are already there. Needs git and the .NET SDK; no token.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
version="$(sed -n 's:.*<TarolVersion>\(.*\)</TarolVersion>.*:\1:p' "$root/Directory.Build.props")"
feed="$root/artifacts/tarol-feed"
# what Atlas references, and the Tarol packages those depend on (Tarol.Messaging.SignalR → Messaging, Queries → Sagas, Persistence → …)
packages=(Options/Tarol.Options Results/Tarol.Results StronglyTypedId/Tarol.StronglyTypedId Validations/Tarol.Validations
  Changes/Tarol.Changes Primitives/Tarol.Primitives Persistence/Tarol.Persistence Kernel/Tarol.Kernel Sagas/Tarol.Sagas
  Messaging/Tarol.Messaging Queries/Tarol.Queries Messaging/Tarol.Messaging.SignalR)
missing=()
for p in "${packages[@]}"; do
  [[ -f "$feed/${p#*/}.$version.nupkg" ]] || missing+=("$p")
done
if [[ ${#missing[@]} -eq 0 ]]; then
  echo "tarol-feed: $version already packed"; exit 0
fi
src="$root/eng/.tarol-net"
if [[ ! -d "$src/.git" ]]; then
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "v$version" "${TAROL_NET_REPOSITORY:-https://github.com/CLorat/Tarol-Net.git}" "$src"
elif [[ "$(git -C "$src" describe --tags --exact-match 2>/dev/null)" != "v$version" ]]; then
  git -C "$src" fetch --quiet --depth 1 origin tag "v$version"
  git -C "$src" -c advice.detachedHead=false checkout --quiet "v$version"
fi
mkdir -p "$feed"
for p in "${missing[@]}"; do
  name="${p#*/}"
  dotnet pack "$src/src/$p/$name.csproj" -c Release -o "$feed" -p:MinVerVersionOverride="$version" --nologo -v quiet
done
echo "tarol-feed: packed $version into $feed"
