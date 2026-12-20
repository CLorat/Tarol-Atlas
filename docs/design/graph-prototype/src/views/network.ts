// View 2, the network topology: network links from a port of network equipment to a port of another end (D-96), WAN links
// (D-102) and VPNs (D-101) at the gateway. Ports are the pins.
import { seed, one } from '../seed';
import type { Scene, Node, Edge, Group, Pin, Side } from '../scene';

interface Link { name: string; fromEquipment: string; fromPort?: string; toEquipment?: string; toHost?: string; toDevice?: string; toPort?: string; speed?: string; mode: string; segments: string[]; purpose: string }
const links: Link[] = seed('ConnectLink');
const vlan = new Map<string, number | undefined>(seed('AddSegment').map((s) => [s.name, s.vlan]));
const speed = (s?: string) => (s ? s.replace('Gbit', '').replace('Mbit', '') + (s.startsWith('Gbit') ? ' Gbit/s' : ' Mbit/s') : '');
const vlans = (l: Link) => l.segments.map((s) => `${s} (${vlan.get(s) ?? '–'})`);
const other = (l: Link) => l.toEquipment ?? l.toHost ?? l.toDevice!;
const kindOf = (name: string): string => one('AddEquipment', 'name', name)?.kind ?? (one('AddHost', 'name', name) ? 'Host' : 'Device');
const modelOf = (name: string): string => { const e = one('AddEquipment', 'name', name) ?? one('AddHost', 'name', name); return e?.model ?? e?.operatingSystem ?? ''; };
const spaceOf = (name: string): string => (one('AddEquipment', 'name', name) ?? one('AddHost', 'name', name))?.space ?? '';
const kindLabel: Record<string, string> = { Firewall: 'Firewall', Switch: 'Switch', Router: 'Router', Ups: 'UPS', Pdu: 'PDU', Host: 'Server', SanSwitch: 'SAN switch', SanStorage: 'SAN storage' };
const wans = seed('AddWanLink').filter((w) => seed('TerminateWanLink').some((t) => t.wanLink === w.name));
const endsAt = (w: any) => seed('TerminateWanLink').find((t) => t.wanLink === w.name)!.router;
const vpns = seed('AddVpn');
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Tiers from the links: firewalls and routers on top, then down each uplink and edge link; peers share a tier. */
function tiers(): Map<string, number> {
  const t = new Map<string, number>();
  for (const l of links) for (const n of [l.fromEquipment, other(l)]) if (['Firewall', 'Router'].includes(kindOf(n))) t.set(n, 1);
  for (let i = 0; i < 6; i++) for (const l of links) {
    const a = l.fromEquipment, b = other(l);
    if (l.purpose === 'Uplink' && t.has(b)) t.set(a, Math.max(t.get(a) ?? 0, t.get(b)! + 1));
    if (l.purpose === 'Edge' && t.has(a)) t.set(b, Math.max(t.get(b) ?? 0, t.get(a)! + 1));
    if (l.purpose === 'Peer') { const v = t.get(a) ?? t.get(b); if (v) { t.set(a, v); t.set(b, v); } }
  }
  return t;
}

const sel = 'C-HAM-011';
const details = (l: Link) => ({ title: `${l.name}: ${l.fromEquipment} ${l.fromPort} → ${other(l)} ${l.toPort}`, kind: `Network link · ${l.purpose.toLowerCase()}`,
  rows: [['Speed', speed(l.speed)], ['Mode', l.mode], ['VLANs', vlans(l).join(', ')], ['Purpose', l.purpose], ['Redundant', 'C-HAM-012 (ham-core-sw-02 → port2) carries the same'], ['State', 'Connected']] as [string, string][],
  links: ['Open the link', `Open ${l.fromEquipment}`, `Open ${other(l)}`] });
const legend: Scene['legend'] = [['trunk', 'trunk (tagged VLANs)'], ['access', 'access (one VLAN)'], ['wan', 'WAN link'], ['vpn', 'VPN', 'dash']];

