<script lang="ts">
  import { type Scene, type Node, route, bounds, pinPoint, tones } from './scene';
  let { scene, fit = 'fit', minimap = true, pad = 40 }: { scene: Scene; fit?: 'fit' | 'width' | number; minimap?: boolean; pad?: number } = $props();
  let el: HTMLDivElement;
  let tx = $state(0), ty = $state(0), k = $state(1), vw = $state(1), vh = $state(1);
  const byId = $derived(new Map(scene.nodes.map((n) => [n.id, n])));
  const routed = $derived(scene.edges.map((e) => ({ e, r: route(byId, e) })).filter((x) => x.r));
  const b = $derived(bounds(scene));
  const markerColors = $derived([...new Set(scene.edges.map((e) => e.color).filter((c): c is string => !!c && c.startsWith('#')))]);
  export function zoom(how: string) {
    if (how === 'fit') return doFit('fit');
    const f = how === '+' ? 1.2 : 1 / 1.2; const nk = k * f; tx = vw / 2 - (vw / 2 - tx) * (nk / k); ty = vh / 2 - (vh / 2 - ty) * (nk / k); k = nk;
  }
  function doFit(mode: 'fit' | 'width' | number) {
    const r = el.getBoundingClientRect(); vw = r.width; vh = r.height;
    const [x0, y0, x1, y1] = b; const w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
    const whole = Math.min(vw / w, vh / h, 1.25);
    k = typeof mode === 'number' ? mode : mode === 'width' ? Math.min(vw / w, 1.25) : Math.max(whole, Math.min(0.72, vw / w));
    const cx = (x1 - x0) * k <= vw - 2 * pad * k; const cy = (y1 - y0) * k <= vh - 2 * pad * k;
    tx = cx ? (vw - (x1 - x0) * k) / 2 - x0 * k : pad * k - x0 * k;
    ty = cy ? (vh - (y1 - y0) * k) / 2 - y0 * k : pad * k - y0 * k;
  }
  $effect(() => { void scene; doFit(fit); });
  function wheel(e: WheelEvent) { e.preventDefault(); const r = el.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const nk = Math.min(4, Math.max(0.1, k * Math.exp(-e.deltaY * 0.002))); tx = mx - (mx - tx) * (nk / k); ty = my - (my - ty) * (nk / k); k = nk; }
  let drag: [number, number] | null = null;
  const down = (e: PointerEvent) => { drag = [e.clientX - tx, e.clientY - ty]; el.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (drag) { tx = e.clientX - drag[0]; ty = e.clientY - drag[1]; } };
  const color = (t: string, c?: string) => c ?? tones[t] ?? '#64748b';
  const pinXY = (n: Node, i: number) => { const p = n.pins[i]!; const [x, y] = pinPoint(n, p); return [x - n.x, y - n.y]; };
  // the details card: next to the picked edge, where it covers the fewest nodes
  function tipAt(): [number, number] {
    const sel = routed.find((x) => x.e.selected);
    const [mx, my] = sel ? [sel.r!.mid[0] * k + tx, sel.r!.mid[1] * k + ty] : [vw - 340, 16];
    const W = 320, H = 290;
    const cands: [number, number][] = [[mx + 30, my + 30], [mx - W - 30, my + 30], [mx + 30, my - H - 30], [mx - W - 30, my - H - 30], [mx - W / 2, my + 40], [mx - W / 2, my - H - 40], [vw - W - 16, 16], [vw - W - 16, vh - H - 70]];
    for (let gx = 8; gx < vw - W; gx += 60) for (let gy = 8; gy < vh - H; gy += 60) cands.push([gx, gy]);
    const area = (x: number, y: number) => scene.nodes.reduce((s, n) => { const nx = n.x * k + tx, ny = n.y * k + ty, nw = n.w * k, nh = n.h * k; const ox = Math.max(0, Math.min(x + W, nx + nw) - Math.max(x, nx)), oy = Math.max(0, Math.min(y + H, ny + nh) - Math.max(y, ny)); return s + ox * oy; }, 0);
    let best = cands[0]!, bestA = Infinity;
    for (const [x0, y0] of cands) { const x = Math.min(Math.max(8, x0), vw - W - 8), y = Math.min(Math.max(8, y0), vh - H - 20); const overMap = x + W > vw - 230 && y + H > vh - 150; const a2 = area(x, y) * 3 + Math.hypot(x + W / 2 - mx, y + H / 2 - my) * 2 + (overMap ? 1e6 : 0); if (a2 < bestA) { bestA = a2; best = [x, y]; } }
    return best;
  }
  // minimap
  const mm = $derived.by(() => { const [x0, y0, x1, y1] = b; const s = Math.min(200 / (x1 - x0 + 1), 120 / (y1 - y0 + 1)); return { s, x0, y0, w: (x1 - x0) * s, h: (y1 - y0) * s }; });
