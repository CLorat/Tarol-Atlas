// ADR-005 §3: layout timings. Reproduce in an empty folder:
//   npm install elkjs@0.12.2 @dagrejs/dagre@1.1.5
//   cp <catalogue/ui>/node_modules/@clorat/tarol-components/dist/graph-layout.js .   (0.1.0-preview.23)
//   SEED=<catalogue/seed/example-landscape.json> node layout-bench.mjs
import fs from 'node:fs';
import { graphLayout } from './graph-layout.js';
import ELK from 'elkjs/lib/elk.bundled.js';
import dagre from '@dagrejs/dagre';

const seed = JSON.parse(fs.readFileSync(process.env.SEED ?? 'example-landscape.json', 'utf8'));
function fromSeed() {
  const systems = seed.systems.map(s => ({ id: s.name, comps: (s.components ?? []).map(c => `${s.name}/${c.name}`) }));
  const edges = [];
  for (const s of seed.systems) for (const c of s.components ?? []) for (const n of c.needs ?? []) edges.push({ source: `${s.name}/${c.name}`, target: n.target });
  return { systems, edges };
}
// deterministic generated landscape: 40 systems, 300 components, ~1.6 links per component, 70 % inside the system
function generated(nsys = 40, ncomp = 300) {
  let x = 42; const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  const systems = Array.from({ length: nsys }, (_, i) => ({ id: `sys${i}`, comps: [] }));
  const all = [];
  for (let i = 0; i < ncomp; i++) { const s = systems[i % nsys]; const id = `${s.id}/c${i}`; s.comps.push(id); all.push([s, id]); }
  const edges = [];
  for (const [s, id] of all) {
    const k = 1 + Math.floor(rnd() * 2.2);
    for (let j = 0; j < k; j++) {
      const inside = rnd() < 0.7 && s.comps.length > 1;
      const target = inside ? s.comps[Math.floor(rnd() * s.comps.length)] : all[Math.floor(rnd() * all.length)][1];
      if (target !== id) edges.push({ source: id, target });
    }
  }
  return { systems, edges };
}
const W = 210, H = 84;
function own(g) { const keys = g.systems.flatMap(s => s.comps).sort(); return graphLayout(keys, g.edges); }
function ownSystems(g) { // the catalogue's map today: one box per system, one arrow per pair
  const of = new Map(g.systems.flatMap(s => s.comps.map(c => [c, s.id])));
  const pairs = new Map(); for (const e of g.edges) { const a = of.get(e.source), b = of.get(e.target); if (a && b && a !== b) pairs.set(`${a}>${b}`, { source: a, target: b }); }
  return graphLayout(g.systems.map(s => s.id).sort(), [...pairs.values()]);
}
const elk = new ELK();
function elkGraph(g, fast) {
  return { id: 'root', layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.layered.spacing.nodeNodeBetweenLayers': '70', 'elk.spacing.nodeNode': '28', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.nodePlacement.strategy': fast ? 'BRANDES_KOEPF' : 'NETWORK_SIMPLEX',
      'elk.layered.considerModelOrder.strategy': fast ? 'NONE' : 'NODES_AND_EDGES',
      ...(fast ? { 'elk.layered.cycleBreaking.strategy': 'GREEDY', 'elk.layered.thoroughness': '1' } : {}) },
    children: g.systems.map(s => ({ id: s.id, layoutOptions: { 'elk.padding': '[top=40,left=16,bottom=14,right=16]' },
      children: s.comps.map(c => ({ id: c, width: W, height: H })) })),
    edges: g.edges.map((e, i) => ({ id: `e${i}`, sources: [e.source], targets: [e.target] })) };
}
function dag(g) {
  const d = new dagre.graphlib.Graph({ compound: true, multigraph: true }); d.setGraph({ rankdir: 'LR', nodesep: 28, ranksep: 70 }); d.setDefaultEdgeLabel(() => ({}));
  for (const s of g.systems) { d.setNode(s.id, {}); for (const c of s.comps) { d.setNode(c, { width: W, height: H }); d.setParent(c, s.id); } }
  g.edges.forEach((e, i) => d.setEdge(e.source, e.target, {}, `e${i}`)); dagre.layout(d); return d;
}
async function time(fn) { for (let i = 0; i < 2; i++) await fn(); let best = Infinity; for (let i = 0; i < 7; i++) { const t = performance.now(); await fn(); best = Math.min(best, performance.now() - t); } return best.toFixed(1); }
for (const [name, g] of [['seed', fromSeed()], ['generated-300', generated()]]) {
  const n = g.systems.reduce((a, s) => a + s.comps.length, 0);
  console.log(`${name}: ${g.systems.length} systems, ${n} components, ${g.edges.length} links`);
  console.log(`  tarol graphLayout, systems only   ${await time(() => ownSystems(g))} ms`);
  console.log(`  tarol graphLayout, components flat ${await time(() => own(g))} ms (crossings ${own(g).crossings})`);
  console.log(`  elkjs layered, nested, network simplex ${await time(() => elk.layout(elkGraph(g, false)))} ms`);
  console.log(`  elkjs layered, nested, fast settings   ${await time(() => elk.layout(elkGraph(g, true)))} ms`);
  console.log(`  dagre compound                        ${await time(() => dag(g))} ms`);
}
