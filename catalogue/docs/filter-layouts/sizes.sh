#!/bin/bash
# Measures ListScreen (with DataTable, as Tarol-Svelte's size budget does) for today's code and each prototype option.
# A variant: the prototype with `layout` fixed (the minifier drops the other options' code) and the other options' CSS removed.
set -e
R=${TAROL_SVELTE:?the Tarol-Svelte checkout}; C=$R/packages/tarol-components; W=${OUT:-$(mktemp -d)}
rm -rf $W; mkdir -p $W
measure() { # name dir
  (cd $C && node $R/eng/bundle-svelte.mjs $2/index.js $W/$1.js ${3:-ListScreen} >/dev/null)
  node -e "const z=require('zlib'),f=require('fs').readFileSync('$W/$1.js');console.log('$1'.padEnd(10),'raw',f.length,'gzip',z.gzipSync(f,{level:9}).length,'brotli',z.brotliCompressSync(f).length)"
}
# today: the committed sources
git -C $R worktree remove --force $W/base 2>/dev/null || true
git -C $R worktree add -q $W/base HEAD
cp -r $C/node_modules $W/base/packages/tarol-components/ 2>/dev/null || true
measure today $W/base/packages/tarol-components/src/lib
measure today-app $W/base/packages/tarol-components/src/lib ScreenApp
for o in fields columns sheet fold chips; do
  mkdir -p $W/$o && cp -r $C/package.json $C/src $W/$o/ && ln -s $C/node_modules $W/$o/node_modules
  python3 - $W/$o/src/lib/ListScreen.svelte $o <<'PY'
import re, sys
p, o = sys.argv[1], sys.argv[2]
s = open(p).read()
s = re.sub(r"  const layouts: readonly string\[\].*?\n  \);\n", f"  const layout = '{o}' as FilterLayout;\n", s, count=1, flags=re.S)
if o != 'columns':
    s = s.replace("headerEnd={layout === 'columns' ? columnFilter : undefined}", "")
out, stack = [], []
for line in s.split("\n"):
    m = re.match(r"\s*(?:<!--|//|/\*)@P ([a-z ]+?)(?:-->|\*/)?$", line)
    if m:
        stack.append(m.group(1).split()); continue
    if re.match(r"\s*(?:<!--|//|/\*)@/P(?:-->|\*/)?$", line):
        stack.pop(); continue
    if all(o in x for x in stack):
        out.append(line)
assert not stack
open(p, 'w').write("\n".join(out))
PY
  measure $o $W/$o/src/lib
  measure $o-app $W/$o/src/lib ScreenApp
done
git -C $R worktree remove --force $W/base
cd $W && node -e "
const fs=require('fs');const f=fs.readdirSync('.').filter(x=>x.endsWith('.js')&&!x.includes('probe'));
fs.writeFileSync('.size-limit.json',JSON.stringify(f.flatMap(x=>[{name:x+' gzip',path:x,gzip:true},{name:x+' brotli',path:x,brotli:true}])))"
# size-limit, the budgets' own measure, over the same files (it agrees with the zlib numbers above)
echo '{"name":"m","private":true,"devDependencies":{"@size-limit/file":"*","size-limit":"*"}}' > package.json
mkdir -p node_modules/@size-limit && ln -sfn $C/node_modules/@size-limit/file node_modules/@size-limit/file
ln -sfn "$(readlink -f $R/node_modules/size-limit)" node_modules/size-limit
node node_modules/size-limit/bin.js --json | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{for(const r of JSON.parse(d))console.log(r.name.padEnd(24),r.size)})"