/** Option A: tiers top-down (outside → firewall → core → servers), each device a faceplate with its ports on the edge they face. */
export function tiered(): Scene {
  const t = tiers();
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const devs = [...t.keys()];
  const byTier = (n: number) => devs.filter((d) => t.get(d) === n).sort(natural);
  const maxT = Math.max(...t.values());
  const PW = 74;
  // ports per device and side
  const ports = new Map<string, { up: string[]; down: string[]; left: string[]; right: string[] }>();
  const add = (d: string, side: 'up' | 'down' | 'left' | 'right', p: string) => { const s = ports.get(d) ?? { up: [], down: [], left: [], right: [] }; if (!s[side].includes(p)) s[side].push(p); ports.set(d, s); };
  for (const l of links) {
    const a = l.fromEquipment, b = other(l), ta = t.get(a)!, tb = t.get(b)!;
    if (ta === tb) { const left = natural(a, b) < 0; add(a, left ? 'right' : 'left', l.fromPort!); add(b, left ? 'left' : 'right', l.toPort!); }
    else if (ta > tb) { add(a, 'up', l.fromPort!); add(b, 'down', l.toPort!); } else { add(a, 'down', l.fromPort!); add(b, 'up', l.toPort!); }
  }
  for (const w of wans) add(endsAt(w), 'up', `wan · ${w.name}`);
  for (const v of vpns) add(v.gateway, 'up', `vpn · ${v.name}`);
  const widthOf = (d: string) => { const p = ports.get(d)!; return Math.max(200, Math.max(p.up.length, p.down.length) * PW + 40); };
  let y = 0;
  // outside row
  const outside: Node[] = [];
  for (const w of wans) outside.push({ id: `wan:${w.name}`, x: 0, y: 0, w: 175, h: 62, kind: `WAN · ${w.kind}`, title: w.provider, sub: `${w.name} · ${w.bandwidth} Mbit/s`, shape: 'chip', tone: 'wan', pins: [{ id: 'p', label: '', side: 'bottom', at: 87, type: 'wan' }] });
  for (const v of vpns) outside.push({ id: `vpn:${v.name}`, x: 0, y: 0, w: 175, h: 62, kind: v.kind === 'SiteToSite' ? 'VPN · site to site' : 'VPN · remote access', title: v.peerVendor ?? (v.roles.length ? v.roles.join(', ') : 'any user'), sub: `${v.name}${v.mfa ? ' · 2FA' : ''} · ${v.segments.join(', ')}`, shape: 'chip', tone: 'vpn', pins: [{ id: 'p', label: '', side: 'bottom', at: 87, type: 'vpn' }] });
  const rowW = (ns: { w: number }[], gap: number) => ns.reduce((s, n) => s + n.w, 0) + gap * (ns.length - 1);
  const totalW = 1500;
  outside.forEach((n, i) => { n.x = (totalW - rowW(outside, 30)) / 2 + outside.slice(0, i).reduce((s, m) => s + m.w + 30, 0); n.y = 34; });
  nodes.push(...outside);
  groups.push({ id: 'g-out', x: 0, y: 0, w: totalW, h: 120, title: 'Outside: WAN and VPN', tone: 'wan' });
  y = 170;
  const siteTop = y - 10;
  const tierName = ['', 'Edge', 'Core', 'Servers and equipment', 'Access'];
  for (let k = 1; k <= maxT; k++) {
    const ds = byTier(k);
    const ws = ds.map(widthOf);
    const gap = 80, rw = ws.reduce((a, b) => a + b, 0) + gap * (ds.length - 1);
    let x = (totalW - rw) / 2;
    ds.forEach((d, i) => {
      const p = ports.get(d)!; const w = ws[i]!;
      const pins: Pin[] = [];
      const place = (list: string[], side: Side) => list.sort(natural).forEach((q, j) => pins.push({ id: q, label: q.startsWith('wan ·') || q.startsWith('vpn ·') ? '' : q, side, at: side === 'left' || side === 'right' ? 62 + j * 18 : (w - (list.length - 1) * PW) / 2 + j * PW, type: q.startsWith('wan') ? 'wan' : q.startsWith('vpn') ? 'vpn' : 'trunk' }));
      place(p.up, 'top'); place(p.down, 'bottom'); place(p.left, 'left'); place(p.right, 'right');
      nodes.push({ id: d, x, y, w, h: 82, inset: p.up.length ? [12, 12, 22] : undefined, kind: kindLabel[kindOf(d)] ?? kindOf(d), title: d, sub: `${modelOf(d)} · ${spaceOf(d).split('/')[1] ?? ''}`, shape: 'faceplate', tone: kindOf(d) === 'Firewall' ? 'norule' : kindOf(d) === 'Host' ? 'compute' : 'network', pins });
      x += w + gap;
    });
    y += 82 + 120;
    void tierName;
  }
  groups.push({ id: 'g-site', x: 0, y: siteTop, w: totalW, h: y - siteTop - 80, title: 'Site HAM · server room', sub: 'Rack A01, Rack A02', tone: 'network' });
  const pairIdx = new Map<string, number>();
  const lx = (l: Link) => nodes.find((n) => n.id === l.fromEquipment)!.x + nodes.find((n) => n.id === l.fromEquipment)!.pins.findIndex((p) => p.id === l.fromPort) * 10;
  const ordered = [...links].sort((a, b) => lx(a) - lx(b));
  for (const l of ordered) { const key = `${Math.min(t.get(l.fromEquipment)!, t.get(other(l))!)}`; pairIdx.set(l.name, (pairIdx.get(key + ':n') ?? 0)); pairIdx.set(key + ':n', (pairIdx.get(key + ':n') ?? 0) + 1); }
  for (const l of links) {
    const a = l.fromEquipment, b = other(l), ta = t.get(a)!, tb = t.get(b)!;
    const nIn = pairIdx.get(`${Math.min(ta, tb)}:n`)!; const labelAt = nIn > 1 ? 0.25 + 0.5 * (pairIdx.get(l.name)! / (nIn - 1)) : 0.5;
    const [f, g] = ta <= tb ? [[a, l.fromPort!], [b, l.toPort!]] : [[b, l.toPort!], [a, l.fromPort!]];
    edges.push({ id: l.name, from: f as [string, string], to: g as [string, string], type: l.mode === 'Trunk' ? 'trunk' : 'access', route: ta === tb ? 'straight' : 'ortho', width: l.mode === 'Trunk' ? 2.4 : 1.4, label: speed(l.speed), sub: l.mode === 'Trunk' ? `trunk · ${l.segments.length} VLANs` : `access · ${vlans(l)[0]}`, selected: l.name === sel, labelAt: ta === tb ? 0.5 : labelAt });
  }
  for (const w of wans) edges.push({ id: `w:${w.name}`, from: [`wan:${w.name}`, 'p'], to: [endsAt(w), `wan · ${w.name}`], type: 'wan', route: 'ortho', label: `${w.bandwidth} Mbit/s`, dashed: w.kind === 'Mobile' });
  for (const v of vpns) edges.push({ id: `v:${v.name}`, from: [`vpn:${v.name}`, 'p'], to: [v.gateway, `vpn · ${v.name}`], type: 'vpn', route: 'ortho', dashed: true });
  return { nodes, edges, groups, legend, details: details(links.find((l) => l.name === sel)!), chips: [['Site HAM', true], ['VLAN: all', true], ['Show power', false]] };
}

