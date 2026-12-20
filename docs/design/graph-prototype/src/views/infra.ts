// View 4, infrastructure dependency: processes need technical systems (D-21), whose applications and data stores run on
// hosts (D-28), virtual machines on a cluster, cluster members on servers, servers and equipment on equipment (D-74),
// partners named (D-75).
import { seed, one } from '../seed';
import type { Scene, Node, Edge, Group, Pin, Side } from '../scene';

const eq = seed('AddEquipment'), hosts = seed('AddHost');
const nice: Record<string, string> = { Ups: 'UPS', Pdu: 'PDU', Switch: 'Switch', Firewall: 'Firewall', SanStorage: 'SAN storage', SanSwitch: 'SAN switch', Physical: 'Server', Cluster: 'Cluster', Virtual: 'Virtual machine' };
const kindOf = (n: string): string => eq.find((e) => e.name === n)?.kind ?? hosts.find((h) => h.name === n)?.kind ?? '';
const supply = (n: string) => (['Ups', 'Pdu'].includes(kindOf(n)) ? 'power' : kindOf(n).startsWith('San') ? 'storage' : 'network');
const deps: [string, string[]][] = [...seed('AssignEquipmentDependencies').map((d) => [d.equipment, d.dependsOn] as [string, string[]]), ...seed('AssignHostDependencies').map((d) => [d.host, d.dependsOn] as [string, string[]])];
const pairs: [string, string][] = seed('PairEquipment').map((p) => [p.equipment, p.partner]);
const partner = (n: string) => pairs.find((p) => p.includes(n))?.find((x) => x !== n);
const runsOn: [string, string[]][] = [...seed('AssignApplicationHosts').map((a) => [a.application, a.hosts] as [string, string[]]), ...seed('AssignDataStoreHosts').map((d) => [d.dataStore, d.hosts] as [string, string[]])];
const members: [string, string][] = seed('JoinCluster').map((j) => [j.cluster, j.host]);
const vms = hosts.filter((h) => h.runsOn);
const sysOf = new Map<string, string>([...seed('AddApplication').map((a) => [a.name, a.system] as [string, string]), ...seed('AddDataStore').map((d) => [d.name, d.system] as [string, string])]);
const parentOf = new Map<string, string>(seed('AddSubsystem').map((s) => [s.name, s.parent]));
const needs = seed('RecordSystemNeed').filter((n) => n.importance === 'Needed');

/** The rows, top to bottom. */
function rows(): string[][] {
  const comps = runsOn.map(([c]) => c);
  return [systems(), comps, vms.map((h) => h.name), [...new Set(members.map(([c]) => c))], members.map(([, h]) => h),
    eq.filter((e) => !['Ups', 'Pdu'].includes(e.kind)).map((e) => e.name), eq.filter((e) => e.kind === 'Pdu').map((e) => e.name), eq.filter((e) => e.kind === 'Ups').map((e) => e.name)];
}
const top = (s: string) => parentOf.get(s) ?? s;
const systems = () => [...new Set(runsOn.map(([c]) => top(sysOf.get(c)!)))];
const neededBy = (s: string) => needs.filter((n) => n.technicalSystem === s || parentOf.get(n.technicalSystem) === s).map((n) => n.process);
const rowName = ['Technical systems', 'Applications and data stores', 'Virtual machines', 'Cluster', 'Servers', 'Network and storage', 'Power distribution', 'Power supply'];

function edgesAll(): [string, string, string][] { // [dependent, dependency, type]
  const out: [string, string, string][] = [];
  for (const [c] of runsOn) out.push([top(sysOf.get(c)!), c, 'compute']);
  for (const [c, hs] of runsOn) for (const h of hs) out.push([c, h, 'compute']);
  for (const v of vms) out.push([v.name, v.runsOn, 'compute']);
  for (const [c, h] of members) out.push([c, h, 'member']);
  for (const [n, ds] of deps) for (const d of ds) out.push([n, d, supply(d)]);
  return out.filter(([a, b]) => a && b);
}

const legend: Scene['legend'] = [['compute', 'runs on'], ['member', 'cluster member'], ['network', 'network'], ['storage', 'storage'], ['power', 'power'], ['peer', 'redundant pair', 'box']];

/** Option A: layers top-down from the processes to the power supply; pins on the bottom edge typed by what is needed. */
export function layers(): Scene {
  const rs = rows(); const es = edgesAll();
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const NW = 168, gap = 18, RH = 108;
  const width = Math.max(...rs.map((r) => r.length)) * (NW + gap);
  rs.forEach((r, k) => {
    // pairs next to each other
    const ordered = [...r].sort((a, b) => (partner(a) === b ? -1 : 0) || a.localeCompare(b, undefined, { numeric: true }));
    const x0 = 170 + (width - r.length * (NW + gap)) / 2;
    ordered.forEach((n, i) => {
      const downs = [...new Set(es.filter(([a]) => a === n).map(([, , t]) => t))];
      const ups = es.some(([, b]) => b === n);
      const pins: Pin[] = downs.map((t, j) => ({ id: `d:${t}`, label: '', side: 'bottom' as Side, at: NW / 2 + (j - (downs.length - 1) / 2) * 22, type: t }));
      if (ups) pins.push({ id: 'u', label: '', side: 'top', at: NW / 2, type: k === 0 ? 'compute' : supply(n) === 'network' && k >= 5 ? 'network' : k >= 5 ? supply(n) : 'compute' });
      const host = hosts.find((h) => h.name === n); const e = eq.find((x) => x.name === n);
      nodes.push({ id: n, x: x0 + i * (NW + gap), y: k * RH + 30, w: NW, h: 58, kind: k === 0 ? 'Technical system' : k === 1 ? (seed('AddApplication').some((a) => a.name === n) ? 'Application' : 'Data store') : host ? host.kind : e!.kind, title: n, sub: k === 0 ? `needed by ${neededBy(n).length} process${neededBy(n).length === 1 ? '' : 'es'}` : host?.operatingSystem ?? e?.model ?? sysOf.get(n) ?? '', tone: k === 0 ? 'flow' : k <= 4 ? 'compute' : supply(n), pins, shape: 'chip' });
    });
    groups.push({ id: `r${k}`, x: 0, y: k * RH + 14, w: width + 190, h: RH - 18, title: rowName[k]!, band: true, tone: '#94a3b8' });
  });
  for (const [a, b] of pairs) { const na = nodes.find((n) => n.id === a)!, nb = nodes.find((n) => n.id === b)!; groups.push({ id: `pair:${a}`, x: Math.min(na.x, nb.x) - 6, y: na.y - 8, w: Math.abs(na.x - nb.x) + NW + 12, h: 74, title: '', tone: 'peer' }); }
  for (const [a, b, t] of es) edges.push({ id: `${a}>${b}`, from: [a, `d:${t}`], to: [b, 'u'], type: t, route: 'straight', width: t === 'power' ? 1.4 : 1.2, dim: false });
  return { nodes, edges, groups, legend, chips: [['Site HAM', true], ['Systems', true], ['Power', true], ['Network', true], ['Storage', true]] };
}

