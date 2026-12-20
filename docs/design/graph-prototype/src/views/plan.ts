// View 5, the network plan (D-99): each automatic interface is a flow from the zones of its source to the zones of its
// target; the firewall rules (D-100) cover a crossing or not.
import { seed } from '../seed';
import type { Scene, Node, Edge, Group } from '../scene';

const ifaces = seed('AddInterface').filter((i) => !i.kind || i.kind === 'Automatic');
const segs = seed('AddSegment');
const zoneOfSeg = new Map<string, string>(segs.map((s) => [s.name, s.zone]));
const trustRank: Record<string, number> = { Untrusted: 1, Low: 2, Medium: 3, High: 4, VeryHigh: 5 };
export const zones: { name: string; trust: string; rank: number }[] = [{ name: 'Outside', trust: 'outside', rank: 0 }, ...seed('DefineNetworkZone').map((z) => ({ name: z.name, trust: z.trust, rank: trustRank[z.trust]! }))].sort((a, b) => b.rank - a.rank);
const hostSegs = new Map<string, string[]>([...seed('AssignHostSegments').map((h) => [h.host, h.segments] as [string, string[]])]);
const devSegs = new Map<string, string[]>(seed('AssignDeviceSegments').map((d) => [d.device, d.segments]));
const compHosts = new Map<string, string[]>([...seed('AssignApplicationHosts').map((a) => [a.application, a.hosts] as [string, string[]]), ...seed('AssignDataStoreHosts').map((d) => [d.dataStore, d.hosts] as [string, string[]])]);
const segsOf = (end: { device?: string; app?: string; store?: string; ext?: string }): string[] => {
  if (end.ext) return ['outside'];
  if (end.device) return devSegs.get(end.device) ?? [];
  return (compHosts.get(end.app ?? end.store!) ?? []).flatMap((h) => hostSegs.get(h) ?? []);
};
const rules = seed('RecordFirewallRule');
const matches = (scope: string, zone: string | undefined, seg: string | undefined, z: string, s: string) => scope === 'Any' || (scope === 'Outside' && z === 'Outside') || (scope === 'InZone' && zone === z) || (scope === 'InSegment' && seg === s);

export interface PlanFlow { name: string; fromSeg: string; toSeg: string; fromZone: string; toZone: string; ports: string; protocol: string; rule: string | null; from: string; to: string }
export const flows: PlanFlow[] = [];
for (const i of ifaces) {
  const from = segsOf({ device: i.fromDevice, app: i.fromApplication, store: i.fromDataStore, ext: i.fromExternal });
  const to = segsOf({ device: i.toDevice, app: i.toApplication, store: i.toDataStore, ext: i.toExternal });
  for (const fs of from) for (const ts of to) {
    const fz = fs === 'outside' ? 'Outside' : zoneOfSeg.get(fs)!, tz = ts === 'outside' ? 'Outside' : zoneOfSeg.get(ts)!;
    const rule = fz === tz ? null : rules.find((r) => r.action === 'Allow' && matches(r.sourceScope, r.sourceZone, r.sourceSegment, fz, fs) && matches(r.destinationScope, r.destinationZone, r.destinationSegment, tz, ts) && (!r.ports || !i.ports || r.ports === i.ports));
    flows.push({ name: i.name, fromSeg: fs, toSeg: ts, fromZone: fz, toZone: tz, ports: i.ports ?? '', protocol: i.protocol ?? '', rule: rule?.name ?? null, from: i.fromDevice ?? i.fromApplication ?? i.fromDataStore ?? i.fromExternal, to: i.toDevice ?? i.toApplication ?? i.toDataStore ?? i.toExternal });
  }
}
export const segments = segs;