/** Option B: the racks as they stand, each unit with its ports, network cables and power feeds between them. */
export function racks(): Scene {
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const order = ['Firewall', 'Router', 'Switch', 'SanSwitch', 'Host', 'SanStorage', 'Pdu', 'Ups'];
  const inRack = (r: string) => [...seed('AddEquipment'), ...seed('AddHost')].filter((e) => e.space === r).map((e) => e.name as string)
    .sort((a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b)) || natural(a, b));
  const racksAt = ['HAM/Rack A01', 'HAM/Rack A02'];
  const UW = 360, UH = 46, RX = [160, 900];
  const deps = [...seed('AssignEquipmentDependencies').map((d) => [d.equipment, d.dependsOn] as [string, string[]]), ...seed('AssignHostDependencies').map((d) => [d.host, d.dependsOn] as [string, string[]])];
  const power = (n: string) => (deps.find(([x]) => x === n)?.[1] ?? []).filter((d) => ['Pdu', 'Ups'].includes(kindOf(d)));
  const rackOf = new Map<string, number>();
  racksAt.forEach((r, i) => inRack(r).forEach((n) => rackOf.set(n, i)));
  const pins = new Map<string, Pin[]>();
  const pin = (n: string, id: string, label: string, inner: boolean, type: string) => {
    const i = rackOf.get(n)!; const side: Side = (i === 0) === inner ? 'right' : 'left';
    const ps = pins.get(n) ?? []; if (!ps.some((p) => p.id === id)) ps.push({ id, label, side, at: 0, type }); pins.set(n, ps);
  };
  for (const l of links) { const a = l.fromEquipment, b = other(l); const cross = rackOf.get(a) !== rackOf.get(b); pin(a, l.fromPort!, l.fromPort!, cross, l.mode === 'Trunk' ? 'trunk' : 'access'); pin(b, l.toPort!, l.toPort!, cross, l.mode === 'Trunk' ? 'trunk' : 'access'); }
  for (const [n] of deps) for (const p of power(n)) { const cross = rackOf.get(n) !== rackOf.get(p); pin(n, `psu:${p}`, kindOf(n) === 'Pdu' ? 'in' : `PSU ${p.endsWith('b') ? 'B' : 'A'}`, cross, 'power'); pin(p, `out:${n}`, '', cross, 'power'); }
  racksAt.forEach((r, i) => {
    let y = 70;
    for (const n of inRack(r)) {
      const ps = pins.get(n) ?? [];
      const h = Math.max(UH, 30 + Math.max(ps.filter((p) => p.side === 'left').length, ps.filter((p) => p.side === 'right').length) * 15);
      for (const s of ['left', 'right'] as Side[]) ps.filter((p) => p.side === s).sort((a, b) => (a.type === 'power' ? 1 : 0) - (b.type === 'power' ? 1 : 0) || natural(a.id, b.id)).forEach((p, j) => (p.at = 12 + j * 15));
      nodes.push({ id: n, x: RX[i]!, y, w: UW, h, inset: [ps.some((p) => p.side === 'left' && p.label) ? 74 : 10, ps.some((p) => p.side === 'right' && p.label) ? 74 : 10], kind: kindLabel[kindOf(n)] ?? kindOf(n), title: n, sub: modelOf(n), shape: 'unit', tone: kindOf(n) === 'Firewall' ? 'norule' : ['Pdu', 'Ups'].includes(kindOf(n)) ? 'power' : kindOf(n) === 'Host' ? 'compute' : kindOf(n).startsWith('San') ? 'storage' : 'network', pins: ps });
      y += h + 6;
    }
    groups.push({ id: r, x: RX[i]! - 40, y: 0, w: UW + 80, h: y + 30, title: r.split('/')[1]!, sub: 'HAM · Server room', tone: '#334155' });
  });
  for (const l of links) edges.push({ id: l.name, from: [l.fromEquipment, l.fromPort!], to: [other(l), l.toPort!], type: l.mode === 'Trunk' ? 'trunk' : 'access', width: l.mode === 'Trunk' ? 2.2 : 1.4, label: rackOf.get(l.fromEquipment) !== rackOf.get(other(l)) ? `${l.name} · ${speed(l.speed)}` : undefined, selected: l.name === sel });
  for (const [n] of deps) for (const p of power(n)) edges.push({ id: `pw:${n}:${p}`, from: [p, `out:${n}`], to: [n, `psu:${p}`], type: 'power', width: 1.2, dashed: true });
  return { nodes, edges, groups, legend: [['trunk', 'trunk'], ['access', 'access'], ['power', 'power feed', 'dash']], details: details(links.find((l) => l.name === sel)!), chips: [['Network cables', true], ['Power', true], ['Rack A01', true], ['Rack A02', true]] };
}

