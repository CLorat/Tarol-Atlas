// D-96: the physical topology per site. A link starts at a port of network equipment and ends at one other piece of
// equipment, a host or a device. Which site a piece of equipment is at is where its space is (a rack in a room at a site),
// which a list can't follow (a column copied through two references), so the page works it out here from the lists.
import type { DevicesRow, EquipmentListRow, HostsRow, SegmentsRow, SitesRow, SpacesRow, TopologyLinksRow } from './api';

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
type Equipment = Pick<EquipmentListRow, 'id' | 'name' | 'kind' | 'space' | 'state'>;
type Named = Pick<HostsRow | DevicesRow, 'id' | 'name'>;
type Segment = Pick<SegmentsRow, 'id' | 'name' | 'vlan'>;
type Space = Pick<SpacesRow, 'id' | 'site'>;
type Site = Pick<SitesRow, 'id' | 'name'>;

export interface TopologyInput {
    readonly links: readonly Link[];
    readonly equipment: readonly Equipment[];
    readonly hosts: readonly Named[];
    readonly devices: readonly Named[];
    readonly segments: readonly Segment[];
    readonly spaces: readonly Space[];
    readonly sites: readonly Site[];
}

/** The other end of a link, as seen from a piece of network equipment. */
export interface End {
    readonly name: string;
    readonly href: string;
}

/** One link as seen from a piece of network equipment: its own port, the other end and its port, what it carries. */
export interface Port {
    readonly linkId: string;
    readonly linkName: string;
    readonly port: string | null;
    readonly other: End;
    readonly otherPort: string | null;
    readonly speed: Link['speed'];
    readonly mode: Link['mode'];
    /** The VLANs carried, by name with their id: `HAM-SRV (20)`. */
    readonly vlans: readonly string[];
    /** Whether another link backs it up, or it backs another up. */
    readonly redundant: boolean;
}

/** A piece of network equipment with what it hangs off, its partners and what hangs off it. */
export interface Node {
    readonly id: string;
    readonly name: string;
    readonly kind: Equipment['kind'];
    readonly uplinks: readonly Port[];
    readonly peers: readonly Port[];
    readonly connected: readonly Port[];
}

/** A site's network equipment; `site` null for equipment in no space. */
export interface SiteTopology {
    readonly site: Site | null;
    readonly nodes: readonly Node[];
}

const networkKinds: ReadonlySet<Equipment['kind']> = new Set(['Switch', 'Router', 'Firewall', 'LoadBalancer']);
const byPort = (a: Port, b: Port) =>
    (a.port ?? '').localeCompare(b.port ?? '', undefined, { numeric: true }) ||
    a.other.name.localeCompare(b.other.name);

/**
 * Every site's network equipment in use (switches, routers, firewalls, load balancers, and any other that a link starts at),
 * each with its connected links sorted into three: what it hangs off (its uplinks, and an edge port of another that serves
 * it), its redundant partners, and what hangs off it (its edge ports, and another's uplink to it). Sites in name order,
 * equipment in no space last.
 */
export function topology(input: TopologyInput): readonly SiteTopology[] {
    const links = input.links.filter((l) => l.state === 'Active');
    const equipment = new Map(input.equipment.map((e) => [e.id, e]));
    const hosts = new Map(input.hosts.map((h) => [h.id, h.name]));
    const devices = new Map(input.devices.map((d) => [d.id, d.name]));
    const segments = new Map(
        input.segments.map((s) => [s.id, s.vlan === null ? s.name : `${s.name} (${String(s.vlan)})`]),
    );
    const siteOfSpace = new Map(input.spaces.map((s) => [s.id, s.site]));
    const sites = new Map(input.sites.map((s) => [s.id, s]));
    const backedUp = new Set(links.flatMap((l) => (l.redundantWith === null ? [] : [l.id, l.redundantWith])));

    const equipmentEnd = (id: string): End => ({
        name: equipment.get(id)?.name ?? id,
        href: `#/equipment/${id}`,
    });
    const toEnd = (l: Link): End =>
        l.toEquipment !== null
            ? equipmentEnd(l.toEquipment)
            : l.toHost !== null
              ? { name: hosts.get(l.toHost) ?? l.toHost, href: `#/hosts/${l.toHost}` }
              : { name: devices.get(l.toDevice ?? '') ?? l.toDevice ?? '', href: `#/devices/${l.toDevice ?? ''}` };
    const port = (l: Link, from: boolean): Port => ({
        linkId: l.id,
        linkName: l.name,
        port: from ? l.fromPort : l.toPort,
        other: from ? toEnd(l) : equipmentEnd(l.fromEquipment),
        otherPort: from ? l.toPort : l.fromPort,
        speed: l.speed,
        mode: l.mode,
        vlans: l.segments.map((s) => segments.get(s) ?? s),
        redundant: backedUp.has(l.id),
    });

    const starts = new Set(links.map((l) => l.fromEquipment));
    const network = input.equipment.filter(
        (e) => e.state !== 'Retired' && (networkKinds.has(e.kind) || starts.has(e.id)),
    );
    const nodes = network.map((e): Node & { site: string | null } => {
        const from = links.filter((l) => l.fromEquipment === e.id);
        const to = links.filter((l) => l.toEquipment === e.id);
        return {
            id: e.id,
            name: e.name,
            kind: e.kind,
            site: e.space === null ? null : (siteOfSpace.get(e.space) ?? null),
            uplinks: [
                ...from.filter((l) => l.purpose === 'Uplink').map((l) => port(l, true)),
                ...to.filter((l) => l.purpose === 'Edge').map((l) => port(l, false)),
            ].sort(byPort),
            peers: [
                ...from.filter((l) => l.purpose === 'Peer').map((l) => port(l, true)),
                ...to.filter((l) => l.purpose === 'Peer').map((l) => port(l, false)),
            ].sort(byPort),
            connected: [
                ...from.filter((l) => l.purpose === 'Edge').map((l) => port(l, true)),
                ...to.filter((l) => l.purpose === 'Uplink').map((l) => port(l, false)),
            ].sort(byPort),
        };
    });

    const groups = new Map<string | null, Node[]>();
    for (const { site, ...node } of nodes) groups.set(site, [...(groups.get(site) ?? []), node]);
    return [...groups.entries()]
        .map(([site, list]) => ({
            site: site === null ? null : (sites.get(site) ?? { id: site, name: site }),
            nodes: list.sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .sort((a, b) => (a.site === null ? 1 : b.site === null ? -1 : a.site.name.localeCompare(b.site.name)));
}
