// View 1, the process landscape: processes hand results to processes (D-89) and receive or deliver flows (D-90).
import { seed } from '../seed';
import type { Scene, Node, Edge, Group, Pin } from '../scene';

interface Proc { name: string; kind: string; area: string; domains: string[] }
interface Flow { process: string; direction: 'Input' | 'Output'; subject: string; party?: string; vendor?: string; counterpart?: string; categories: string[]; applications: string[] }

const procs: Proc[] = seed('DefineProcess');
const flows: Flow[] = seed('RecordProcessFlow');
const deliveries: [string, string][] = seed('SetProcessDeliveries').flatMap((d) => d.deliversTo.map((t: string) => [d.businessProcess, t] as [string, string]));
const domainOrder: string[] = seed('DefineBusinessDomain').map((d) => d.name);
const subdomainOf = new Map<string, string>(seed('DefineSubdomain').map((d) => [d.name, d.parent]));
const domainIndex = (p: Proc) => Math.min(...p.domains.map((d) => domainOrder.indexOf(subdomainOf.get(d) ?? d)).filter((i) => i >= 0), 99);
const byName = new Map(procs.map((p) => [p.name, p]));
const flowOf = (p: string, from: string) => flows.find((f) => f.process === p && f.direction === 'Output' && f.counterpart === from);

/** Breaks the cycles of the deliveries: in each cycle the edge most against the grain goes (into an earlier domain, or from a core or management process into a supporting one). */
function acyclic(edges: [string, string][]): [string, string][] {
  const against = ([a, b]: [string, string]) => {
    const pa = byName.get(a)!, pb = byName.get(b)!;
    return (domainIndex(pb) < domainIndex(pa) ? 2 : 0) + (pa.kind !== 'Supporting' && pb.kind === 'Supporting' ? 1 : 0);
  };
  let kept = [...edges];
  for (;;) {
    const out = new Map<string, [string, string][]>();
    for (const e of kept) (out.get(e[0]) ?? out.set(e[0], []).get(e[0])!).push(e);
    const state = new Map<string, number>(); const stack: [string, string][] = []; let cycle: [string, string][] | null = null;
    const visit = (n: string): void => {
      state.set(n, 1);
      for (const e of out.get(n) ?? []) {
        if (cycle) return;
        if (state.get(e[1]) === 1) { const i = stack.findIndex((s) => s[0] === e[1]); cycle = [...stack.slice(i), e]; return; }
        if (!state.get(e[1])) { stack.push(e); visit(e[1]); stack.pop(); }
      }
      state.set(n, 2);
    };
    for (const p of procs) if (!state.get(p.name) && !cycle) visit(p.name);
    if (!cycle) return kept;
    const worst = (cycle as [string, string][]).reduce((w, e) => (against(e) > against(w) ? e : w));
    kept = kept.filter((e) => e !== worst);
  }
}

/** Columns: longest path along the deliveries; a process nothing delivers to sits just before the first it delivers to. */
function ranks(): Map<string, number> {
  const dag = acyclic(deliveries);
  const r = new Map(procs.map((p) => [p.name, 0]));
  for (let i = 0; i < procs.length; i++) for (const [a, b] of dag) r.set(b, Math.max(r.get(b)!, r.get(a)! + 1));
  for (const p of procs) {
    if (dag.some(([, b]) => b === p.name)) continue;
    const ts = dag.filter(([a]) => a === p.name).map(([, b]) => r.get(b)!);
    if (ts.length) r.set(p.name, Math.max(0, Math.min(...ts) - 1));
  }
  return r;
}

