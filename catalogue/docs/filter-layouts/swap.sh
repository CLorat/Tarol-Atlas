#!/bin/bash
# Puts the local Tarol-Svelte builds of tarol-design and tarol-components into Atlas's node_modules (prototype only).
set -e
A=$(cd "$(dirname "$0")/../../ui" && pwd)/node_modules/@clorat
S=${OUT:-$(mktemp -d)}
TS=${TAROL_SVELTE:?the Tarol-Svelte checkout}
for p in tarol-design tarol-components; do
  d=$(readlink -f $A/$p)
  [ -d $S/orig-$p ] || cp -r $d/dist $S/orig-$p
  rm -rf $d/dist && cp -r $TS/packages/$p/dist $d/dist
done
rm -rf "$A/../.vite"
