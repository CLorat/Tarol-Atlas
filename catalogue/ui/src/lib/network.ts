// The network (D-24 and on, ADR-006 §2.5): the rows of the Sites and Site connections lists, computed over the snapshot like
// the other lists (landscape.ts says why). A site lists the active hosts at it and the systems running there; a site
// connection lists the active links it carries (between components on hosts at its two sites) and the other active
// connections between the same sites, so "the VPN to Hamburg is down: what is affected?" is one row. A segment (D-25) lists
// its hosts and the segments its links come from and go to; a link that crosses from a lower trust level into a higher
// one is marked `up` (a column and the network view show it; never a finding, D-22). A client network (D-26) lists what its
// clients may reach and the highest protection need among it ("who can reach the very-high database from home?"). An
// exposed interface (D-27) is listed with where it sits (host, segment, trust, site) and the needs of its component. Pure
// functions, unit-tested in network.test.ts.
import type {
    ClientNetworkState,
    Exposure,
    ProtectionNeed,
    SegmentState,
    SiteConnectionKind,
    SiteConnectionState,
    SiteKind,
    SiteState,
    TrustLevel,
} from './api';
import { deviceItemRows } from './device-items';
import { activeEnds, componentRows, type Snapshot } from './landscape';
import { offers } from './map/context';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);
/** The pair of sites, whichever end is which. */
const pair = (a: string, b: string): string => (a < b ? `${a} ${b}` : `${b} ${a}`);

export interface SiteRow {
    readonly id: string;
    readonly name: string;
    readonly kind: SiteKind;
    readonly location: string;
    /** The provider's name (a vendor); empty for the organisation's own. */
    readonly provider: string;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: SiteState;
    /** Active hosts at it, sorted. */
    readonly hosts: readonly string[];
    /** The systems of the active components on those hosts, sorted, and their ids (for "Show on map"). */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The sites it is joined to by an active connection, sorted. */
    readonly connectedTo: readonly string[];
}

export interface SiteConnectionRow {
    readonly id: string;
    readonly name: string;
    readonly kind: SiteConnectionKind;
    readonly site: string;
    readonly siteId: string;
    readonly peer: string;
    readonly peerId: string;
    readonly provider: string;
    /** Mbit/s; `null` when not recorded. */
    readonly bandwidth: number | null;
    readonly redundant: boolean;
    readonly contractId: string;
    readonly contractEnds: string | null;
    readonly state: SiteConnectionState;
    /** The active links between active components at its two sites, as `System/a → System/b`, sorted. */
    readonly carries: readonly string[];
    /** The systems at either end of those links, sorted, and their ids. */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The other active connections between the same two sites, sorted: what is left when this one is down. */
    readonly otherPaths: readonly string[];
    /** The firewalls it ends on at its site and at its peer (D-38), by name; empty when not recorded. */
    readonly siteDevice: string;
    readonly peerDevice: string;
}

/** Where each active component runs: its system and its host's site (none when either is unknown or gone). */
function placed(s: Snapshot): Map<string, { readonly label: string; readonly system: string; readonly site: string }> {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const siteOf = new Map(s.hosts.filter((h) => h.state === 'Active' && h.site).map((h) => [h.id, h.site ?? '']));
    const out = new Map<string, { label: string; system: string; site: string }>();
    for (const c of s.components) {
        const site = c.host ? siteOf.get(c.host) : undefined;
        if (c.state !== 'Active' || !site) continue;
        out.set(c.id, { label: `${systems.get(c.system) ?? c.system}/${c.name}`, system: c.system, site });
    }
    // a device is at its own site (D-62); one of no system stands on none
    for (const d of s.devices)
        if (d.state === 'Active' && d.site) out.set(d.id, { label: d.name, system: d.system ?? '', site: d.site });
    return out;
}

/** Every site, with the active hosts at it, their systems and the sites it is connected to. */
export function siteRows(s: Snapshot): SiteRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const at = placed(s);
    const active = s.siteConnections.filter((c) => c.state === 'Active');
    return s.sites.map((site) => {
        const systemIds = sorted(
            [...at.values()].filter((p) => p.site === site.id && p.system !== '').map((p) => p.system),
        );
        return {
            id: site.id,
            name: site.name,
            kind: site.kind,
            location: site.location ?? '',
            provider: site.providerName ?? '',
            owner: site.teamName ?? '',
            ownerId: site.team,
            state: site.state,
            hosts: sorted(s.hosts.filter((h) => h.site === site.id && h.state === 'Active').map((h) => h.name)),
            systems: sorted(systemIds.map((id) => systemNames.get(id) ?? id)),
            systemIds,
            connectedTo: sorted(
                active
                    .flatMap((c) => (c.site === site.id ? [c.peer] : c.peer === site.id ? [c.site] : []))
                    .map((id) => siteNames.get(id) ?? id),
            ),
        };
    });
}

