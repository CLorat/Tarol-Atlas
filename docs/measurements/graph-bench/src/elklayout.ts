import ELK from 'elkjs/lib/elk.bundled.js';
import { type Graph, nodeHeight, NODE_W, PIN_H, HEAD_H } from './data';
import type { Pos } from './ownlayout';
export async function elkLayout(g: Graph): Promise<Map<string, Pos>> {
  const elk = new ELK();
  const res = await elk.layout({ id: 'root', layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.portConstraints': 'FIXED_ORDER', 'elk.layered.spacing.nodeNodeBetweenLayers': '80' },
    children: g.nodes.map((n) => ({ id: n.id, width: NODE_W, height: nodeHeight(n), layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: [...n.inputs.map((p, k) => ({ id: p.id, x: 0, y: HEAD_H + k * PIN_H + 9, width: 1, height: 1, layoutOptions: { 'elk.port.side': 'WEST' } })),
              ...n.outputs.map((p, k) => ({ id: p.id, x: NODE_W, y: HEAD_H + k * PIN_H + 9, width: 1, height: 1, layoutOptions: { 'elk.port.side': 'EAST' } }))] })),
    edges: g.edges.map((e) => ({ id: e.id, sources: [e.sourcePin], targets: [e.targetPin] })) });
  return new Map((res.children ?? []).map((c) => [c.id, { x: c.x!, y: c.y!, w: c.width!, h: c.height! }]));
}
