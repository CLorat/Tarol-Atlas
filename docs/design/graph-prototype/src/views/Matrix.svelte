<script lang="ts">
  // View 5, option A: the zone matrix. Rows are where a flow starts, columns where it ends, both by trust; a cell counts the
  // flows and says whether the firewall rules cover them.
  import { zones, flows } from './plan';
  const cell = (f: string, t: string) => flows.filter((x) => x.fromZone === f && x.toZone === t);
  const pick = flows.find((x) => !x.rule && x.fromZone !== x.toZone)!;
  const tone = ['#64748b', '#dc2626', '#ea580c', '#ca8a04', '#2563eb', '#1e3a8a'];
  const trust = (t: string) => t.replace('VeryHigh', 'very high').toLowerCase();
</script>
<div class="wrap">
  <table aria-label="Flows from zone to zone">
    <thead><tr><th class="corner">from ↓ · to →</th>{#each zones as z (z.name)}<th scope="col"><span class="bar" style="background:{tone[z.rank]}"></span>{z.name}<small>{trust(z.trust)}</small></th>{/each}</tr></thead>
    <tbody>{#each zones as f (f.name)}<tr><th scope="row"><span class="bar" style="background:{tone[f.rank]}"></span>{f.name}<small>{trust(f.trust)}</small></th>
      {#each zones as t (t.name)}{@const fs = cell(f.name, t.name)}{@const miss = fs.filter((x) => !x.rule).length}
        <td class:same={f.name === t.name} class:ok={fs.length && f.name !== t.name && !miss} class:miss={miss && f.name !== t.name} class:sel={f.name === pick.fromZone && t.name === pick.toZone} class:up={t.rank > f.rank}>
          {#if fs.length}<b>{fs.length} flow{fs.length === 1 ? '' : 's'}</b>
            {#if f.name === t.name}<span>within the zone</span>{:else if miss}<span>{miss} without a rule</span>{:else}<span>{[...new Set(fs.map((x) => x.rule))].join(', ')}</span>{/if}
          {/if}
        </td>{/each}</tr>{/each}</tbody>
  </table>
  <div class="tip" role="dialog" aria-label="Details">
    <div class="k">Cell · {pick.fromZone} → {pick.toZone}</div><div class="h">{cell(pick.fromZone, pick.toZone).length} flow · no rule</div>
    {#each cell(pick.fromZone, pick.toZone) as f (f.name + f.fromSeg)}<dl><dt>Interface</dt><dd>{f.name}</dd><dt>From</dt><dd>{f.from} · {f.fromSeg}</dd><dt>To</dt><dd>{f.to} · {f.toSeg}</dd><dt>Ports</dt><dd>{f.protocol} · {f.ports}</dd><dt>Rule</dt><dd>none allows it</dd></dl>{/each}
    <div class="links"><a href="#/">Record a firewall rule →</a><a href="#/">Open the interface →</a></div>
  </div>
  <div class="legend"><span><i class="ok"></i>covered by firewall rules</span><span><i class="miss"></i>a flow without a rule</span><span><i class="same"></i>within one zone (no firewall)</span><span>▲ upper right of the diagonal: into higher trust</span></div>
</div>
<style>
  .wrap { position: absolute; inset: 0; padding: 28px 32px; overflow: auto; }
  table { border-collapse: separate; border-spacing: 4px; font-size: 12px; }
  th { text-align: left; font-weight: 650; padding: 6px 8px; white-space: nowrap; } th small { display: block; font-weight: 400; color: #5b6577; }
  .corner { color: #5b6577; font-weight: 400; vertical-align: bottom; }
  .bar { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; }
  td { width: 118px; height: 64px; background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; vertical-align: top; padding: 6px 8px; }
  td b { display: block; font-size: 13px; } td span { color: #334155; font-size: 11px; }
  td.same { background: #f1f5f9; } td.ok { background: #f0fdf4; border-color: #86efac; } td.miss { background: #fef2f2; border-color: #fca5a5; } td.miss span { color: #b91c1c; font-weight: 600; }
  td.up.ok::after, td.up.miss::after { content: '▲'; float: right; color: #94a3b8; font-size: 10px; margin-top: -30px; }
  td.sel { box-shadow: 0 0 0 3px #fca5a5; }
  .tip { position: absolute; right: 24px; top: 28px; width: 320px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 8px 24px rgb(15 23 42 / .16); padding: 10px 12px; font-size: 12px; }
  .tip .k { color: #5b6577; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; } .tip .h { font-weight: 650; font-size: 14px; margin: 1px 0 6px; }
  dl { display: grid; grid-template-columns: 70px 1fr; gap: 3px 8px; margin: 0 0 6px; } dt { color: #5b6577; } dd { margin: 0; }
  .links { display: flex; gap: 10px; flex-wrap: wrap; } a { color: #1d4ed8; text-decoration: none; }
  .legend { margin-top: 16px; display: flex; gap: 18px; font-size: 12px; color: #334155; } .legend i { display: inline-block; width: 14px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -2px; border: 1px solid; }
  .legend i.ok { background: #f0fdf4; border-color: #86efac; } .legend i.miss { background: #fef2f2; border-color: #fca5a5; } .legend i.same { background: #f1f5f9; border-color: #e2e8f0; }
</style>
