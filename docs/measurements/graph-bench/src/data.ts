// Synthetic blueprint-like graph: nodes with input pins (left) and output pins (right); edges from an output pin to an input pin.
export interface Pin { id: string; label: string }
export interface GNode { id: string; label: string; group: string; inputs: Pin[]; outputs: Pin[] }
export interface GEdge { id: string; source: string; sourcePin: string; target: string; targetPin: string; label: string }
export interface Graph { nodes: GNode[]; edges: GEdge[] }

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

export function makeGraph(n: number, seed = 7): Graph {
  const r = rng(seed);
  const nodes: GNode[] = [];
  for (let i = 0; i < n; i++) {
    const ni = 1 + Math.floor(r() * 3), no = 1 + Math.floor(r() * 3);
    nodes.push({ id: `n${i}`, label: `Process ${i}`, group: `g${i % Math.max(1, Math.round(n / 25))}`,
      inputs: Array.from({ length: ni }, (_, k) => ({ id: `n${i}.i${k}`, label: `in ${k}` })),
      outputs: Array.from({ length: no }, (_, k) => ({ id: `n${i}.o${k}`, label: `out ${k}` })) });
  }
  const edges: GEdge[] = [];
  const m = Math.round(n * 1.5);
  for (let e = 0; e < m; e++) {
    const a = Math.floor(r() * (n - 1));
    const b = Math.min(n - 1, a + 1 + Math.floor(r() * Math.min(30, n - a - 1)));
    const s = nodes[a]!, t = nodes[b]!;
    const sp = s.outputs[Math.floor(r() * s.outputs.length)]!, tp = t.inputs[Math.floor(r() * t.inputs.length)]!;
    edges.push({ id: `e${e}`, source: s.id, sourcePin: sp.id, target: t.id, targetPin: tp.id, label: `flow ${e}` });
  }
  return { nodes, edges };
}

export const PIN_H = 18, HEAD_H = 26, NODE_W = 180;
export const nodeHeight = (n: GNode) => HEAD_H + Math.max(n.inputs.length, n.outputs.length) * PIN_H + 8;
