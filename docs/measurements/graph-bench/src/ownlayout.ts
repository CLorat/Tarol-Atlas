// A small layered (Sugiyama-style) layout: longest-path layers, barycentre ordering sweeps, columns left to right.
import { type Graph, nodeHeight, NODE_W } from './data';
export interface Pos { x: number; y: number; w: number; h: number }
export function ownLayout(g: Graph, gapX = 120, gapY = 30): Map<string, Pos> {
  const out = new Map<string, string[]>(), inn = new Map<string, string[]>();
  for (const n of g.nodes) { out.set(n.id, []); inn.set(n.id, []); }
  for (const e of g.edges) { if (e.source === e.target) continue; out.get(e.source)!.push(e.target); inn.get(e.target)!.push(e.source); }
  // layers by longest path (Kahn order; cycles broken by visiting leftovers)
  const indeg = new Map(g.nodes.map((n) => [n.id, inn.get(n.id)!.length]));
  const layer = new Map<string, number>();
  const queue = g.nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  const seen = new Set<string>();
  while (seen.size < g.nodes.length) {
    if (queue.length === 0) { const left = g.nodes.find((n) => !seen.has(n.id))!; queue.push(left.id); }
    const id = queue.shift()!; if (seen.has(id)) continue; seen.add(id);
    const l = layer.get(id) ?? 0; layer.set(id, l);
    for (const t of out.get(id)!) { if (seen.has(t)) continue; layer.set(t, Math.max(layer.get(t) ?? 0, l + 1)); indeg.set(t, indeg.get(t)! - 1); if (indeg.get(t)! <= 0) queue.push(t); }
  }
  const layers: string[][] = [];
  for (const n of g.nodes) { const l = layer.get(n.id)!; (layers[l] ??= []).push(n.id); }
  const order = new Map<string, number>();
  const reindex = () => layers.forEach((ids) => ids.forEach((id, i) => order.set(id, i)));
  reindex();
  for (let pass = 0; pass < 4; pass++) {
    const down = pass % 2 === 0;
    const seq = down ? layers.slice(1) : layers.slice(0, -1).reverse();
    for (const ids of seq) {
      const bc = new Map(ids.map((id) => { const nb = down ? inn.get(id)! : out.get(id)!; return [id, nb.length ? nb.reduce((s, x) => s + order.get(x)!, 0) / nb.length : order.get(id)!]; }));
      ids.sort((a, b) => bc.get(a)! - bc.get(b)!); ids.forEach((id, i) => order.set(id, i));
    }
  }
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const pos = new Map<string, Pos>();
  layers.forEach((ids, l) => { let y = 0; for (const id of ids) { const h = nodeHeight(byId.get(id)!); pos.set(id, { x: l * (NODE_W + gapX), y, w: NODE_W, h }); y += h + gapY; } });
  return pos;
}