/** Option B: zones as columns from Outside (left) to very high trust (right); each segment lists what is in it, and every flow that crosses zones goes from the pin of its source to the pin of its target. */
export function containers(): Scene {
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const order = [...zones].sort((a, b) => a.rank - b.rank);
  const rankOf = (z: string) => zones.find((x) => x.name === z)!.rank;
  const cross = flows.filter((f) => f.fromZone !== f.toZone).filter((f, i, xs) => xs.findIndex((g) => g.name === f.name && g.fromSeg === f.fromSeg && g.toSeg === f.toSeg) === i);
  const appsOn = (h: string) => [...compHosts].filter(([, hs]) => hs.includes(h)).map(([c]) => c);
  const lines = (seg: string): string[] => seg === 'outside' ? [...new Set(seed('AddInterface').flatMap((i) => [i.fromExternal, i.toExternal]).filter(Boolean))] as string[]
    : [...[...hostSegs].filter(([, ss]) => ss.includes(seg)).map(([h]) => { const a = appsOn(h); return a.length ? `${h} · ${a.join(', ')}` : h; }), ...[...devSegs].filter(([, ss]) => ss.includes(seg)).map(([d]) => d)];
  const busy = (z: string) => cross.some((f) => f.fromZone === z || f.toZone === z);
  let x = 0;
  order.forEach((z) => {
    const open = busy(z.name); const ZW = open ? 270 : 130, gap = open ? 80 : 24;
    const ss = z.name === 'Outside' ? [{ name: 'outside', vlan: undefined, subnet: 'external parties' }] : segs.filter((s) => s.zone === z.name);
    let y = 54;
    for (const s of ss) {
      const ls = open ? lines(s.name).map((l) => (l.length > 40 ? l.slice(0, 39) + '…' : l)) : [];
      const outs = cross.filter((f) => f.fromSeg === s.name), ins = cross.filter((f) => f.toSeg === s.name);
      const top = 44 + ls.length * 14 + 6;
      const pins = [
        ...ins.map((f, j) => ({ id: `in:${f.name}<${f.fromSeg}`, label: f.to, side: (rankOf(f.fromZone) < rankOf(f.toZone) ? 'left' : 'right') as 'left' | 'right', at: top + j * 17 + 8, type: f.rule ? 'covered' : 'norule' })),
        ...outs.map((f, j) => ({ id: `out:${f.name}>${f.toSeg}`, label: f.from, side: (rankOf(f.fromZone) < rankOf(f.toZone) ? 'right' : 'left') as 'left' | 'right', at: top + (ins.length + j) * 17 + 8, type: f.rule ? 'covered' : 'norule' })),
      ];
      const h = top + (ins.length + outs.length) * 17 + 8;
      nodes.push({ id: s.name, x: x + 12, y, w: ZW - 24, h: open ? h : 52, kind: s.name === 'outside' ? 'Outside' : open ? `Segment${s.vlan ? ' · VLAN ' + s.vlan : ''} · ${s.subnet}` : `VLAN ${s.vlan ?? '–'}`, title: s.name === 'outside' ? 'External systems' : s.name, lines: ls, tone: '#334155', pins });
      y += h + 20;
    }
    groups.push({ id: z.name, x, y: 0, w: ZW, h: Math.max(y, 200), title: open ? z.name : `${z.name} ▸`, sub: open ? (z.name === 'Outside' ? 'external' : `trust: ${z.trust.replace('VeryHigh', 'very high').toLowerCase()}`) : 'no crossing', tone: ['#64748b', '#dc2626', '#ea580c', '#ca8a04', '#2563eb', '#1e3a8a'][z.rank] });
    x += ZW + gap;
  });
  for (const f of cross) edges.push({ id: `${f.name}|${f.fromSeg}|${f.toSeg}`, from: [f.fromSeg, `out:${f.name}>${f.toSeg}`], to: [f.toSeg, `in:${f.name}<${f.fromSeg}`], type: f.rule ? 'covered' : 'norule', width: rankOf(f.fromZone) < rankOf(f.toZone) ? 2.4 : 1.4, dashed: !f.rule, label: f.ports || f.protocol, sub: f.rule ?? 'no rule', selected: !f.rule && f.toSeg === 'HAM-MGMT' });
  const u = cross.find((f) => !f.rule && f.toSeg === 'HAM-MGMT') ?? cross.find((f) => !f.rule);
  return { nodes, edges, groups, legend: [['covered', 'allowed by a rule (its name under the ports)'], ['norule', 'no rule', 'dash'], ['#334155', 'thicker: into higher trust']],
    details: u ? { title: `${u.name}: no rule`, kind: 'Required flow · crosses zones', rows: [['From', `${u.from} · ${u.fromSeg} (${u.fromZone})`], ['To', `${u.to} · ${u.toSeg} (${u.toZone})`], ['Ports', `${u.protocol} · ${u.ports}`], ['Rules', 'none on ham-fw-01 allows it'], ['Direction', 'into higher trust']], links: ['Open the interface', 'Record a firewall rule'] } : undefined,
    chips: [['Crossing zones', true], ['Within a zone', false], ['No rule only', false]] };
}