const W = 220, HEAD = 44, ROW = 17;
function card(p: Proc, x: number, y: number): Node {
  const ins = flows.filter((f) => f.process === p.name && f.direction === 'Input');
  const outs = flows.filter((f) => f.process === p.name && f.direction === 'Output');
  const pins: Pin[] = [];
  let row = 0;
  for (const f of ins) pins.push({ id: `in:${f.subject}`, label: f.subject, side: 'left', at: HEAD + row++ * ROW + 8, type: f.party ? 'party' : f.vendor ? 'vendor' : 'flow' });
  for (const f of outs) pins.push({ id: `out:${f.subject}`, label: f.subject, side: 'right', at: HEAD + row++ * ROW + 8, type: f.party ? 'party' : f.vendor ? 'vendor' : 'flow' });
  pins.push({ id: 'takes', label: 'takes over', side: 'left', at: HEAD + row * ROW + 8, type: 'handover', hollow: true });
  pins.push({ id: 'hands', label: 'hands over', side: 'right', at: HEAD + row++ * ROW + 8, type: 'handover', hollow: true });
  const kind = p.kind === 'ValueCreating' ? 'Value-creating' : p.kind;
  return { id: p.name, x, y, w: W, h: HEAD + row * ROW + 6, kind: `${kind} process`, title: p.name, sub: p.area, pins, tone: p.kind === 'ValueCreating' ? 'flow' : p.kind === 'Management' ? 'party' : 'handover' };
}

function externals(nodes: Node[], edges: Edge[], leftX: number, rightX: number, top: number, place: (side: 'left' | 'right', name: string) => number | null) {
  const left = new Map<string, Node>(), right = new Map<string, Node>();
  let ly = top, ry = top;
  for (const f of flows) {
    const who = f.party ?? f.vendor; if (!who) continue;
    const type = f.party ? 'party' : 'vendor';
    if (f.direction === 'Input') {
      if (!left.has(who)) { const y = place('left', f.process) ?? ly; left.set(who, { id: `src:${who}`, x: leftX, y: Math.max(y, ly), w: 170, h: 46, kind: f.party ? 'Interested party' : 'Vendor', title: who, sub: f.party ? 'Interested party' : 'Vendor', pins: [{ id: 'o', label: '', side: 'right', at: 30, type }], shape: 'chip', tone: type }); ly = left.get(who)!.y + 62; }
      edges.push({ id: `f:${f.process}:${f.subject}`, from: [`src:${who}`, 'o'], to: [f.process, `in:${f.subject}`], type, label: f.subject });
    } else if (!f.counterpart) {
      if (!right.has(who)) { const y = place('right', f.process) ?? ry; right.set(who, { id: `snk:${who}`, x: rightX, y: Math.max(y, ry), w: 170, h: 46, kind: f.party ? 'Interested party' : 'Vendor', title: who, sub: f.party ? 'Interested party' : 'Vendor', pins: [{ id: 'i', label: '', side: 'left', at: 30, type }], shape: 'chip', tone: type }); ry = right.get(who)!.y + 62; }
      edges.push({ id: `f:${f.process}:${f.subject}`, from: [f.process, `out:${f.subject}`], to: [`snk:${who}`, 'i'], type, label: f.subject });
    }
  }
  nodes.push(...left.values(), ...right.values());
}

function handovers(edges: Edge[], selected: string) {
  for (const f of flows.filter((x) => x.counterpart)) {
    const back = flows.find((g) => g.process === f.counterpart && g.direction === (f.direction === 'Output' ? 'Input' : 'Output') && g.counterpart === f.process && g.subject.toLowerCase() === f.subject.toLowerCase());
    const [a, b] = f.direction === 'Output' ? [f.process, f.counterpart!] : [f.counterpart!, f.process];
    edges.push({ id: `f:${f.process}:${f.subject}`, from: [a, f.direction === 'Output' ? `out:${f.subject}` : 'hands'], to: [b, back ? `in:${f.subject}` : 'takes'], type: 'flow', label: f.subject, dashed: !back, selected: f.subject === selected, sub: back ? undefined : `recorded by ${f.process} only` });
  }
  for (const [a, b] of deliveries) {
    if (flowOf(a, b) || flows.some((f) => f.process === a && f.counterpart === b)) continue;
    edges.push({ id: `d:${a}>${b}`, from: [a, 'hands'], to: [b, 'takes'], type: 'handover', width: 1.1 });
  }
}

