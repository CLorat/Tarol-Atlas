// The network view of the landscape map (D-25, ADR-006 E-21): every active segment a container with the active hosts in it
// (lowest trust first, then by name), and one arrow per pair of hosts for the active links between the active components
// on them. An arrow that goes from a segment of lower trust into one of higher trust is marked `up`; it is shown, never
// reported (D-22). Hosts in no known segment sit in a container of their own. Components on no host (an external service)
// are not drawn. A client network (D-26) is an area of its own, first, with one box for its clients and an arrow to each
// segment it may reach and to the hosts of each system it may reach. With the network devices (D-38 … D-40), each site's
// active devices are an area of their own, with an arrow per active device connection (an access switch to its core, a
// core to its firewall, so the core sits in the middle), one from each firewall to the segments it separates, and one from
// each host to the switch it is connected to. A wireless network (D-41) is a box in the segment its clients drop into, with
// an arrow to what it may reach, as a client network's. A device (D-62) is a box in its own segment, a group one box with
// its count; its links are arrows like a host's (D-63). Pure and deterministic.
import type { Translate } from '@clorat/tarol-design';
import type {
    DeviceKind,
    DeviceType,
    DeviceLinkKind,
    EnvironmentKind,
    Exposure,
    HostKind,
    LinkKind,
    TrustLevel,
    WirelessSecurity,
} from '../api';
import type { Snapshot } from '../landscape';
import { trustRank, type Crossing } from '../network';
import type { CanvasGraph, Look } from './canvas';

/** The container of the hosts in no known segment. */
export const NO_SEGMENT = 'segment:none';

export interface NetHost {
    readonly id: string;
    readonly name: string;
    /** `null` for a client network's clients. */
    readonly kind: HostKind | null;
    /** A client network's: whether its clients authenticate with MFA. */
    readonly mfa?: boolean;
    /** A network device's kind (D-38); its `kind` is then `null`. */
    readonly device?: DeviceKind;
    /** A wireless network's security (D-41); its `kind` is then `null`. */
    readonly wireless?: WirelessSecurity;
    /** A device's (D-62): its kind and how many it stands for; a group is one box ("×120"). Its `kind` is then `null`. */
    readonly endDevice?: { readonly type: DeviceType; readonly quantity: number };
    /** The widest exposure of an interface of an active component on it (D-27); none: internal only. */
    readonly exposed?: Exposure | undefined;
    /** The active components on it, as `System/component`, sorted. */
    readonly components: readonly string[];
}

export interface NetSegment {
    readonly id: string;
    readonly name: string;
    /** `null` for the hosts in no known segment. */
    readonly trust: TrustLevel | null;
    readonly vlan: number | null;
    readonly cidrs: readonly string[];
    /** A client network's area (point-to-site VPN), not a segment. */
    readonly remote: boolean;
    /** A site's network devices (D-38), not a segment. */
    readonly devices?: boolean;
    readonly collapsed: false;
    readonly total: number;
    readonly components: readonly NetHost[];
}

export interface NetLink {
    readonly id: string;
    /** `System/component`. */
    readonly source: string;
    readonly target: string;
    readonly kind: LinkKind;
}

export interface NetArrow {
    /** `<source host>><target host>`. */
    readonly id: string;
    readonly source: string;
    readonly target: string;
    readonly links: readonly NetLink[];
    readonly crossing: Crossing;
    /** A device connection's kind, a firewall's separated segment, a host on its switch (D-40); none for links and reach. */
    readonly wire?: DeviceLinkKind | 'separates' | 'attached' | undefined;
}

