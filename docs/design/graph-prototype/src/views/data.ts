// View 3, application and data flow: interfaces between applications, data stores, devices and external systems (D-27),
// with the data categories they carry.
import { seed } from '../seed';
import type { Scene, Node, Edge, Group, Pin } from '../scene';

interface Iface { name: string; kind?: string; fromDevice?: string; fromApplication?: string; fromDataStore?: string; fromExternal?: string; toDevice?: string; toApplication?: string; toDataStore?: string; toExternal?: string; protocol?: string; ports?: string; purpose: string; data: string[]; owner: string }
const ifaces: Iface[] = seed('AddInterface');
const src = (i: Iface) => i.fromDevice ?? i.fromApplication ?? i.fromDataStore ?? `ext:${i.fromExternal}`;
const dst = (i: Iface) => i.toDevice ?? i.toApplication ?? i.toDataStore ?? `ext:${i.toExternal}`;
const comps = new Map<string, { kind: string; system: string }>();
for (const a of seed('AddApplication')) comps.set(a.name, { kind: 'Application', system: a.system });
for (const d of seed('AddDataStore')) comps.set(d.name, { kind: 'Data store', system: d.system });
for (const d of seed('AddDevice')) comps.set(d.name, { kind: `Device · ${d.kind}`, system: d.system });
const parentOf = new Map<string, string>(seed('AddSubsystem').map((s) => [s.name, s.parent]));
const topSystem = (s: string) => parentOf.get(s) ?? s;
const cats = seed('DefineDataCategory');
const personal = new Set(cats.filter((c) => c.personal).map((c) => c.name));
const palette = ['#1d4ed8', '#b45309', '#7c3aed', '#0f766e', '#be185d', '#4d7c0f', '#0369a1', '#a16207'];
const catColor = new Map<string, string>(cats.map((c, i) => [c.name, palette[i % palette.length]!]));
const used = [...new Set(ifaces.flatMap((i) => i.data))];
const manual = (i: Iface) => i.kind && i.kind !== 'Automatic';

function ranks(): Map<string, number> {
  const r = new Map<string, number>();
  const ns = new Set(ifaces.flatMap((i) => [src(i), dst(i)]));
  for (const n of ns) r.set(n, 0);
  for (let k = 0; k < ns.size; k++) for (const i of ifaces) r.set(dst(i), Math.max(r.get(dst(i))!, r.get(src(i))! + 1));
  return r;
}

const W = 230, HEAD = 46, ROW = 17;
function comp(id: string, x: number, y: number): Node {
  const outs = ifaces.filter((i) => src(i) === id), ins = ifaces.filter((i) => dst(i) === id);
  const pins: Pin[] = [];
  let row = 0;
  for (const i of ins) pins.push({ id: `in:${i.name}`, label: manual(i) ? `${i.kind === 'Email' ? 'e-mail' : 'file'} (manual)` : `${i.protocol ?? ''}${i.ports ? ' · ' + i.ports : ''}`.slice(0, 30), side: 'left', at: HEAD + row++ * ROW + 8, type: catColor.get(i.data[0]!)! });
  for (const i of outs) pins.push({ id: `out:${i.name}`, label: i.data.join(', ').slice(0, 30), side: 'right', at: HEAD + row++ * ROW + 8, type: catColor.get(i.data[0]!)! });
  const ext = id.startsWith('ext:');
  const c = comps.get(id);
  return { id, x, y, w: W, h: HEAD + Math.max(1, row) * ROW + 6, kind: ext ? 'External system' : c!.kind, title: ext ? id.slice(4) : id, sub: ext ? 'outside' : c!.system, pins, tone: ext ? 'party' : c!.kind === 'Data store' ? 'storage' : c!.kind === 'Application' ? 'flow' : 'vendor', shape: ext ? 'chip' : 'card' };
}

const driverDetails = { title: 'Driver app to TMS', kind: 'Interface · automatic', rows: [['From', 'Driver app backend (Driver app, part of TMS)'], ['To', 'TMS core'], ['Protocol', 'HTTPS (REST) · 443/tcp'], ['Data', 'Orders and tours, Proof of delivery (personal: customers, drivers)'], ['Purpose', 'Tours to the drivers, scans and delivery back.'], ['Owner', 'Transport'], ['Firewall', 'allowed by “Driver app to TMS” on ham-fw-01']] as [string, string][], links: ['Open the interface', 'Open Driver app backend', 'Open TMS core'] };

