// The network topology as a graph (D-103, graph-views.md §2.2, option A): one site at a time, in tiers from the outside in.
// The WAN links' providers and the VPNs' peers on top, then the firewalls and routers they end at, then down each link: an
// uplink hangs its equipment below what it goes up to, an edge link hangs its other end below, a peer link keeps both on
// one tier. Every device is a faceplate whose ports are its pins, each on the edge it faces: up to what it hangs off, down
// to what hangs off it, sideways to its partner. A link runs from port to port; its speed sits near the lower end, where
// the ports are spaced wide enough that labels of links side by side don't meet (the design's labels overlapped in the
// middle). Pure, so it is tested without a server; which site a device is at comes from its space, as on the page Topology.
import type {
    DevicesRow,
    EquipmentListRow,
    HostsRow,
    LinkSpeed,
    SegmentsRow,
    SitesRow,
    SpacesRow,
    TopologyLinksRow,
    VpnsRow,
    WanLinksRow,
} from './api';
import type { Texts } from './processgraph';
import type { Details, Edge, Group, LegendEntry, Node, Pin, Side, Scene } from './graph/scene';

type Link = Pick<
    TopologyLinksRow,
    | 'id'
    | 'name'
    | 'fromEquipment'
    | 'fromPort'
    | 'toEquipment'
    | 'toHost'
    | 'toDevice'
    | 'toPort'
    | 'speed'
    | 'mode'
    | 'segments'
    | 'purpose'
    | 'redundantWith'
    | 'state'
>;

export interface NetworkGraphInput {
    readonly links: readonly Link[];
    readonly equipment: readonly Pick<EquipmentListRow, 'id' | 'name' | 'kind' | 'model' | 'space' | 'state'>[];
    readonly hosts: readonly Pick<HostsRow, 'id' | 'name' | 'kind' | 'space'>[];
    readonly devices: readonly Pick<DevicesRow, 'id' | 'name' | 'kind' | 'space'>[];
    readonly segments: readonly Pick<SegmentsRow, 'id' | 'name' | 'vlan'>[];
    readonly spaces: readonly Pick<SpacesRow, 'id' | 'name' | 'site'>[];
    readonly sites: readonly Pick<SitesRow, 'id' | 'name'>[];
    readonly wans: readonly Pick<
        WanLinksRow,
        'id' | 'name' | 'site' | 'kind' | 'bandwidth' | 'router' | 'redundantWith' | 'state' | 'providerName'
    >[];
    readonly vpns: readonly Pick<VpnsRow, 'id' | 'name' | 'kind' | 'gateway' | 'mfa' | 'state' | 'peerVendorName'>[];
}

/** An end of a link: a piece of equipment, a host or a device. */
interface Thing {
    readonly id: string;
    readonly name: string;
    readonly kind: string;
    readonly what: 'equipment' | 'host' | 'device';
    readonly model: string | null;
    readonly space: string | null;
}

const otherEnd = (l: Link): string => l.toEquipment ?? l.toHost ?? l.toDevice ?? '';
const natural = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });

function things(input: NetworkGraphInput): Map<string, Thing> {
    const all = new Map<string, Thing>();
    for (const e of input.equipment)
        all.set(e.id, { id: e.id, name: e.name, kind: e.kind, what: 'equipment', model: e.model, space: e.space });
    for (const h of input.hosts)
        all.set(h.id, { id: h.id, name: h.name, kind: h.kind, what: 'host', model: null, space: h.space });
    for (const d of input.devices)
        all.set(d.id, { id: d.id, name: d.name, kind: d.kind, what: 'device', model: null, space: d.space });
    return all;
}

/** The site of a link: where the equipment it starts at stands; null for equipment in no space. */
function siteOf(input: NetworkGraphInput, all: Map<string, Thing>, id: string): string | null {
    const space = all.get(id)?.space ?? null;
    return space === null ? null : (input.spaces.find((s) => s.id === space)?.site ?? null);
}

/** The sites with links, the one with most first: what the page offers to pick from. */
export function sitesWithLinks(input: NetworkGraphInput): { id: string | null; name: string; links: number }[] {
    const all = things(input);
    const count = new Map<string | null, number>();
    for (const l of input.links.filter((x) => x.state === 'Active')) {
        const s = siteOf(input, all, l.fromEquipment);
        count.set(s, (count.get(s) ?? 0) + 1);
    }
    return [...count.entries()]
        .map(([id, links]) => ({
            id,
            name: id === null ? '' : (input.sites.find((s) => s.id === id)?.name ?? id),
            links,
        }))
        .sort((a, b) => b.links - a.links || a.name.localeCompare(b.name));
}

