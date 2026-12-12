// The network (D-24 and on, ADR-006 §2.5): the rows of the Sites and Site connections lists, computed over the snapshot like
// the other lists (landscape.ts says why). A site lists the active hosts at it and the systems running there; a site
// connection lists the active links it carries (between components on hosts at its two sites) and the other active
// connections between the same sites, so "the VPN to Hamburg is down: what is affected?" is one row. Pure functions,
// unit-tested in network.test.ts.
import type { SiteConnectionKind, SiteConnectionState, SiteKind, SiteState } from './api';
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