/** Option A: left to right along the interfaces, each technical system a frame, pins labelled with the protocol (in) and the data (out). */
export function systems(highlight?: string): Scene {
  const r = ranks();
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const ids = [...r.keys()];
  const sysOf = (id: string) => (id.startsWith('ext:') ? 'Outside' : topSystem(comps.get(id)!.system));
  const order = [...new Set(ids.map(sysOf))].sort((a, b) => (a === 'Outside' ? 1 : b === 'Outside' ? -1 : ids.filter((i) => sysOf(i) === b).length - ids.filter((i) => sysOf(i) === a).length));
  const colX = (c: number) => 40 + c * (W + 120);
  let y = 0;
  const maxR = Math.max(...r.values());
  for (const s of order) {
    const members = ids.filter((i) => sysOf(i) === s);
    const out = s === 'Outside'; if (out) y = 0;
    const colY = new Map<number, number>(); let bottom = y + 40;
    for (const m of members) { const c = out ? maxR + 1 : r.get(m)!; const ny = colY.get(c) ?? y + 40; const n = comp(m, colX(c), ny); if (highlight) n.dim = !ifaces.some((i) => (src(i) === m || dst(i) === m) && i.data.includes(highlight)); nodes.push(n); colY.set(c, ny + n.h + 18); bottom = Math.max(bottom, ny + n.h); }
    const xs = members.map((m) => nodes.find((n) => n.id === m)!.x);
    groups.push({ id: s, x: Math.min(...xs) - 20, y, w: Math.max(...xs) - Math.min(...xs) + W + 40, h: bottom - y + 20, title: s === 'Outside' ? 'Outside the organisation' : `Technical system · ${s}`, tone: s === 'Outside' ? 'party' : 'network' });
    if (!out) y = bottom + 46;
  }
  for (const i of ifaces) {
    const on = !highlight || i.data.includes(highlight);
    edges.push({ id: i.name, from: [src(i), `out:${i.name}`], to: [dst(i), `in:${i.name}`], type: 'flow', color: catColor.get(i.data[0]!), dashed: !!manual(i), label: i.name, sub: highlight && on ? i.data.join(', ') : undefined, selected: !highlight && i.name === 'Driver app to TMS', dim: !on, width: on && highlight ? 2.6 : 1.6 });
  }
  const legend: Scene['legend'] = used.map((c) => [catColor.get(c)!, personal.has(c) ? `${c} (personal)` : c] as [string, string]);
  legend.push(['#64748b', 'manual (file, e-mail)', 'dash']);
  return { nodes, edges, groups, legend, details: highlight ? undefined : driverDetails, search: highlight ? '' : undefined, chips: highlight ? [['Data: ' + highlight, true], ['Personal data only', false]] : [['Applications', true], ['Data stores', true], ['Devices', true], ['Manual', true]] };
}

/** Option B: one lane per data category: where each kind of data goes, from component to component (a component shows in each lane it handles). */
export function lanes(): Scene {
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const r = ranks();
  let y = 0;
  const colX = (c: number) => 250 + c * 310;
  for (const c of used) {
    const its = ifaces.filter((i) => i.data.includes(c));
    const members = [...new Set(its.flatMap((i) => [src(i), dst(i)]))].sort((a, b) => r.get(a)! - r.get(b)!);
    const colY = new Map<number, number>(); let bottom = y + 20;
    for (const m of members) {
      const k = r.get(m)!; const ny = colY.get(k) ?? y + 22; const ext = m.startsWith('ext:');
      nodes.push({ id: `${c}|${m}`, x: colX(k), y: ny, w: 200, h: 40, kind: '', title: ext ? m.slice(4) : m, sub: ext ? 'external' : comps.get(m)!.kind.replace('Device · ', ''), shape: 'station', tone: catColor.get(c), pins: [{ id: 'i', label: '', side: 'left', at: 20, type: catColor.get(c)!, hidden: true }, { id: 'o', label: '', side: 'right', at: 20, type: catColor.get(c)!, hidden: true }] });
      colY.set(k, ny + 52); bottom = Math.max(bottom, ny + 40);
    }
    for (const i of its) edges.push({ id: `${c}|${i.name}`, from: [`${c}|${src(i)}`, 'o'], to: [`${c}|${dst(i)}`, 'i'], type: 'flow', color: catColor.get(c), width: 4, dashed: !!manual(i), label: manual(i) ? `${i.kind === 'Email' ? 'e-mail' : 'file transfer'}` : i.protocol?.replace(/ \(.*\)/, '') });
    const cat = cats.find((x) => x.name === c)!;
    groups.push({ id: c, x: 0, y, w: colX(4) - 20, h: bottom - y + 22, title: c, sub: cat.personal ? `personal data · ${cat.subjects.join(', ')}` : 'no personal data', band: true, tone: catColor.get(c) });
    y = bottom + 22 + 4;
  }
  return { nodes, edges, groups, legend: [['#64748b', 'automatic interface'], ['#64748b', 'manual', 'dash']], chips: [['All data', true], ['Personal data only', false]] };
}