const tourPlans = {
  title: 'Tour plans', kind: 'Flow · delivers',
  rows: [['From', 'Dispatch'], ['To', 'Regional distribution'], ['Data carried', 'Orders and tours'], ['Through', 'TMS core, Driver app backend'], ['Recorded', 'on Dispatch’s side only: Regional distribution records no matching “Receives”'], ['State', 'Active']] as [string, string][],
  links: ['Open the flow', 'Open Dispatch', 'Open Regional distribution'],
};
const legend: Scene['legend'] = [['flow', 'flow between processes'], ['flow', 'recorded on one side only', 'dash'], ['party', 'flow with an interested party'], ['vendor', 'flow with a vendor'], ['handover', 'hands over (no flow recorded)']];

/** Option A: swimlanes by business area, columns along the handovers, outside parties at the left and right border. */
export function lanes(): Scene {
  const r = ranks();
  const score = (area: string) => { const ps = procs.filter((p) => p.area === area); return ps.some((p) => p.kind === 'ValueCreating') ? 1 : ps.every((p) => p.kind === 'Management') ? 0 : 2; };
  const areas = [...new Set(procs.map((p) => p.area))].sort((a, b) => score(a) - score(b) || Math.min(...procs.filter((p) => p.area === a).map(domainIndex)) - Math.min(...procs.filter((p) => p.area === b).map(domainIndex)));
  const GAP = 90, LANE = 320, colX = (c: number) => LANE + 20 + c * (W + GAP);
  const linked = new Set(deliveries.flat());
  const maxRank = Math.max(...r.values());
  const nodes: Node[] = [], groups: Group[] = [], edges: Edge[] = [];
  let y = 0;
  const laneW = colX(maxRank) + W + 30;
  for (const area of areas) {
    const ps = procs.filter((p) => p.area === area);
    const colY = new Map<number, number>();
    let bottom = y + 12, free = 0;
    for (const p of ps) {
      let c = r.get(p.name)!;
      if (!linked.has(p.name)) { while (colY.has(free)) free++; c = free++; }
      const ny = colY.get(c) ?? y + 12; const n = card(p, colX(c), ny); nodes.push(n); colY.set(c, ny + n.h + 14); bottom = Math.max(bottom, ny + n.h);
    }
    const kind = score(area) === 1 ? 'Core' : score(area) === 0 ? 'Management' : 'Supporting';
    groups.push({ id: `lane:${area}`, x: 210, y, w: laneW - 210, h: bottom - y + 12, title: area, sub: kind, band: true, tone: score(area) === 1 ? 'flow' : score(area) === 0 ? 'party' : 'handover' });
    y = bottom + 12 + 6;
  }
  groups.push({ id: 'outside-l', x: 0, y: 0, w: 200, h: y - 6, title: 'From outside', tone: 'vendor' });
  groups.push({ id: 'outside-r', x: laneW + 10, y: 0, w: 200, h: y - 6, title: 'To outside', tone: 'vendor' });
  const at = (name: string) => nodes.find((n) => n.id === name)?.y ?? null;
  externals(nodes, edges, 15, laneW + 25, 34, (_s, p) => at(p));
  handovers(edges, 'Tour plans');
  // a supporting process hands over to many: its pin says to how many, and its edges are drawn when it is picked
  for (const n of nodes) {
    const p = byName.get(n.id); if (!p || p.kind !== 'Supporting') continue;
    const to = deliveries.filter(([a]) => a === p.name).length; if (!to) continue;
    n.pins.find((q) => q.id === 'hands')!.label = `hands over to ${to} ▸`;
    for (const e of edges) if (e.from[0] === p.name && e.type === 'handover') e.dim = true;
  }
  const kept = edges.filter((e) => !e.dim);
  return { nodes, edges: kept, groups, legend, details: tourPlans, chips: [['Flows', true], ['Handovers', true], ['Supporting handovers', false], ['Outside', true]] };
}