/** Every site connection, with the active links it carries and the other active paths between its sites. */
export function siteConnectionRows(s: Snapshot): SiteConnectionRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const at = placed(s);
    // the active links between active components, each with the pair of sites it crosses (none inside one site)
    const crossing = s.links.flatMap((l) => {
        const from = at.get(l.source);
        const to = at.get(l.target);
        if (l.state !== 'Active' || !from || !to || from.site === to.site) return [];
        return [
            { pair: pair(from.site, to.site), label: `${from.label} → ${to.label}`, systems: [from.system, to.system] },
        ];
    });
    const active = s.siteConnections.filter((c) => c.state === 'Active');
    return s.siteConnections.map((c) => {
        const own = pair(c.site, c.peer);
        const carried = c.state === 'Active' ? crossing.filter((x) => x.pair === own) : [];
        const systemIds = sorted(carried.flatMap((x) => x.systems).filter((x) => x !== ''));
        return {
            id: c.id,
            name: c.name,
            kind: c.kind,
            site: c.siteName ?? siteNames.get(c.site) ?? '',
            siteId: c.site,
            peer: c.peerName ?? siteNames.get(c.peer) ?? '',
            peerId: c.peer,
            provider: c.providerName ?? '',
            bandwidth: c.bandwidth,
            redundant: c.redundant,
            contractId: c.contractId ?? '',
            contractEnds: c.contractEnds,
            state: c.state,
            carries: sorted(carried.map((x) => x.label)),
            systems: sorted(systemIds.map((id) => systemNames.get(id) ?? id)),
            systemIds,
            otherPaths: sorted(active.filter((o) => o.id !== c.id && pair(o.site, o.peer) === own).map((o) => o.name)),
            siteDevice: c.siteDeviceName ?? '',
            peerDevice: c.peerDeviceName ?? '',
        };
    });
}

/** The trust levels, lowest first (the model's order, D-25). */
export const trustLevels: readonly TrustLevel[] = ['Untrusted', 'Dmz', 'Internal', 'Restricted'];
export const trustRank = (t: TrustLevel): number => trustLevels.indexOf(t);

/** How a link crosses segments: into a higher trust level, a lower one, the same level, or inside one segment. */
export type Crossing = 'up' | 'down' | 'level' | 'inside';

export interface LinkCrossing {
    /** The source's and the target's segment, by name, and their trust levels. */
    readonly from: string;
    readonly to: string;
    readonly fromTrust: TrustLevel;
    readonly toTrust: TrustLevel;
    readonly crossing: Crossing;
}

/** The segment each active component sits in, through its active host (none when either is unknown or gone). */
export function segmentOf(
    s: Snapshot,
): Map<string, { readonly id: string; readonly name: string; readonly trust: TrustLevel }> {
    const segments = new Map(s.segments.filter((x) => x.state === 'Active').map((x) => [x.id, x]));
    const hostSegment = new Map(
        s.hosts.filter((h) => h.state === 'Active' && h.segment).map((h) => [h.id, segments.get(h.segment ?? '')]),
    );
    const out = new Map<string, { id: string; name: string; trust: TrustLevel }>();
    for (const c of s.components) {
        const x = c.state === 'Active' && c.host ? hostSegment.get(c.host) : undefined;
        if (x) out.set(c.id, { id: x.id, name: x.name, trust: x.trust });
    }
    // a device sits in its own segment (D-62)
    for (const d of s.devices) {
        const x = d.state === 'Active' && d.segment ? segments.get(d.segment) : undefined;
        if (x) out.set(d.id, { id: x.id, name: x.name, trust: x.trust });
    }
    return out;
}

