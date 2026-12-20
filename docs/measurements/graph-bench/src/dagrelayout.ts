import dagre from '@dagrejs/dagre';
import { type Graph, nodeHeight, NODE_W } from './data';
import type { Pos } from './ownlayout';
export function dagreLayout(g: Graph): Map<string, Pos> {
  const d = new dagre.graphlib.Graph({ multigraph: true });
  d.setGraph({ rankdir: 'LR', nodesep: 30, ranksep: 120 }); d.setDefaultEdgeLabel(() => ({}));
  for (const n of g.nodes) d.setNode(n.id, { width: NODE_W, height: nodeHeight(n) });
  for (const e of g.edges) d.setEdge(e.source, e.target, {}, e.id);
  dagre.layout(d);
  return new Map(g.nodes.map((n) => { const v = d.node(n.id); return [n.id, { x: v.x - v.width / 2, y: v.y - v.height / 2, w: v.width, h: v.height }]; }));
}
