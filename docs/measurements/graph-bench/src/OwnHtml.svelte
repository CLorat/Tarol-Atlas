<script lang="ts">
  import { type Graph, PIN_H, HEAD_H } from './data';
  import type { Pos } from './ownlayout';
  let { graph, pos }: { graph: Graph; pos: Map<string, Pos> } = $props();
  let tx = $state(0), ty = $state(0), k = $state(1);
  let svg: HTMLDivElement;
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
<div bind:this={svg} class="vp" onwheel={wheel} onpointerdown={down} onpointermove={move} onpointerup={up} role="application" aria-label="graph">
  <div class="world" style="transform: translate({tx}px,{ty}px) scale({k})">
    <svg class="edges" width="1" height="1">{#each graph.edges as e (e.id)}<path d={path(e.sourcePin, e.targetPin)} fill="none" stroke="#888" />{/each}</svg>
    {#each graph.nodes as n (n.id)}{@const p = pos.get(n.id)!}
      <div class="node" style="transform: translate({p.x}px,{p.y}px); width:{p.w}px; height:{p.h}px">
        <div class="h">{n.label}</div>
        {#each n.inputs as q, i (q.id)}<span class="pin in" style="top:{HEAD_H + i * PIN_H + 5}px"></span><span class="l" style="top:{HEAD_H + i * PIN_H + 2}px">{q.label}</span>{/each}
        {#each n.outputs as q, i (q.id)}<span class="pin out" style="top:{HEAD_H + i * PIN_H + 5}px"></span><span class="r" style="top:{HEAD_H + i * PIN_H + 2}px">{q.label}</span>{/each}
      </div>{/each}
  </div>
</div>
<style>.vp{width:100%;height:100%;overflow:hidden;position:relative;touch-action:none}.world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}.edges{position:absolute;overflow:visible}.node{position:absolute;left:0;top:0;background:#fff;border:1px solid #345;border-radius:6px;font-size:11px;box-sizing:border-box}.h{font-size:13px;padding:4px 8px}.pin{position:absolute;width:8px;height:8px;border-radius:50%}.in{left:-4px;background:#2a7}.out{right:-4px;background:#a52}.l{position:absolute;left:8px}.r{position:absolute;right:8px}</style>