/** Option C: left to right like a blueprint, ports as pins on both sides; one VLAN picked lights up the links that carry it. */
export function vlanFlow(pick = 'HAM-SRV'): Scene {
  const t = tiers();
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [];
  const devs = [...t.keys()];
  const ports = new Map<string, { l: string[]; r: string[] }>();
  const add = (d: string, side: 'l' | 'r', p: string) => { const s = ports.get(d) ?? { l: [], r: [] }; if (!s[side].includes(p)) s[side].push(p); ports.set(d, s); };
  for (const l of links) { const a = l.fromEquipment, b = other(l); const [up, dn, pu, pd] = t.get(a)! <= t.get(b)! ? [a, b, l.fromPort!, l.toPort!] : [b, a, l.toPort!, l.fromPort!]; if (t.get(a) === t.get(b)) { add(a, 'r', l.fromPort!); add(b, 'r', l.toPort!); } else { add(up, 'r', pu); add(dn, 'l', pd); } }
  for (const w of wans) add(endsAt(w), 'l', `wan · ${w.name}`);
  const colX = (k: number) => 280 + (k - 1) * 400;
  const colY = new Map<number, number>();
  for (const d of devs.sort(natural)) {
    const k = t.get(d)!; const p = ports.get(d)!;
    const rows = Math.max(p.l.length, p.r.length);
    const y = colY.get(k) ?? 20; const H0 = 70; const h = H0 + rows * 17;
    const pins: Pin[] = [...p.l.sort(natural).map((q, j) => ({ id: q, label: q.replace('wan · ', ''), side: 'left' as Side, at: H0 + j * 17, type: q.startsWith('wan') ? 'wan' : 'trunk' })), ...p.r.sort(natural).map((q, j) => ({ id: q, label: q, side: 'right' as Side, at: H0 + j * 17, type: 'trunk' }))];
    const carries = links.some((l) => (l.fromEquipment === d || other(l) === d) && l.segments.includes(pick));
    nodes.push({ id: d, x: colX(k), y, w: 230, h, kind: kindLabel[kindOf(d)] ?? kindOf(d), title: d, sub: modelOf(d), tone: kindOf(d) === 'Firewall' ? 'norule' : kindOf(d) === 'Host' ? 'compute' : 'network', pins, dim: !carries, badges: one('AssignEquipmentSegments', 'equipment', d)?.segments.includes(pick) || one('AssignHostSegments', 'host', d)?.segments.includes(pick) ? [`in ${pick}`] : [] });
    colY.set(k, y + h + 40);
  }
  wans.forEach((w, i) => nodes.push({ id: `wan:${w.name}`, x: 0, y: 20 + i * 80, w: 190, h: 56, kind: `WAN · ${w.kind}`, title: w.provider, sub: `${w.bandwidth} Mbit/s`, shape: 'chip', tone: 'wan', pins: [{ id: 'p', label: '', side: 'right', at: 28, type: 'wan' }] }));
  for (const l of links) {
    const a = l.fromEquipment, b = other(l); const on = l.segments.includes(pick);
    const [f, g] = t.get(a)! <= t.get(b)! ? [[a, l.fromPort!], [b, l.toPort!]] : [[b, l.toPort!], [a, l.fromPort!]];
    edges.push({ id: l.name, from: f as [string, string], to: g as [string, string], type: l.mode === 'Trunk' ? 'trunk' : 'access', width: on ? 2.6 : 1.2, dim: !on, label: on ? speed(l.speed) : undefined });
  }
  for (const w of wans) edges.push({ id: `w:${w.name}`, from: [`wan:${w.name}`, 'p'], to: [endsAt(w), `wan · ${w.name}`], type: 'wan', dim: true });
  groups.push({ id: 'g', x: colX(1) - 30, y: -20, w: 3 * 400 + 30, h: Math.max(...colY.values()) + 10, title: 'Site HAM', tone: 'network' });
  return { nodes, edges, groups, legend: [['trunk', `carries ${pick} (VLAN ${vlan.get(pick)}), tagged on every trunk`], ['#cbd5e1', 'does not carry it']], search: pick, chips: [['MGMT 10', false], ['SRV 20', true], ['DMZ 30', false], ['OFFICE 50', false], ['GUEST 90', false]] };
}