/** Option B: the classic process map. Management on top, one row per business domain with its value-creating processes, supporting at the bottom; customers at both ends. Arrows only between the core processes; what a supporting process delivers is listed on it. */
export function valueChain(): Scene {
  const r = ranks();
  const nodes: Node[] = [], groups: Group[] = [], edges: Edge[] = [];
  const CW = 250, CH = 64, gap = 40, x0 = 250;
  const mgmt = procs.filter((p) => p.kind === 'Management');
  const sup = procs.filter((p) => p.kind === 'Supporting');
  const chevron = (p: Proc, x: number, y: number, w = CW, extra: string[] = []): Node => ({
    id: p.name, x, y, w, h: CH + extra.length * 14, kind: p.area, title: p.name, shape: 'chevron', lines: extra, tone: p.kind === 'ValueCreating' ? 'flow' : p.kind === 'Management' ? 'party' : 'handover',
    pins: [{ id: 'l', label: '', side: 'left', at: 32, type: 'flow', hidden: true }, { id: 'r', label: '', side: 'right', at: 32, type: 'flow', hidden: true }, { id: 't', label: '', side: 'top', at: w / 2, type: 'handover', hidden: true }, { id: 'b', label: '', side: 'bottom', at: w / 2, type: 'handover', hidden: true }],
  });
  groups.push({ id: 'g-m', x: x0 - 20, y: 0, w: 5 * (CW + gap) + 20, h: CH + 50, title: 'Management processes', tone: 'party' });
  mgmt.forEach((p, i) => { const to = deliveries.filter(([a]) => a === p.name).map(([, b]) => b); nodes.push(chevron(p, x0 + i * (CW + gap), 32, CW, to.length ? [`steers → ${to.join(', ')}`.slice(0, 44) + '…'] : [])); });
  let y = CH + 70;
  const coreTop = y;
  for (const d of domainOrder) {
    const ps = procs.filter((p) => p.kind === 'ValueCreating' && domainIndex(p) === domainOrder.indexOf(d));
    const rowsAt = new Map<number, number>();
    let h = 0;
    for (const p of ps) { const c = r.get(p.name)!; const k = rowsAt.get(c) ?? 0; rowsAt.set(c, k + 1); nodes.push(chevron(p, x0 + c * (CW + gap) + (d === 'Transport' ? 0 : 0), y + 34 + k * (CH + 16))); h = Math.max(h, (k + 1) * (CH + 16)); }
    groups.push({ id: `g-${d}`, x: x0 - 20, y, w: 5 * (CW + gap) + 20, h: h + 40, title: `Core · ${d}`, tone: 'flow' });
    y += h + 56;
  }
  const coreBottom = y - 16;
  groups.push({ id: 'g-s', x: x0 - 20, y, w: 5 * (CW + gap) + 20, h: 2 * (CH + 46) + 40, title: 'Supporting processes', tone: 'handover' });
  sup.forEach((p, i) => { const to = deliveries.filter(([a]) => a === p.name).map(([, b]) => b); nodes.push(chevron(p, x0 + (i % 4) * (CW + gap), y + 34 + Math.floor(i / 4) * (CH + 46), CW, to.length ? [`→ ${to.join(', ')}`.slice(0, 44) + (to.join(', ').length > 42 ? '…' : '')] : [])); });
  const cust = (id: string, x: number, title: string, lines: string[], side: 'left' | 'right'): Node => ({ id, x, y: coreTop, w: 190, h: coreBottom - coreTop, kind: 'Interested parties', title, lines, shape: 'chevron', tone: 'party', pins: [{ id: 'p', label: '', side, at: (coreBottom - coreTop) / 2, type: 'party' }] });
  const ins = [...new Set(flows.filter((f) => f.direction === 'Input' && (f.party || f.vendor)).map((f) => `${f.party ?? f.vendor}: ${f.subject}`))];
  const outs = [...new Set(flows.filter((f) => f.direction === 'Output' && (f.party || f.vendor)).map((f) => `${f.party ?? f.vendor}: ${f.subject}`))];
  nodes.push(cust('cin', 20, 'Requirements and orders', ins, 'right'), cust('cout', x0 + 5 * (CW + gap) + 20, 'Deliveries and records', outs, 'left'));
  const core = new Set(procs.filter((p) => p.kind === 'ValueCreating').map((p) => p.name));
  for (const [a, b] of deliveries) {
    const f = flows.find((x) => x.process === a && x.counterpart === b);
    if (core.has(a) && core.has(b)) edges.push({ id: `${a}>${b}`, from: [a, 'r'], to: [b, 'l'], type: 'flow', route: 'ortho', width: 2.2, label: f?.subject });
  }
  for (const n of nodes) if (core.has(n.id) && !deliveries.some(([, b]) => b === n.id && core.has(deliveries.find(([x]) => x === b)?.[0] ?? ''))) { /* entry points */ }
  edges.push({ id: 'cin>Inbound goods', from: ['cin', 'p'], to: ['Inbound goods', 'l'], type: 'party', route: 'ortho', width: 2.2 });
  edges.push({ id: 'Regional>cout', from: ['Regional distribution', 'r'], to: ['cout', 'p'], type: 'party', route: 'ortho', width: 2.2 });
  return { nodes, edges, groups, legend: [['flow', 'handover between value-creating processes'], ['party', 'customers and partners', 'box']], chips: [['Core', true], ['Management', true], ['Supporting', true]] };
}