/**
 * Each device's tier: firewalls and routers 1, then along the links, an uplink's equipment one below what it goes up to, an
 * edge link's other end one below its equipment, a peer the tier of its partner. What no link reaches that way sits below
 * all the others.
 */
export function tiers(links: readonly Link[], all: ReadonlyMap<string, Thing>): Map<string, number> {
    const t = new Map<string, number>();
    const ends = new Set(links.flatMap((l) => [l.fromEquipment, otherEnd(l)]));
    for (const id of ends) if (['Firewall', 'Router'].includes(all.get(id)?.kind ?? '')) t.set(id, 1);
    if (t.size === 0) {
        // no firewall or router at this site: start from what nothing hangs off
        for (const id of ends)
            if (!links.some((l) => (l.purpose === 'Uplink' ? l.fromEquipment : otherEnd(l)) === id)) t.set(id, 1);
    }
    for (let changed = true, i = 0; changed && i <= ends.size; i++) {
        changed = false;
        const set = (id: string, v: number): void => {
            if (v > (t.get(id) ?? 0)) {
                t.set(id, v);
                changed = true;
            }
        };
        for (const l of links) {
            const a = l.fromEquipment,
                b = otherEnd(l);
            const ta = t.get(a),
                tb = t.get(b);
            if (l.purpose === 'Uplink' && tb !== undefined) set(a, tb + 1);
            else if (l.purpose === 'Edge' && ta !== undefined) set(b, ta + 1);
            else if (l.purpose === 'Peer') {
                const v = Math.max(ta ?? 0, tb ?? 0);
                if (v > 0) {
                    set(a, v);
                    set(b, v);
                }
            }
        }
    }
    const lowest = Math.max(0, ...t.values()) + 1;
    for (const id of ends) if (!t.has(id)) t.set(id, lowest);
    return t;
}

const speedOf = (t: Texts, s: LinkSpeed | null): string => (s === null ? '' : t(`enum.LinkSpeed.${s}`));
const toneOf = (x: Thing): string =>
    x.kind === 'Firewall'
        ? 'firewall'
        : x.kind === 'Router'
          ? 'router'
          : x.kind === 'Switch'
            ? 'switch'
            : x.what === 'host'
              ? 'server'
              : 'equipment';
const hrefOf = (x: Thing): string =>
    x.what === 'equipment' ? `#/equipment/${x.id}` : x.what === 'host' ? `#/hosts/${x.id}` : `#/devices/${x.id}`;
const kindText = (t: Texts, x: Thing): string =>
    x.what === 'equipment'
        ? t(`enum.EquipmentKind.${x.kind}`)
        : x.what === 'host'
          ? t(`enum.HostKind.${x.kind}`)
          : t(`enum.DeviceKind.${x.kind}`);

export function legend(t: Texts): LegendEntry[] {
    return [
        { type: 'trunk', label: t('graph.net.trunk') },
        { type: 'access', label: t('graph.net.access') },
        { type: 'routed', label: t('graph.net.routed') },
        { type: 'wan', label: t('graph.net.wan') },
        { type: 'vpn', label: t('graph.net.vpn'), dashed: true },
    ];
}

const HEAD = 48,
    ROW = 18,
    PIN_ROW = 22,
    TIER_GAP = 120,
    GAP = 120,
    CHIP_W = 190,
    CHIP_H = 62;