/** The segments a link crosses, by its id; absent when an end sits in no known segment. */
export function linkCrossings(s: Snapshot): Map<string, LinkCrossing> {
    const of = segmentOf(s);
    const out = new Map<string, LinkCrossing>();
    for (const l of s.links) {
        const a = of.get(l.source);
        const b = of.get(l.target);
        if (!a || !b) continue;
        const up = trustRank(b.trust) - trustRank(a.trust);
        out.set(l.id, {
            from: a.name,
            to: b.name,
            fromTrust: a.trust,
            toTrust: b.trust,
            crossing: a.id === b.id ? 'inside' : up > 0 ? 'up' : up < 0 ? 'down' : 'level',
        });
    }
    return out;
}

export interface SegmentRow {
    readonly id: string;
    readonly name: string;
    readonly trust: TrustLevel;
    readonly vlan: number | null;
    readonly cidrs: readonly string[];
    readonly site: string;
    readonly siteId: string | null;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: SegmentState;
    /** Active hosts in it, sorted. */
    readonly hosts: readonly string[];
    /** Active devices in it (D-62), a group with its quantity (`Temperature loggers, hall 3 ×120`), sorted. */
    readonly devices: readonly string[];
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The segments active links come from into it, and how many of those come from a lower trust level. */
    readonly reachedFrom: readonly string[];
    readonly fromLowerTrust: number;
    /** The segments its active links go to. */
    readonly reaches: readonly string[];
}

/** Every segment, with its hosts, their systems and the segments its active links cross from and to. */
export function segmentRows(s: Snapshot): SegmentRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const of = segmentOf(s);
    const crossings = linkCrossings(s);
    const active = activeEnds(s);
    const crossingLinks = s.links.filter((l) => l.state === 'Active' && active.has(l.source) && active.has(l.target));
    return s.segments.map((x) => {
        const inside = s.devices.filter((d) => d.state === 'Active' && d.segment === x.id);
        const systemIds = sorted([
            ...s.components.filter((c) => of.get(c.id)?.id === x.id).map((c) => c.system),
            ...inside.flatMap((d) => (d.system ? [d.system] : [])),
        ]);
        const into = crossingLinks.filter((l) => of.get(l.target)?.id === x.id && of.get(l.source)?.id !== x.id);
        const out = crossingLinks.filter((l) => of.get(l.source)?.id === x.id && of.get(l.target)?.id !== x.id);
        return {
            id: x.id,
            name: x.name,
            trust: x.trust,
            vlan: x.vlan,
            cidrs: x.cidrs,
            site: x.site ? (x.siteName ?? siteNames.get(x.site) ?? '') : '',
            siteId: x.site,
            owner: x.teamName ?? '',
            ownerId: x.team,
            state: x.state,
            hosts: sorted(s.hosts.filter((h) => h.segment === x.id && h.state === 'Active').map((h) => h.name)),
            devices: sorted(inside.map((d) => (d.quantity > 1 ? `${d.name} ×${String(d.quantity)}` : d.name))),
            systems: sorted(systemIds.map((id) => systemNames.get(id) ?? id)),
            systemIds,
            reachedFrom: sorted(into.flatMap((l) => of.get(l.source)?.name ?? [])),
            fromLowerTrust: into.filter((l) => crossings.get(l.id)?.crossing === 'up').length,
            reaches: sorted(out.flatMap((l) => of.get(l.target)?.name ?? [])),
        };
    });
}

/** What the active networks may reach: the active components on active hosts in the segments each names and those of the systems it names, and the active devices there (D-62). */
function reachOf(
    s: Snapshot,
    networks: readonly {
        readonly id: string;
        readonly state: string;
        readonly reachesSegments: readonly string[];
        readonly reachesSystems: readonly string[];
    }[],
): Map<string, Set<string>> {
    const hostSegment = new Map(s.hosts.filter((h) => h.state === 'Active').map((h) => [h.id, h.segment]));
    const active = s.components.filter((c) => c.state === 'Active');
    return new Map(
        networks
            .filter((n) => n.state === 'Active')
            .map((n) => {
                const segments = new Set(n.reachesSegments);
                const systems = new Set(n.reachesSystems);
                const reached = active.filter((c) => {
                    const segment = c.host ? hostSegment.get(c.host) : undefined;
                    return (
                        systems.has(c.system) || (segment !== undefined && segment !== null && segments.has(segment))
                    );
                });
                // a device in a segment it reaches, or of a system it reaches (D-62)
                const devices = s.devices.filter(
                    (d) =>
                        d.state === 'Active' &&
                        ((d.system !== null && systems.has(d.system)) ||
                            (d.segment !== null && segments.has(d.segment))),
                );
                return [n.id, new Set([...reached.map((c) => c.id), ...devices.map((d) => d.id)])];
            }),
    );
}