/** Option B: what stops if one item fails, as a tree to the right: red stops, amber runs on its partner. */
export function impact(failed = 'ham-pdu-a'): Scene {
  const es: [string, string, string][] = [...edgesAll(), ...needs.filter((n) => systems().includes(top(n.technicalSystem))).map((n) => [n.process, top(n.technicalSystem), 'compute'] as [string, string, string])];
  const state = new Map<string, 'down' | 'degraded'>([[failed, 'down']]);
  for (let k = 0; k < 10; k++) for (const [a] of es) {
    const myDeps = es.filter(([x]) => x === a).map(([, b]) => b);
    const lost = myDeps.filter((d) => state.get(d) === 'down');
    if (!lost.length) continue;
    const covered = lost.every((d) => { const p = partner(d); return p && myDeps.includes(p) && state.get(p) !== 'down'; });
    const runsOnHosts = runsOn.find(([c]) => c === a)?.[1];
    const vmCovered = runsOnHosts && runsOnHosts.some((h) => state.get(h) !== 'down');
    const clusterCovered = members.some(([c]) => c === a) && members.filter(([c]) => c === a).some(([, h]) => state.get(h) !== 'down');
    state.set(a, covered || vmCovered || clusterCovered ? 'degraded' : 'down');
  }
  const nodes: Node[] = [], edges: Edge[] = [];
  const depth = new Map<string, number>([[failed, 0]]);
  for (let k = 0; k < 10; k++) for (const [a, b] of es) if (depth.has(b) && state.has(a)) depth.set(a, Math.max(depth.get(a) ?? 0, depth.get(b)! + 1));
  const cols = new Map<number, string[]>();
  for (const [n, d] of depth) (cols.get(d) ?? cols.set(d, []).get(d)!).push(n);
  for (const [d, ns] of cols) ns.sort().forEach((n, i) => {
    const s = state.get(n)!;
    nodes.push({ id: n, x: d * 235, y: i * 56, w: 190, h: 46, kind: s === 'down' ? (n === failed ? 'Fails' : 'Stops') : 'Runs on its partner', title: n, sub: s === 'degraded' ? `without ${es.filter(([a, b]) => a === n && state.get(b) === 'down').map(([, b]) => b).join(', ')}` : nice[kindOf(n)] ?? kindOf(n) ?? '', tone: s === 'down' ? 'norule' : 'vendor', shape: 'chip', selected: n === failed,
      pins: [{ id: 'l', label: '', side: 'left', at: 23, type: 'compute', hidden: true }, { id: 'r', label: '', side: 'right', at: 23, type: 'compute', hidden: true }] });
  });
  for (const [a, b, t] of es) if (depth.has(a) && depth.has(b) && depth.get(a)! > depth.get(b)!) edges.push({ id: `${b}>${a}`, from: [b, 'r'], to: [a, 'l'], type: t, dashed: state.get(a) === 'degraded' });
  const down = [...state.values()].filter((v) => v === 'down').length - 1, deg = [...state.values()].filter((v) => v === 'degraded').length;
  return { nodes, edges, groups: [], legend: [['norule', 'stops', 'box'], ['vendor', 'runs on its partner (no redundancy left)', 'box'], ['power', 'power'], ['network', 'network']],
    details: (() => {
      const stopped = [...state].filter(([n, v]) => v === 'down' && n !== failed).map(([n]) => n);
      const isProc = (n: string) => seed('DefineProcess').some((p) => p.name === n);
      const procs = stopped.filter(isProc), syss = stopped.filter((n) => systems().includes(n));
      const rows: [string, string][] = [['Stops', `${stopped.length - procs.length - syss.length} items of infrastructure and software`], ['Systems', syss.join(', ') || 'none'], ['Processes', procs.length ? `${procs.length}: ${procs.join(', ')}` : 'none']];
      if (deg) rows.splice(1, 0, ['Runs on partner', [...state].filter(([, v]) => v === 'degraded').map(([n]) => n).join(', ')]);
      rows.push(['Partner', partner(failed) ?? 'none: a single point of failure']);
      return { title: `If ${failed} fails`, kind: 'Impact', rows, links: [`Open ${failed}`, 'Pick another item'] };
    })(),
    search: failed, chips: [['ham-ups-01', true], ['ham-pdu-a', false], ['ham-core-sw-01', false], ['ham-san-01', false]] };
}
void one;