/** The topology of one site (`null`: the equipment in no space). */
export function networkTopology(input: NetworkGraphInput, site: string | null, t: Texts): Scene {
    const all = things(input);
    const links = input.links.filter((l) => l.state === 'Active' && siteOf(input, all, l.fromEquipment) === site);
    const tier = tiers(links, all);
    const vlan = new Map(input.segments.map((s) => [s.id, s.vlan === null ? s.name : `${s.name} (${s.vlan})`]));
    const ids = [...tier.keys()];
    const wans = input.wans.filter((w) => w.state === 'Active' && w.router !== null && tier.has(w.router));
    const vpns = input.vpns.filter((v) => v.state === 'Active' && tier.has(v.gateway));

    // every device's ports, on the edge they face
    const ports = new Map<string, Record<Side, { id: string; label: string; type: string }[]>>();
    const port = (id: string, side: Side, pin: string, label: string, type: string): void => {
        const p = ports.get(id) ?? { top: [], bottom: [], left: [], right: [] };
        if (!p[side].some((x) => x.id === pin)) p[side].push({ id: pin, label, type });
        ports.set(id, p);
    };
    const modeType = (l: Link): string => (l.mode === 'Trunk' ? 'trunk' : l.mode === 'Access' ? 'access' : 'routed');
    // a port without a name gets one pin per link
    const pinOf = (l: Link, from: boolean): string => (from ? l.fromPort : l.toPort) ?? `link:${l.id}`;
    for (const l of links) {
        const a = l.fromEquipment,
            b = otherEnd(l),
            ta = tier.get(a) ?? 0,
            tb = tier.get(b) ?? 0;
        const la = l.fromPort ?? '',
            lb = l.toPort ?? '';
        if (ta === tb) {
            const left = natural(all.get(a)?.name ?? a, all.get(b)?.name ?? b) < 0;
            port(a, left ? 'right' : 'left', pinOf(l, true), la, modeType(l));
            port(b, left ? 'left' : 'right', pinOf(l, false), lb, modeType(l));
        } else {
            port(a, ta < tb ? 'bottom' : 'top', pinOf(l, true), la, modeType(l));
            port(b, ta < tb ? 'top' : 'bottom', pinOf(l, false), lb, modeType(l));
        }
    }
    for (const w of wans) if (w.router) port(w.router, 'top', `wan:${w.id}`, t('graph.net.wanPort'), 'wan');
    for (const v of vpns) port(v.gateway, 'top', `vpn:${v.id}`, t('graph.net.vpnPort'), 'vpn');

    // the faceplates, tier by tier; in a tier, each under the middle of what it hangs off (the barycentre), so links run short
    const maxTier = Math.max(1, ...tier.values());
    const nodes: Node[] = [];
    const placed = new Map<string, Node>();
    const spaceName = new Map(input.spaces.map((s) => [s.id, s.name]));
    let y = CHIP_H + TIER_GAP;
    const draft = new Map<string, Node>();
    for (const id of ids) {
        const x = all.get(id);
        if (!x) continue;
        const p = ports.get(id) ?? { top: [], bottom: [], left: [], right: [] };
        for (const side of ['top', 'bottom', 'left', 'right'] as const)
            p[side].sort((m, n) => natural(m.label, n.label));
        const longest = Math.max(4, ...[...p.top, ...p.bottom].map((q) => q.label.length));
        const pw = Math.min(150, Math.max(90, longest * 6.5 + 24));
        const w = Math.max(240, Math.max(p.top.length, p.bottom.length) * pw + 24);
        const top = p.top.length ? PIN_ROW : 0;
        const sideRows = Math.max(p.left.length, p.right.length);
        const h = 6 + top + HEAD + sideRows * ROW + (p.bottom.length ? PIN_ROW : 0) + 6;
        const across = (list: readonly unknown[], i: number): number => (w - (list.length - 1) * pw) / 2 + i * pw;
        const pins: Pin[] = [
            ...p.top.map((q, i) => ({
                id: q.id,
                label: q.label,
                side: 'top' as const,
                at: across(p.top, i),
                type: q.type,
            })),
            ...p.bottom.map((q, i) => ({
                id: q.id,
                label: q.label,
                side: 'bottom' as const,
                at: across(p.bottom, i),
                type: q.type,
            })),
            ...p.left.map((q, i) => ({
                id: q.id,
                label: q.label,
                side: 'left' as const,
                at: 6 + top + HEAD + i * ROW + 9,
                type: q.type,
            })),
            ...p.right.map((q, i) => ({
                id: q.id,
                label: q.label,
                side: 'right' as const,
                at: 6 + top + HEAD + i * ROW + 9,
                type: q.type,
            })),
        ];
        const space = x.space === null ? '' : (spaceName.get(x.space) ?? '');
        draft.set(id, {
            id,
            x: 0,
            y: 0,
            w,
            h,
            kind: kindText(t, x),
            title: x.name,
            sub: [x.model, space].filter((v) => v).join(' · '),
            href: hrefOf(x),
            pins,
            shape: 'faceplate',
            freePins: true,
            tone: toneOf(x),
            ...(top ? { padTop: 4 + top } : {}),
            details: {
                kind: kindText(t, x),
                title: x.name,
                rows: [
                    [t('graph.net.where'), space || '–'],
                    [
                        t('graph.net.ports'),
                        String(pins.filter((q) => !q.id.startsWith('wan:') && !q.id.startsWith('vpn:')).length),
                    ],
                ],
                links: [{ label: t('graph.open', { name: x.name }), href: hrefOf(x) }],
            },
        });
    }
    // what each device hangs off: the ends one tier up
    const above = (id: string): string[] =>
        links.flatMap((l) => {
            const a = l.fromEquipment,
                b = otherEnd(l);
            if (a === id && (tier.get(b) ?? 0) < (tier.get(id) ?? 0)) return [b];
            if (b === id && (tier.get(a) ?? 0) < (tier.get(id) ?? 0)) return [a];
            return [];
        });
    const centre = (n: Node): number => n.x + n.w / 2;
    for (let k = 1; k <= maxTier; k++) {
        const row = ids.filter((id) => tier.get(id) === k && draft.has(id));
        const want = (id: string): number => {
            const ups = above(id).flatMap((u) => {
                const n = placed.get(u);
                return n ? [centre(n)] : [];
            });
            return ups.length ? ups.reduce((s, v) => s + v, 0) / ups.length : 0;
        };
        row.sort((a, b) => want(a) - want(b) || natural(all.get(a)?.name ?? a, all.get(b)?.name ?? b));
        const total = row.reduce((s, id) => s + (draft.get(id)?.w ?? 0), 0) + GAP * Math.max(0, row.length - 1);
        let x = -total / 2;
        let height = 0;
        for (const id of row) {
            const d = draft.get(id);
            if (!d) continue;
            const n = { ...d, x, y };
            nodes.push(n);
            placed.set(id, n);
            x += d.w + GAP;
            height = Math.max(height, d.h);
        }
        y += height + TIER_GAP;
    }

    // the outside: a WAN provider or VPN peer above the port it ends at
    const outside: Node[] = [];
    const edges: Edge[] = [];
    const ends: { id: string; x: number }[] = [];
    for (const w of wans) {
        const r = w.router === null ? undefined : placed.get(w.router);
        const pin = r?.pins.find((q) => q.id === `wan:${w.id}`);
        if (!r || !pin) continue;
        ends.push({ id: `wan:${w.id}`, x: r.x + pin.at });
        outside.push({
            id: `wan:${w.id}`,
            x: 0,
            y: 0,
            w: CHIP_W,
            h: CHIP_H,
            kind: t(`enum.WanKind.${w.kind}`),
            title: w.providerName ?? w.name,
            sub: w.bandwidth === null ? w.name : t('graph.net.bandwidth', { name: w.name, mbit: w.bandwidth }),
            href: `#/wan-links/${w.id}`,
            pins: [{ id: 'p', label: '', side: 'bottom', at: CHIP_W - 22, type: 'wan' }],
            shape: 'chip',
            tone: 'wan',
        });
        edges.push({
            id: `wan:${w.id}`,
            from: [`wan:${w.id}`, 'p'],
            to: [r.id, `wan:${w.id}`],
            type: 'wan',
            dashed: w.kind === 'Mobile',
            ...(w.bandwidth === null ? {} : { label: `${w.bandwidth} Mbit/s` }),
            labelAt: 0.75,
            summary: w.name,
            details: {
                kind: t('graph.net.wan'),
                title: w.name,
                rows: [
                    [t('graph.net.provider'), w.providerName ?? '–'],
                    [t('graph.net.kind'), t(`enum.WanKind.${w.kind}`)],
                    [t('graph.net.bandwidthLabel'), w.bandwidth === null ? '–' : `${w.bandwidth} Mbit/s`],
                    [t('graph.net.endsAt'), r.title],
                    [
                        t('graph.net.backup'),
                        w.redundantWith === null
                            ? t('graph.net.none')
                            : (input.wans.find((x) => x.id === w.redundantWith)?.name ?? '–'),
                    ],
                ],
                links: [{ label: t('graph.open', { name: w.name }), href: `#/wan-links/${w.id}` }],
            },
        });
    }
    for (const v of vpns) {
        const g = placed.get(v.gateway);
        const pin = g?.pins.find((q) => q.id === `vpn:${v.id}`);
        if (!g || !pin) continue;
        ends.push({ id: `vpn:${v.id}`, x: g.x + pin.at });
        outside.push({
            id: `vpn:${v.id}`,
            x: 0,
            y: 0,
            w: CHIP_W,
            h: CHIP_H,
            kind: t(`enum.VpnKind.${v.kind}`),
            title: v.peerVendorName ?? t(v.kind === 'SiteToSite' ? 'graph.net.peer' : 'graph.net.remote'),
            sub: v.name,
            href: `#/vpns/${v.id}`,
            pins: [{ id: 'p', label: '', side: 'bottom', at: CHIP_W - 22, type: 'vpn' }],
            shape: 'chip',
            tone: 'vpn',
        });
        edges.push({
            id: `vpn:${v.id}`,
            from: [`vpn:${v.id}`, 'p'],
            to: [g.id, `vpn:${v.id}`],
            type: 'vpn',
            dashed: true,
            summary: v.name,
            details: {
                kind: t('graph.net.vpn'),
                title: v.name,
                rows: [
                    [t('graph.net.kind'), t(`enum.VpnKind.${v.kind}`)],
                    [t('graph.net.gateway'), g.title],
                    [t('graph.net.mfa'), t(v.mfa ? 'graph.net.yes' : 'graph.net.no')],
                ],
                links: [{ label: t('graph.open', { name: v.name }), href: `#/vpns/${v.id}` }],
            },
        });
    }
    // side by side in the order of their ports, the row centred over those ports, so no two lines to the outside cross
    ends.sort((a, b) => a.x - b.x);
    const span = ends.length * (CHIP_W + 16) - 16;
    const middle = ends.length ? (Math.min(...ends.map((e) => e.x)) + Math.max(...ends.map((e) => e.x))) / 2 : 0;
    ends.forEach((e, i) => {
        const n = outside.find((o) => o.id === e.id);
        if (n) nodes.push({ ...n, x: middle - span / 2 + i * (CHIP_W + 16), y: 0 });
    });

    // the links, from the upper end down (or from the left partner to the right): a pick lights up the way to the outside
    const backed = new Set(links.flatMap((l) => (l.redundantWith === null ? [] : [l.id, l.redundantWith])));
    const linkName = new Map(input.links.map((l) => [l.id, l.name]));
    for (const l of links) {
        const a = l.fromEquipment,
            b = otherEnd(l);
        const up = (tier.get(a) ?? 0) <= (tier.get(b) ?? 0);
        const from: [string, string] = up ? [a, pinOf(l, true)] : [b, pinOf(l, false)];
        const to: [string, string] = up ? [b, pinOf(l, false)] : [a, pinOf(l, true)];
        const level = tier.get(a) === tier.get(b);
        const vlans = l.segments.map((s) => vlan.get(s) ?? s);
        const partner = l.redundantWith ?? links.find((x) => x.redundantWith === l.id)?.id ?? null;
        const details: Details = {
            kind: t('graph.net.link', { purpose: t(`enum.LinkPurpose.${l.purpose}`) }),
            title: `${l.name}: ${all.get(a)?.name ?? a} ${l.fromPort ?? ''} → ${all.get(b)?.name ?? b} ${l.toPort ?? ''}`,
            rows: [
                [t('graph.net.speed'), speedOf(t, l.speed) || '–'],
                [t('graph.net.mode'), t(`enum.PortMode.${l.mode}`)],
                [t('graph.net.vlans'), vlans.join(', ') || '–'],
                [t('graph.net.redundant'), partner === null ? t('graph.net.none') : (linkName.get(partner) ?? partner)],
            ],
            links: [
                { label: t('graph.open', { name: l.name }), href: `#/network-links/${l.id}` },
                ...[a, b].flatMap((id) => {
                    const x = all.get(id);
                    return x ? [{ label: t('graph.open', { name: x.name }), href: hrefOf(x) }] : [];
                }),
            ],
        };
        edges.push({
            id: `link:${l.id}`,
            from,
            to,
            type: modeType(l),
            // the speed, and an access port's one VLAN; a trunk's VLANs are in its details (they don't fit beside the next port)
            label: [speedOf(t, l.speed), l.mode === 'Access' ? (vlans[0] ?? '') : ''].filter((v) => v).join(' · '),
            labelAt: level ? 0.5 : 0.8,
            summary:
                [speedOf(t, l.speed), t(`enum.PortMode.${l.mode}`), vlans.join(', ')].filter((v) => v).join(' · ') +
                (backed.has(l.id) ? ` · ${t('graph.net.redundantShort')}` : ''),
            details,
        });
    }

    const [x0, x1] = nodes.length
        ? [Math.min(...nodes.map((n) => n.x)), Math.max(...nodes.map((n) => n.x + n.w))]
        : [0, 1];
    const siteName = site === null ? t('graph.net.noSite') : (input.sites.find((s) => s.id === site)?.name ?? site);
    const groups: Group[] = [
        {
            id: 'outside',
            x: x0 - 30,
            y: -36,
            w: x1 - x0 + 60,
            h: CHIP_H + 56,
            title: t('graph.net.outside'),
            tone: 'wan',
        },
        {
            id: 'site',
            x: x0 - 30,
            y: CHIP_H + TIER_GAP - 46,
            w: x1 - x0 + 60,
            h: y - (CHIP_H + TIER_GAP) - TIER_GAP + 80,
            title: t('graph.net.site', { site: siteName }),
            tone: 'switch',
        },
    ];
    return { nodes, edges, groups, legend: legend(t) };
}