/**
 * What each active client network may reach (D-26): the active components on active hosts in the segments it names, and the
 * active components of the systems it names. By the client network's id, the components' ids.
 */
export function clientReach(s: Snapshot): Map<string, Set<string>> {
    return reachOf(s, s.clientNetworks);
}

/** What each active wireless network may reach (D-41), as a client network does: by the wireless network's id. */
export function wirelessReach(s: Snapshot): Map<string, Set<string>> {
    return reachOf(s, s.wirelessNetworks);
}

/** The active client networks that may reach each component, by the component's id, their names sorted. */
export function remoteAccess(s: Snapshot): Map<string, string[]> {
    const names = new Map(s.clientNetworks.map((n) => [n.id, n.name]));
    const out = new Map<string, string[]>();
    for (const [n, components] of clientReach(s))
        for (const c of components) out.set(c, [...(out.get(c) ?? []), names.get(n) ?? n]);
    for (const [c, ns] of out) out.set(c, sorted(ns));
    return out;
}

const needRank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };

/** What a set of reached components amounts to: their systems, the highest protection need among them, the very-high ones. */
export interface Reached {
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    readonly highest: ProtectionNeed | null;
    /** The reached components with a very-high need, as `System/component`, sorted. */
    readonly veryHigh: readonly string[];
}

/** A function from the reached components' ids to {@link Reached}, over one snapshot. */
export function reachedNeeds(s: Snapshot): (components: Iterable<string> | undefined) => Reached {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const rows = new Map(componentRows(s).map((c) => [c.id, c]));
    const needOf = (id: string): ProtectionNeed => {
        const p = rows.get(id)?.protection;
        if (!p) return 'Normal';
        const ranked = [p.confidentiality.need, p.integrity.need, p.availability.need].sort(
            (a, b) => needRank[b] - needRank[a],
        );
        return ranked[0] ?? 'Normal';
    };
    return (components) => {
        const reached = [...(components ?? [])];
        const systemIds = sorted(reached.map((c) => rows.get(c)?.systemId ?? ''));
        return {
            systems: sorted(systemIds.map((id) => systemNames.get(id) ?? id)),
            systemIds,
            highest: reached.map(needOf).sort((a, b) => needRank[b] - needRank[a])[0] ?? null,
            veryHigh: sorted(
                reached
                    .filter((c) => needOf(c) === 'VeryHigh')
                    .map((c) => `${rows.get(c)?.system ?? ''}/${rows.get(c)?.name ?? c}`),
            ),
        };
    };
}

export interface ClientNetworkRow {
    readonly id: string;
    readonly name: string;
    readonly trust: TrustLevel;
    readonly pool: readonly string[];
    /** Where its clients arrive: the site and the segment, by name. */
    readonly site: string;
    readonly segment: string;
    readonly mfa: boolean;
    /** The identity provider its clients sign in with (D-33): its name, empty when none is recorded, and its id. */
    readonly identityProvider: string;
    readonly identityProviderId: string | null;
    readonly clients: number | null;
    readonly provider: string;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: ClientNetworkState;
    /** What it names: segments and systems, by name. */
    readonly reachesSegments: readonly string[];
    readonly reachesSystems: readonly string[];
    /** The systems of every component it may reach, and their ids. */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The highest protection need among what it may reach (any of C, I, A); `null` when it reaches nothing. */
    readonly highest: ProtectionNeed | null;
    /** The firewall or VPN gateway its clients arrive at (D-38), by name; empty when not recorded. */
    readonly gatewayDevice: string;
    /** The components of very high need it may reach (C, I or A), as `System/component`, sorted. */
    readonly veryHigh: readonly string[];
}

