// The network (D-24 and on, ADR-006 §2.5): the rows of the Sites and Site connections lists, computed over the snapshot like
// the other lists (landscape.ts says why). A site lists the active hosts at it and the systems running there; a site
// connection lists the active links it carries (between components on hosts at its two sites) and the other active
// connections between the same sites, so "the VPN to Hamburg is down: what is affected?" is one row. A segment (D-25) lists
// its hosts and the segments its links come from and go to; a link that crosses from a lower trust level into a higher
// one is marked `up` (a column and the network view show it; never a finding, D-22). Pure functions, unit-tested in
// network.test.ts.
import type { SegmentState, SiteConnectionKind, SiteConnectionState, SiteKind, SiteState, TrustLevel } from './api';
import type { Snapshot } from './landscape';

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
    readonly owner: string;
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
    return out;
}

/** Every site, with the active hosts at it, their systems and the sites it is connected to. */
export function siteRows(s: Snapshot): SiteRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const at = placed(s);
    const active = s.siteConnections.filter((c) => c.state === 'Active');
    return s.sites.map((site) => {
        const systemIds = sorted([...at.values()].filter((p) => p.site === site.id).map((p) => p.system));
        return {
            id: site.id,
            name: site.name,
            kind: site.kind,
            location: site.location ?? '',
            provider: site.providerName ?? '',
            owner: site.owner ?? '',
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
        const systemIds = sorted(carried.flatMap((x) => x.systems));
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
    readonly owner: string;
    readonly state: SegmentState;
    /** Active hosts in it, sorted. */
    readonly hosts: readonly string[];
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
    const active = new Set(s.components.filter((c) => c.state === 'Active').map((c) => c.id));
    const crossingLinks = s.links.filter((l) => l.state === 'Active' && active.has(l.source) && active.has(l.target));
    return s.segments.map((x) => {
        const systemIds = sorted(s.components.filter((c) => of.get(c.id)?.id === x.id).map((c) => c.system));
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
            owner: x.owner ?? '',
            state: x.state,
            hosts: sorted(s.hosts.filter((h) => h.segment === x.id && h.state === 'Active').map((h) => h.name)),
            systems: sorted(systemIds.map((id) => systemNames.get(id) ?? id)),
            systemIds,
            reachedFrom: sorted(into.flatMap((l) => of.get(l.source)?.name ?? [])),
            fromLowerTrust: into.filter((l) => crossings.get(l.id)?.crossing === 'up').length,
            reaches: sorted(out.flatMap((l) => of.get(l.target)?.name ?? [])),
        };
    });
}