</script>
<div class="vp" bind:this={el} onwheel={wheel} onpointerdown={down} onpointermove={move} onpointerup={() => (drag = null)} role="application" aria-label="Diagram">
  <div class="world" style="transform: translate({tx}px,{ty}px) scale({k})">
    {#each scene.groups as g (g.id)}
      <div class="group" class:band={g.band} style="left:{g.x}px;top:{g.y}px;width:{g.w}px;height:{g.h}px;--c:{tones[g.tone ?? ''] ?? g.tone ?? '#64748b'}"><span class="gt">{g.title}</span>{#if g.sub}<span class="gs">{g.sub}</span>{/if}</div>
    {/each}
    <svg class="edges" width="1" height="1">
      <defs>{#each markerColors as c (c)}<marker id="m-{c.slice(1)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill={c} /></marker>{/each}{#each Object.entries(tones) as [t, c] (t)}<marker id="a-{t}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill={c} /></marker>{/each}</defs>
      {#each routed as { e, r } (e.id)}
        {#if e.double}<path d={r!.d} fill="none" stroke={color(e.type, e.color)} stroke-width={(e.width ?? 1.6) + 3.5} opacity={e.dim ? 0.12 : 0.9} /><path d={r!.d} fill="none" stroke="#f8fafc" stroke-width={(e.width ?? 1.6) + 1} />{/if}
        <path d={r!.d} fill="none" stroke={color(e.type, e.color)} stroke-width={e.selected ? (e.width ?? 1.6) + 1.6 : e.double ? 0 : (e.width ?? 1.6)} stroke-dasharray={e.dashed ? '6 4' : undefined} opacity={e.dim ? 0.15 : 0.9} marker-end={e.double ? undefined : e.color ? `url(#m-${e.color.slice(1)})` : `url(#a-${tones[e.type] ? e.type : 'handover'})`} />
        {#if e.selected}<path d={r!.d} fill="none" stroke={color(e.type, e.color)} stroke-width="9" opacity="0.15" />{/if}
      {/each}
    </svg>
    {#each routed as { e, r } (e.id)}{#if e.label}
      <div class="el" class:dim={e.dim} class:sel={e.selected} style="left:{r!.mid[0]}px;top:{r!.mid[1]}px;--c:{color(e.type, e.color)}">{e.label}{#if e.sub}<small>{e.sub}</small>{/if}</div>
    {/if}{/each}
    {#each scene.nodes as n (n.id)}
      <div class="node {n.shape ?? 'card'}" class:dim={n.dim} class:sel={n.selected} style="left:{n.x}px;top:{n.y}px;width:{n.w}px;height:{n.h}px;{n.inset ? `padding-left:${n.inset[0]}px;padding-right:${n.inset[1]}px;padding-top:${n.inset[2] ?? 4}px;` : ''}--c:{tones[n.tone ?? ''] ?? n.tone ?? '#334155'}" tabindex="0" role="button" aria-label="{n.kind} {n.title}">
        {#if n.shape !== 'station' && n.shape !== 'chip'}<div class="kind">{n.kind}</div>{/if}
        <div class="title">{n.title}</div>
        {#if n.sub}<div class="sub">{n.sub}</div>{/if}
        {#if n.lines}{#each n.lines as l (l)}<div class="line">{l}</div>{/each}{/if}
        {#if n.badges?.length}<div class="badges">{#each n.badges as bd (bd)}<span>{bd}</span>{/each}</div>{/if}
        {#each n.pins as p, i (p.id)}{#if !p.hidden}{@const [px, py] = pinXY(n, i)}
          <span class="pin {p.side}" class:hollow={p.hollow} style="left:{px}px;top:{py}px;--p:{tones[p.type] ?? p.type}"></span>
          {#if p.label}<span class="pl {p.side}" style="left:{px}px;top:{py}px">{p.label}</span>{/if}
        {/if}{/each}
      </div>
    {/each}
  </div>
  {#if scene.details}{@const d = scene.details}{@const at = tipAt()}
    <div class="tip" style="left:{at[0]}px;top:{at[1]}px" role="dialog" aria-label="Details of {d.title}">
      <div class="k">{d.kind}</div><div class="h">{d.title}</div>
      <dl>{#each d.rows as [dk, v] (dk)}<dt>{dk}</dt><dd>{v}</dd>{/each}</dl>
      <div class="links">{#each d.links as l (l)}<a href="#/">{l} →</a>{/each}</div>
    </div>
  {/if}
  {#if minimap}
    <div class="mm" style="width:{mm.w + 8}px;height:{mm.h + 8}px">
      <svg width={mm.w + 8} height={mm.h + 8}><g transform="translate(4,4)">
        {#each scene.groups as g (g.id)}<rect x={(g.x - mm.x0) * mm.s} y={(g.y - mm.y0) * mm.s} width={g.w * mm.s} height={g.h * mm.s} fill="#f1f5f9" stroke="#e2e8f0" />{/each}
        {#each scene.nodes as n (n.id)}<rect x={(n.x - mm.x0) * mm.s} y={(n.y - mm.y0) * mm.s} width={Math.max(2, n.w * mm.s)} height={Math.max(2, n.h * mm.s)} fill="#94a3b8" />{/each}
        <rect x={(-tx / k - mm.x0) * mm.s} y={(-ty / k - mm.y0) * mm.s} width={(vw / k) * mm.s} height={(vh / k) * mm.s} fill="none" stroke="#1d4ed8" stroke-width="1.5" />
      </g></svg>
    </div>
  {/if}
</div>
<style>
  .vp { position: absolute; inset: 0; overflow: hidden; touch-action: none; }
  .world { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; }
  .edges { position: absolute; overflow: visible; }
  .group { position: absolute; border: 1px solid color-mix(in srgb, var(--c) 35%, white); background: color-mix(in srgb, var(--c) 6%, transparent); border-radius: 10px; box-sizing: border-box; }
  .group.band { border-radius: 0; border-left: 0; border-right: 0; }
  .gt { position: absolute; left: 10px; top: 6px; font-size: 12px; font-weight: 650; color: color-mix(in srgb, var(--c) 80%, black); text-transform: uppercase; letter-spacing: .05em; }
  .gs { position: absolute; left: 10px; top: 22px; font-size: 11px; color: #5b6577; }
  .el { position: absolute; transform: translate(-50%, -50%); background: #fff; border: 1px solid color-mix(in srgb, var(--c) 45%, white); color: #0f172a; border-radius: 4px; padding: 1px 5px; font-size: 11px; white-space: nowrap; display: flex; flex-direction: column; align-items: center; line-height: 1.25; }
  .el small { color: #5b6577; font-size: 10px; }
  .el.dim { opacity: .25; } .el.sel { border-color: var(--c); box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 25%, white); font-weight: 600; }
  .node { position: absolute; box-sizing: border-box; background: #fff; border: 1px solid #94a3b8; border-top: 4px solid var(--c); border-radius: 6px; padding: 4px 9px; font-size: 12px; box-shadow: 0 1px 2px rgb(15 23 42 / .08); }
  .node.sel { box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 35%, white); }
  .node.dim { opacity: .3; }
  .kind { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #5b6577; }
  .title { font-weight: 650; font-size: 13px; line-height: 1.2; }
  .sub { color: #5b6577; font-size: 11px; }
  .line { font-size: 11px; color: #334155; }
  .badges { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 2px; } .badges span { font-size: 10px; background: #f1f5f9; border-radius: 3px; padding: 0 4px; color: #334155; }
  .pin { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--p); border: 2px solid #fff; box-sizing: border-box; box-shadow: 0 0 0 1px var(--p); }
  .pin.hollow { background: #fff; }
  .pl { position: absolute; font-size: 11px; white-space: nowrap; color: #334155; transform: translateY(-50%); }
  .pl.left { margin-left: 9px; } .pl.right { transform: translate(-100%, -50%); margin-left: -9px; }
  .pl.top { transform: translate(-50%, 0); margin-top: 7px; font-size: 10px; } .pl.bottom { transform: translate(-50%, -100%); margin-top: -7px; font-size: 10px; }
  .node.chevron { border-top-width: 1px; border-left: 5px solid var(--c); border-radius: 4px; background: color-mix(in srgb, var(--c) 6%, white); }
  .node.faceplate { border-top-width: 1px; background: #1e293b; color: #f1f5f9; border-color: #0f172a; border-left: 5px solid var(--c); }
  .node.faceplate .kind, .node.faceplate .sub { color: #cbd5e1; } .node.faceplate .pl { color: #e2e8f0; }
  .node.unit { border-top-width: 1px; background: #334155; color: #f8fafc; border-color: #0f172a; border-radius: 3px; border-left: 4px solid var(--c); padding: 2px 8px; }
  .node.unit .kind, .node.unit .sub { color: #cbd5e1; } .node.unit .pl { color: #e2e8f0; }
  .node.station { border: 2px solid var(--c); border-radius: 14px; padding: 3px 10px; text-align: center; }
  .node.chip { border: 1px solid #cbd5e1; border-left: 4px solid var(--c); border-radius: 4px; padding: 3px 8px; }
  .node.focus { border-top-width: 6px; box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 18%, white), 0 4px 14px rgb(15 23 42 / .12); }
  .tip { position: absolute; width: 310px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 8px 24px rgb(15 23 42 / .16); padding: 10px 12px; font-size: 12px; }
  .tip .k { color: #5b6577; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; } .tip .h { font-weight: 650; font-size: 14px; margin: 1px 0 6px; }
  .tip dl { display: grid; grid-template-columns: 86px 1fr; gap: 3px 8px; margin: 0; } .tip dt { color: #5b6577; } .tip dd { margin: 0; }
  .tip .links { margin-top: 8px; display: flex; gap: 10px; flex-wrap: wrap; } .tip a { color: #1d4ed8; text-decoration: none; }
  .mm { position: absolute; right: 12px; bottom: 12px; background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; }
</style>
