<script lang="ts">
  import { type Graph, PIN_H, HEAD_H } from './data';
  import type { Pos } from './ownlayout';
  let { graph, pos }: { graph: Graph; pos: Map<string, Pos> } = $props();
  let tx = $state(0), ty = $state(0), k = $state(1);
  let svg: SVGSVGElement;
  const pinY = new Map<string, [number, number]>();
  $effect.pre(() => { pinY.clear(); for (const n of graph.nodes) { const p = pos.get(n.id)!; n.inputs.forEach((q, i) => pinY.set(q.id, [p.x, p.y + HEAD_H + i * PIN_H + 9])); n.outputs.forEach((q, i) => pinY.set(q.id, [p.x + p.w, p.y + HEAD_H + i * PIN_H + 9])); } });
  const path = (a: string, b: string) => { const [x1, y1] = pinY.get(a)!, [x2, y2] = pinY.get(b)!; const d = Math.max(40, Math.abs(x2 - x1) / 2); return `M${x1},${y1} C${x1 + d},${y1} ${x2 - d},${y2} ${x2},${y2}`; };
  function wheel(e: WheelEvent) { e.preventDefault(); const r = svg.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const f = Math.exp(-e.deltaY * 0.002); const nk = Math.min(4, Math.max(0.05, k * f)); tx = mx - (mx - tx) * (nk / k); ty = my - (my - ty) * (nk / k); k = nk; }
  let drag: { x: number; y: number } | null = null;
  function down(e: PointerEvent) { drag = { x: e.clientX - tx, y: e.clientY - ty }; svg.setPointerCapture(e.pointerId); }
  function move(e: PointerEvent) { if (drag) { tx = e.clientX - drag.x; ty = e.clientY - drag.y; } }
  function up() { drag = null; }
  export function fit() { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pos.values()) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); } const r = svg.getBoundingClientRect(); k = Math.min(r.width / (x1 - x0), r.height / (y1 - y0)) * 0.95; tx = -x0 * k; ty = -y0 * k; }
</script>
<svg bind:this={svg} width="100%" height="100%" onwheel={wheel} onpointerdown={down} onpointermove={move} onpointerup={up} role="application" aria-label="graph">
  <g transform="translate({tx},{ty}) scale({k})">
    {#each graph.edges as e (e.id)}<path d={path(e.sourcePin, e.targetPin)} fill="none" stroke="#888" />{/each}
    {#each graph.nodes as n (n.id)}{@const p = pos.get(n.id)!}
      <g transform="translate({p.x},{p.y})">
        <rect width={p.w} height={p.h} rx="6" fill="#fff" stroke="#345" />
        <text x="8" y="17" font-size="13">{n.label}</text>
        {#each n.inputs as q, i (q.id)}<circle cx="0" cy={HEAD_H + i * PIN_H + 9} r="4" fill="#2a7" /><text x="8" y={HEAD_H + i * PIN_H + 13} font-size="11">{q.label}</text>{/each}
        {#each n.outputs as q, i (q.id)}<circle cx={p.w} cy={HEAD_H + i * PIN_H + 9} r="4" fill="#a52" /><text x={p.w - 8} y={HEAD_H + i * PIN_H + 13} font-size="11" text-anchor="end">{q.label}</text>{/each}
      </g>{/each}
  </g>
</svg>