/** Every client network, with what its clients may reach and the highest need among it (D-26). */
export function clientNetworkRows(s: Snapshot): ClientNetworkRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const segmentNames = new Map(s.segments.map((x) => [x.id, x.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const providerNames = new Map(s.identityProviders.map((x) => [x.id, x.name]));
    const reach = clientReach(s);
    const reached = reachedNeeds(s);
    return s.clientNetworks.map((n) => {
        const r = reached(reach.get(n.id));
        return {
            id: n.id,
            name: n.name,
            trust: n.trust,
            pool: n.pool,
            site: n.siteName ?? siteNames.get(n.site) ?? '',
            segment: n.segmentName ?? segmentNames.get(n.segment) ?? '',
            mfa: n.mfa,
            identityProvider: n.identityProvider
                ? (providerNames.get(n.identityProvider) ?? n.identityProviderName ?? '')
                : '',
            identityProviderId: n.identityProvider,
            clients: n.clients,
            provider: n.providerName ?? '',
            gatewayDevice: n.gatewayDeviceName ?? '',
            owner: n.teamName ?? '',
            ownerId: n.team,
            state: n.state,
            reachesSegments: sorted(n.reachesSegments.map((x) => segmentNames.get(x) ?? x)),
            reachesSystems: sorted(n.reachesSystems.map((x) => systemNames.get(x) ?? x)),
            ...r,
        };
    });
}

/** Exposures, widest first (the model's order, D-27); none recorded is internal only. */
export const exposures: readonly Exposure[] = ['Internet', 'Partners', 'Internal'];

export interface ExposedRow {
    readonly id: string;
    /** `System/component:interface`. */
    readonly label: string;
    /** What offers it: a component, or a device (D-63) when `device`. */
    readonly component: string;
    readonly componentId: string;
    readonly device: boolean;
    readonly system: string;
    readonly systemId: string;
    /** `HTTPS 443/TCP`. */
    readonly offers: string;
    readonly exposure: Exposure;
    readonly host: string;
    readonly hostId: string | null;
    readonly segment: string;
    readonly trust: TrustLevel | null;
    readonly site: string;
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
    /** Active links from active components that reach it. */
    readonly linksIn: number;
}

/** Every active interface of an active component reachable from the internet or partners (D-27): "what do we expose?" */
export function exposedRows(s: Snapshot): ExposedRow[] {
    const components = new Map(componentRows(s).map((c) => [c.id, c]));
    const hosts = new Map(s.hosts.filter((h) => h.state === 'Active').map((h) => [h.id, h]));
    const segments = new Map(s.segments.filter((x) => x.state === 'Active').map((x) => [x.id, x]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const activeComponents = activeEnds(s);
    const devices = new Map(deviceItemRows(s, '').map((d) => [d.id, d]));
    return s.interfaces.flatMap((i): ExposedRow[] => {
        const d = devices.get(i.offeredBy);
        if (d)
            return i.state !== 'Active' || !i.exposure || i.exposure === 'Internal' || d.state !== 'Active'
                ? []
                : [
                      {
                          id: i.id,
                          label: `${d.name}:${i.name}`,
                          component: d.name,
                          componentId: d.id,
                          device: true,
                          system: d.system,
                          systemId: d.systemId ?? '',
                          offers: offers(i),
                          exposure: i.exposure,
                          host: '',
                          hostId: null,
                          segment: d.segment,
                          trust: d.trust,
                          site: d.site,
                          confidentiality: d.protection.confidentiality.need,
                          integrity: d.protection.integrity.need,
                          availability: d.protection.availability.need,
                          linksIn: s.links.filter(
                              (l) => l.interface === i.id && l.state === 'Active' && activeComponents.has(l.source),
                          ).length,
                      },
                  ];
        const c = components.get(i.offeredBy);
        if (i.state !== 'Active' || !i.exposure || i.exposure === 'Internal' || c?.state !== 'Active') return [];
        const h = c.hostId ? hosts.get(c.hostId) : undefined;
        const x = h?.segment ? segments.get(h.segment) : undefined;
        const port = i.port === null ? '' : ` ${String(i.port)}${i.transport ? `/${i.transport.toUpperCase()}` : ''}`;
        return [
            {
                id: i.id,
                label: `${c.system}/${c.name}:${i.name}`,
                component: c.name,
                componentId: c.id,
                device: false,
                system: c.system,
                systemId: c.systemId,
                offers: `${i.protocol}${port}`,
                exposure: i.exposure,
                host: h?.name ?? '',
                hostId: h?.id ?? null,
                segment: x?.name ?? '',
                trust: x?.trust ?? null,
                site: h?.site ? (h.siteName ?? siteNames.get(h.site) ?? '') : '',
                confidentiality: c.protection.confidentiality.need,
                integrity: c.protection.integrity.need,
                availability: c.protection.availability.need,
                linksIn: s.links.filter(
                    (l) => l.interface === i.id && l.state === 'Active' && activeComponents.has(l.source),
                ).length,
            },
        ];
    });
}