export interface NetworkGraph extends CanvasGraph {
    readonly systems: readonly NetSegment[];
    readonly arrows: readonly NetArrow[];
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

/**
 * The network view of the landscape; with an environment (D-34), only the hosts that run an active component of a system
 * of it, those components and the links between them.
 */
export function networkGraph(
    s: Snapshot,
    environment?: EnvironmentKind,
    options: { readonly devices?: boolean } = {},
): NetworkGraph {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const environmentOf = new Map(s.systems.map((x) => [x.id, x.environment]));
    const inEnvironment = (system: string): boolean => !environment || environmentOf.get(system) === environment;
    const segments = s.segments.filter((x) => x.state === 'Active');
    const segmentIds = new Set(segments.map((x) => x.id));
    const hosts = s.hosts.filter(
        (h) =>
            h.state === 'Active' &&
            (!environment ||
                s.components.some((c) => c.state === 'Active' && c.host === h.id && inEnvironment(c.system))),
    );
    const hostOf = new Map(hosts.map((h) => [h.id, h]));
    const segmentOfHost = (h: { readonly segment: string | null }): string =>
        h.segment && segmentIds.has(h.segment) ? h.segment : NO_SEGMENT;
    // the active devices in the environment (a device of no system is in every one)
    const things = s.devices.filter((d) => d.state === 'Active' && (!d.system || inEnvironment(d.system)));
    // each active component on an active host: its label and its host; a device is its own box (D-62)
    const placed = new Map([
        ...s.components
            .filter((c) => c.state === 'Active' && c.host && hostOf.has(c.host) && inEnvironment(c.system))
            .map((c): [string, { host: string; label: string }] => [
                c.id,
                { host: c.host ?? '', label: `${systems.get(c.system) ?? c.system}/${c.name}` },
            ]),
        ...things.map((d): [string, { host: string; label: string }] => [d.id, { host: d.id, label: d.name }]),
    ]);
    const hostOrDevice = new Map<string, { readonly segment: string | null }>([
        ...hostOf,
        ...things.map((d) => [d.id, d] as const),
    ]);
    // the widest exposure on each host: an active interface of an active component on it
    const widest = new Map<string, Exposure>();
    const order: readonly Exposure[] = ['Internet', 'Partners'];
    for (const i of s.interfaces) {
        const p = placed.get(i.offeredBy);
        if (i.state !== 'Active' || !p || !i.exposure || i.exposure === 'Internal') continue;
        const was = widest.get(p.host);
        if (!was || order.indexOf(i.exposure) < order.indexOf(was)) widest.set(p.host, i.exposure);
    }
    const net = (id: string, list: typeof hosts): NetHost[] =>
        [
            ...list
                .filter((h) => segmentOfHost(h) === id)
                .map((h): NetHost => ({
                    id: h.id,
                    name: h.name,
                    kind: h.kind,
                    exposed: widest.get(h.id),
                    components: [...placed.values()]
                        .filter((p) => p.host === h.id)
                        .map((p) => p.label)
                        .sort(byText),
                })),
            ...things
                .filter((d) => segmentOfHost(d) === id)
                .map((d): NetHost => ({
                    id: d.id,
                    name: d.name,
                    kind: null,
                    endDevice: { type: d.kind, quantity: d.quantity },
                    exposed: widest.get(d.id),
                    components: [],
                })),
        ].sort((a, b) => byText(a.name, b.name));
    // the active wireless networks, each a box in the segment its clients drop into (D-41)
    const wireless = s.wirelessNetworks
        .filter((n) => n.state === 'Active' && segmentIds.has(n.segment))
        .sort((a, b) => byText(a.ssid, b.ssid));
    const air = (segment: string): NetHost[] =>
        wireless
            .filter((n) => n.segment === segment)
            .map((n) => ({ id: n.id, name: `Wi-Fi ${n.ssid}`, kind: null, wireless: n.security, components: [] }));
    const containers: NetSegment[] = [...segments]
        .sort((a, b) => trustRank(a.trust) - trustRank(b.trust) || byText(a.name, b.name))
        .map((x) => {
            const inside = [...air(x.id), ...net(x.id, hosts)];
            return {
                id: x.id,
                name: x.name,
                trust: x.trust,
                vlan: x.vlan,
                cidrs: x.cidrs,
                remote: false,
                collapsed: false,
                total: inside.length,
                components: inside,
            };
        });
    const homeless = net(NO_SEGMENT, hosts);
    if (homeless.length > 0)
        containers.push({
            id: NO_SEGMENT,
            name: '',
            trust: null,
            vlan: null,
            cidrs: [],
            remote: false,
            collapsed: false,
            total: homeless.length,
            components: homeless,
        });

    const trustOf = new Map(segments.map((x) => [x.id, x.trust]));
    const arrows = new Map<
        string,
        { id: string; source: string; target: string; links: NetLink[]; crossing: Crossing; wire?: NetArrow['wire'] }
    >();
    for (const l of s.links) {
        const a = placed.get(l.source);
        const b = placed.get(l.target);
        if (l.state !== 'Active' || !a || !b || a.host === b.host) continue;
        const id = `${a.host}>${b.host}`;
        const from = segmentOfHost(hostOrDevice.get(a.host) ?? { segment: null });
        const to = segmentOfHost(hostOrDevice.get(b.host) ?? { segment: null });
        const ft = trustOf.get(from);
        const tt = trustOf.get(to);
        const step = ft && tt ? trustRank(tt) - trustRank(ft) : 0;
        const crossing: Crossing =
            from === to ? 'inside' : !ft || !tt ? 'level' : step > 0 ? 'up' : step < 0 ? 'down' : 'level';
        const arrow = arrows.get(id) ?? { id, source: a.host, target: b.host, links: [], crossing };
        arrow.links.push({ id: l.id, source: a.label, target: b.label, kind: l.kind });
        arrows.set(id, arrow);
    }

    // the client networks: an area each, first; an arrow to each segment drawn and to the hosts of each system it may reach
    const remote = s.clientNetworks
        .filter((n) => n.state === 'Active')
        .sort((a, b) => trustRank(a.trust) - trustRank(b.trust) || byText(a.name, b.name));
    const drawn = new Set(containers.map((x) => x.id));
    const remoteAreas: NetSegment[] = remote.map((n) => ({
        id: `clients:${n.id}`,
        name: n.name,
        trust: n.trust,
        vlan: null,
        cidrs: n.pool,
        remote: true,
        collapsed: false,
        total: 1,
        components: [{ id: n.id, name: n.name, kind: null, mfa: n.mfa, components: [] }],
    }));
    const names = new Map([...hostOf.values(), ...things].map((h) => [h.id, h.name]));
    // an arrow from a client network or a wireless network to each segment drawn and each host of a system it may reach
    const reach = (n: {
        readonly id: string;
        readonly name: string;
        readonly trust: TrustLevel;
        readonly reachesSegments: readonly string[];
        readonly reachesSystems: readonly string[];
    }): void => {
        const ends = new Set(n.reachesSegments.filter((x) => drawn.has(x)));
        const systemsReached = new Set(n.reachesSystems);
        for (const p of s.components)
            if (p.state === 'Active' && systemsReached.has(p.system) && p.host && hostOf.has(p.host)) {
                const segment = segmentOfHost(hostOf.get(p.host) ?? { segment: null });
                if (!ends.has(segment)) ends.add(p.host);
            }
        for (const end of ends) {
            const tt = trustOf.get(end) ?? trustOf.get(segmentOfHost(hostOf.get(end) ?? { segment: null }));
            const step = tt ? trustRank(tt) - trustRank(n.trust) : 0;
            const id = `${n.id}>${end}`;
            arrows.set(id, {
                id,
                source: n.id,
                target: end,
                links: [],
                crossing: step > 0 ? 'up' : step < 0 ? 'down' : 'level',
            });
            names.set(n.id, n.name);
        }
    };
    for (const n of remote) reach(n);
    for (const n of wireless) {
        names.set(n.id, `Wi-Fi ${n.ssid}`);
        reach({ ...n, name: `Wi-Fi ${n.ssid}` });
    }
    // the network devices (D-38 … D-40): an area per site, their connections, firewalls to segments, hosts to switches
    const deviceAreas: NetSegment[] = [];
    if (options.devices) {
        const devices = s.networkDevices.filter((d) => d.state === 'Active');
        const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
        const bySite = new Map<string, typeof devices>();
        for (const d of devices) bySite.set(d.site ?? '', [...(bySite.get(d.site ?? '') ?? []), d]);
        for (const [site, list] of [...bySite.entries()].sort((a, b) =>
            byText(siteNames.get(a[0]) ?? '\uffff', siteNames.get(b[0]) ?? '\uffff'),
        )) {
            const boxes: NetHost[] = list
                .map((d) => ({ id: d.id, name: d.name, kind: null, device: d.kind, components: [] }))
                .sort((a, b) => byText(a.name, b.name));
            deviceAreas.push({
                id: `devices:${site || 'none'}`,
                name: siteNames.get(site) ?? '',
                trust: null,
                vlan: null,
                cidrs: [],
                remote: false,
                devices: true,
                collapsed: false,
                total: boxes.length,
                components: boxes,
            });
            for (const d of list) names.set(d.id, d.name);
        }
        const kinds = new Map(devices.map((d) => [d.id, d.kind]));
        const wire = (source: string, target: string, kind: NetArrow['wire']): void => {
            const id = `${source}>${target}`;
            if (!arrows.has(id) && !arrows.has(`${target}>${source}`))
                arrows.set(id, { id, source, target, links: [], crossing: 'level', wire: kind });
        };
        for (const c of s.deviceConnections) {
            if (c.state !== 'Active' || !kinds.has(c.device) || !kinds.has(c.peer)) continue;
            // a firewall's uplink is drawn from its core to it, so the core sits between the access switches and the firewalls
            if (kinds.get(c.device) === 'Firewall' && kinds.get(c.peer) !== 'Firewall') wire(c.peer, c.device, c.kind);
            else wire(c.device, c.peer, c.kind);
        }
        for (const d of devices)
            if (d.kind === 'Firewall') for (const x of d.separates) if (drawn.has(x)) wire(d.id, x, 'separates');
        for (const h of hosts) if (h.connectedTo && kinds.has(h.connectedTo)) wire(h.id, h.connectedTo, 'attached');
    }

    const segmentNames = new Map(segments.map((x) => [x.id, x.name]));
    const name = (id: string): string => names.get(id) ?? segmentNames.get(id) ?? id;
    return {
        systems: [...remoteAreas, ...deviceAreas, ...containers],
        arrows: [...arrows.values()]
            .map((a) => ({
                ...a,
                links: a.links.sort((x, y) => byText(`${x.source}>${x.target}`, `${y.source}>${y.target}`)),
            }))
            .sort((a, b) => byText(`${name(a.source)}>${name(a.target)}`, `${name(b.source)}>${name(b.target)}`)),
    };
}

/** A trust level's colour (the segment's stripe, its hosts', the legend's). */
export const trustColour = (trust: TrustLevel | null): string =>
    `var(--atlas-trust-${trust === null ? 'none' : trust.toLowerCase()})`;

/** The network view's look: a segment's trust level, VLAN and ranges; a host's kind and component count. */
export function networkLook(graph: NetworkGraph, t: Translate): Look {
    const segments = new Map(graph.systems.map((x) => [x.id, x]));
    const hosts = new Map(graph.systems.flatMap((x) => x.components.map((h) => [h.id, { h, x }] as const)));
    const arrows = new Map(graph.arrows.map((a) => [a.id, a]));
    return {
        containerSub: (id) => {
            const x = segments.get(id);
            if (!x) return '';
            if (x.devices) return t('network.devicesArea');
            if (x.trust === null) return t('network.noSegment');
            return [
                x.remote ? t('network.remote') : '',
                t(`enum.TrustLevel.${x.trust}`),
                x.vlan === null ? '' : `VLAN ${String(x.vlan)}`,
                ...x.cidrs,
            ]
                .filter((p) => p !== '')
                .join(' · ');
        },
        containerColour: (id) => trustColour(segments.get(id)?.trust ?? null),
        boxSub: (id) => {
            const m = hosts.get(id);
            if (!m) return '';
            if (m.h.endDevice)
                return m.h.endDevice.quantity > 1
                    ? `${t(`enum.DeviceType.${m.h.endDevice.type}`)} · ×${String(m.h.endDevice.quantity)}`
                    : t(`enum.DeviceType.${m.h.endDevice.type}`);
            if (m.h.device) return t(`enum.DeviceKind.${m.h.device}`);
            if (m.h.wireless) return t(`enum.WirelessSecurity.${m.h.wireless}`);
            if (m.h.kind === null) return m.h.mfa ? t('network.mfa') : t('network.noMfa');
            const base = `${t(`enum.HostKind.${m.h.kind}`)} · ${String(m.h.components.length)}`;
            return m.h.exposed
                ? `${base} · ${t('network.exposed', { exposure: t(`enum.Exposure.${m.h.exposed}`) })}`
                : base;
        },
        boxColour: (id) => trustColour(hosts.get(id)?.x.trust ?? null),
        boxTag: (id) => {
            const h = hosts.get(id)?.h;
            const e = h?.exposed;
            if (e) return t('network.exposed', { exposure: t(`enum.Exposure.${e}`) });
            // a group of devices: its count on the box (D-62)
            return h?.endDevice && h.endDevice.quantity > 1 ? `×${String(h.endDevice.quantity)}` : undefined;
        },
        arrowTitle: (id) => {
            const a = arrows.get(id);
            if (!a) return '';
            const name = (id: string): string => hosts.get(id)?.h.name ?? segments.get(id)?.name ?? id;
            if (a.wire === 'separates')
                return t('network.separates', { firewall: name(a.source), segment: name(a.target) });
            if (a.wire === 'attached') return t('network.attached', { host: name(a.source), device: name(a.target) });
            if (a.wire) return `${name(a.source)} – ${name(a.target)} (${t(`enum.DeviceLinkKind.${a.wire}`)})`;
            if (a.links.length === 0)
                return t('network.mayReach', {
                    clients: hosts.get(a.source)?.h.name ?? a.source,
                    target: hosts.get(a.target)?.h.name ?? segments.get(a.target)?.name ?? a.target,
                });
            return a.links.map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`).join(', ');
        },
        arrowUp: (id) => arrows.get(id)?.crossing === 'up',
    };
}