/** Option C: one process in focus (Dispatch) as a large blueprint node, what it receives on the left, what it delivers on the right. */
export function focus(name = 'Dispatch'): Scene {
  const p = byName.get(name)!;
  const nodes: Node[] = [], edges: Edge[] = [];
  const center = card(p, 600, 120);
  center.w = 300; center.shape = 'focus'; center.selected = true;
  center.lines = [`Sites: ${seed('DefineProcess').find((x) => x.name === name).sites.join(', ')}`, `Owner: ${seed('DefineProcess').find((x) => x.name === name).owner}`];
  for (const pin of center.pins) pin.at += 30;
  center.h += 30;
  nodes.push(center);
  const left: Node[] = [], right: Node[] = [];
  const chip = (id: string, title: string, kind: string, tone: string, side: 'left' | 'right'): Node => ({ id, x: 0, y: 0, w: 210, h: 46, kind, title, sub: kind, shape: 'chip', tone, pins: [{ id: 'p', label: '', side: side === 'left' ? 'right' : 'left', at: 30, type: tone }] });
  for (const f of flows.filter((x) => x.process === name)) {
    const who = f.party ?? f.vendor ?? f.counterpart!; const tone = f.party ? 'party' : f.vendor ? 'vendor' : 'flow';
    const kind = f.party ? 'Interested party' : f.vendor ? 'Vendor' : 'Process';
    if (f.direction === 'Input') { left.push(chip(`l:${who}`, who, kind, tone, 'left')); edges.push({ id: `fl:${f.subject}`, from: [`l:${who}`, 'p'], to: [name, `in:${f.subject}`], type: tone, label: f.subject, selected: f.subject.startsWith('Vehicle') }); }
    else { right.push(chip(`r:${who}`, who, kind, tone, 'right')); edges.push({ id: `fr:${f.subject}`, from: [name, `out:${f.subject}`], to: [`r:${who}`, 'p'], type: tone, label: f.subject }); }
  }
  for (const [a, b] of deliveries) {
    if (b === name && !left.some((n) => n.id === `l:${a}`)) { left.push(chip(`l:${a}`, a, 'Process', 'handover', 'left')); edges.push({ id: `dl:${a}`, from: [`l:${a}`, 'p'], to: [name, 'takes'], type: 'handover' }); }
    if (a === name && !right.some((n) => n.title === b)) { right.push(chip(`r:${b}`, b, 'Process', 'handover', 'right')); edges.push({ id: `dr:${b}`, from: [name, 'hands'], to: [`r:${b}`, 'p'], type: 'handover' }); }
  }
  left.forEach((n, i) => { n.x = 80; n.y = 40 + i * 74; });
  right.forEach((n, i) => { n.x = 1150; n.y = 40 + i * 74; });
  nodes.push(...left, ...right);
  return {
    nodes, edges, groups: [], legend,
    details: { title: 'Vehicle positions and driving times', kind: 'Flow · receives', rows: [['From', 'Webfleet (vendor)'], ['To', 'Dispatch'], ['Data carried', 'Positions and driving times'], ['Through', 'Telematics portal'], ['State', 'Active']], links: ['Open the flow', 'Open Webfleet', 'Open Telematics portal'] },
    search: 'Dispatch', chips: [['Receives', true], ['Delivers', true], ['2 steps', false]],
  };
}
