// D-99: the network plan derived from the interfaces. An automatic interface between two components (an application, a data
// store, a device, or an external system) needs the network between where they run: an application or data store runs on
// hosts, a host and a device are in segments, a segment is in a zone. So each interface becomes a required flow from the
// zones of its source to the zones of its target, and the flows that cross zones are what firewalls decide on (network 4).
// Worked out here: the server can't follow a list of hosts and their lists of segments (a rollup through a list of
// references, upstream suggestion 75); the overview works out its network to-dos the same way (D-100), and the page says so.
import type {
    ApplicationsRow,
    DataStoresRow,
    InterfacesRow,
    NetworkZonesRow,
    RuleCoverageRow,
    SegmentDevicesRow,
    SegmentHostsRow,
    SegmentsRow,
} from './api';

type Interface = Pick<
    InterfacesRow,
    | 'id'
    | 'name'
    | 'kind'
    | 'fromDevice'
    | 'fromApplication'
    | 'fromDataStore'
    | 'fromExternal'
    | 'toDevice'
    | 'toApplication'
    | 'toDataStore'
    | 'toExternal'
    | 'protocol'
    | 'ports'
    | 'state'
>;
type Component = Pick<ApplicationsRow | DataStoresRow, 'id' | 'name' | 'hosts' | 'state'>;
type Placed = Pick<SegmentHostsRow | SegmentDevicesRow, 'id' | 'name' | 'segments' | 'state'>;
type Segment = Pick<SegmentsRow, 'id' | 'name' | 'zone' | 'state'>;
type Zone = Pick<NetworkZonesRow, 'id' | 'name' | 'trust'>;

export interface PlanInput {
    readonly interfaces: readonly Interface[];
    readonly applications: readonly Component[];
    readonly dataStores: readonly Component[];
    readonly devices: readonly Placed[];
    readonly hosts: readonly Placed[];
    readonly segments: readonly Segment[];
    readonly zones: readonly Zone[];
}

/** The pseudo zone of an external system: outside the organisation's network. */
export const outside = 'outside';

/** A zone in the plan: one of the organisation's, or {@link outside}. */
export interface PlanZone {
    readonly id: string;
    readonly name: string;
    /** 0 outside, then 1 (untrusted) … 5 (very high), the order of the trust levels. */
    readonly rank: number;
}

/** An end of a flow: what it is, where it opens, and the zones it may be in (a host in several segments: each of them). */
export interface FlowEnd {
    readonly name: string;
    readonly href: string | null;
    readonly zones: readonly string[];
    readonly hosts: readonly string[];
    /** The segments it may be in, by id: a firewall rule may name one (D-100). */
    readonly segments: readonly string[];
}

/** How a flow meets the network. */
export type FlowReach = 'same-host' | 'within-zone' | 'crosses';

export interface Flow {
    readonly id: string;
    readonly name: string;
    readonly protocol: string | null;
    readonly ports: string | null;
    readonly from: FlowEnd;
    readonly to: FlowEnd;
    readonly reach: FlowReach;
    /** The zone pairs it crosses, from → to by zone id; empty unless it crosses. */
    readonly crossings: readonly (readonly [string, string])[];
    /** Whether one of its crossings goes into a zone of higher trust: what a firewall guards first. */
    readonly intoHigherTrust: boolean;
}

/** An interface whose end can't be placed, and why. */
export interface Unplaced {
    readonly id: string;
    readonly name: string;
    readonly end: string;
    readonly reason: 'no-host' | 'host-without-segment' | 'device-without-segment';
}

export interface NetworkPlan {
    /** The zones in the matrix, highest trust first, {@link outside} last; only those a flow names. */
    readonly zones: readonly PlanZone[];
    /** How many flows go from one zone to another, keyed `from→to` by zone id; a zone to itself too. */
    readonly matrix: ReadonlyMap<string, number>;
    readonly flows: readonly Flow[];
    readonly unplaced: readonly Unplaced[];
    /** Manual interfaces (file transfer, entry, e-mail, paper) are carried out by people, no network flow: left out. */
    readonly manual: number;
}

const ranks: Readonly<Record<Zone['trust'], number>> = { Untrusted: 1, Low: 2, Medium: 3, High: 4, VeryHigh: 5 };

export const cell = (from: string, to: string): string => `${from}→${to}`;

export function networkPlan(input: PlanInput): NetworkPlan {
    const live = <T extends { state: string }>(rows: readonly T[]) => rows.filter((r) => r.state !== 'Retired');
    const applications = new Map(live(input.applications).map((a) => [a.id, a]));
    const stores = new Map(live(input.dataStores).map((d) => [d.id, d]));
    const devices = new Map(live(input.devices).map((d) => [d.id, d]));
    const hosts = new Map(live(input.hosts).map((h) => [h.id, h]));
    const segments = new Map(live(input.segments).map((s) => [s.id, s]));
    const zones = new Map<string, PlanZone>(
        input.zones.map((z) => [z.id, { id: z.id, name: z.name, rank: ranks[z.trust] }]),
    );
    zones.set(outside, { id: outside, name: outside, rank: 0 });
    const zonesOf = (segmentIds: readonly string[]) =>
        [
            ...new Set(
                segmentIds.flatMap((s) => {
                    const zone = segments.get(s)?.zone;
                    return zone === undefined ? [] : [zone];
                }),
            ),
        ].sort();

    const unplaced: Unplaced[] = [];
    type Resolved = FlowEnd | null;
    const resolve = (i: Interface, side: 'from' | 'to'): Resolved => {
        const device = side === 'from' ? i.fromDevice : i.toDevice;
        const application = side === 'from' ? i.fromApplication : i.toApplication;
        const store = side === 'from' ? i.fromDataStore : i.toDataStore;
        const external = side === 'from' ? i.fromExternal : i.toExternal;
        if (external !== null) return { name: external, href: null, zones: [outside], hosts: [], segments: [] };
        if (device !== null) {
            const d = devices.get(device);
            if (d === undefined) return null;
            const z = zonesOf(d.segments);
            if (z.length === 0)
                unplaced.push({ id: i.id, name: i.name, end: d.name, reason: 'device-without-segment' });
            return z.length === 0
                ? null
                : { name: d.name, href: `#/devices/${d.id}`, zones: z, hosts: [], segments: [...d.segments] };
        }
        const component = application !== null ? applications.get(application) : stores.get(store ?? '');
        if (component === undefined) return null;
        const href = application !== null ? `#/applications/${component.id}` : `#/data-stores/${component.id}`;
        const on = component.hosts.flatMap((h) => {
            const host = hosts.get(h);
            return host === undefined ? [] : [host];
        });
        if (on.length === 0) {
            unplaced.push({ id: i.id, name: i.name, end: component.name, reason: 'no-host' });
            return null;
        }
        const bare = on.filter((h) => zonesOf(h.segments).length === 0);
        for (const h of bare) unplaced.push({ id: i.id, name: i.name, end: h.name, reason: 'host-without-segment' });
        if (bare.length > 0) return null;
        return {
            name: component.name,
            href,
            zones: zonesOf(on.flatMap((h) => h.segments)),
            hosts: on.map((h) => h.id).sort(),
            segments: [...new Set(on.flatMap((h) => h.segments))].sort(),
        };
    };

    const flows: Flow[] = [];
    const matrix = new Map<string, number>();
    const named = new Set<string>();
    const all = live(input.interfaces);
    for (const i of all.filter((x) => x.kind === 'Automatic')) {
        const from = resolve(i, 'from');
        const to = resolve(i, 'to');
        if (from === null || to === null) continue;
        const sameHost = from.hosts.length > 0 && from.hosts.some((h) => to.hosts.includes(h));
        const pairs = from.zones.flatMap((f) => to.zones.map((t) => [f, t] as const));
        const crossings = sameHost ? [] : pairs.filter(([f, t]) => f !== t);
        if (!sameHost)
            for (const [f, t] of pairs) {
                matrix.set(cell(f, t), (matrix.get(cell(f, t)) ?? 0) + 1);
                named.add(f).add(t);
            }
        flows.push({
            id: i.id,
            name: i.name,
            protocol: i.protocol,
            ports: i.ports,
            from,
            to,
            reach: sameHost ? 'same-host' : crossings.length > 0 ? 'crosses' : 'within-zone',
            crossings,
            intoHigherTrust: crossings.some(([f, t]) => (zones.get(t)?.rank ?? 0) > (zones.get(f)?.rank ?? 0)),
        });
    }
    const order: Readonly<Record<FlowReach, number>> = { crosses: 0, 'within-zone': 1, 'same-host': 2 };
    return {
        zones: [...named]
            .map((z) => zones.get(z))
            .filter((z): z is PlanZone => z !== undefined)
            .sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name)),
        matrix,
        flows: flows.sort(
            (a, b) =>
                order[a.reach] - order[b.reach] ||
                Number(b.intoHigherTrust) - Number(a.intoHigherTrust) ||
                a.name.localeCompare(b.name),
        ),
        unplaced: unplaced.sort((a, b) => a.name.localeCompare(b.name) || a.end.localeCompare(b.end)),
        manual: all.filter((x) => x.kind !== 'Automatic').length,
    };
}

// D-100: the firewall rules compared with the plan. A rule lets a crossing through when it allows, its source covers the
// crossing's source zone and its destination the target zone (any; outside for an external system; the zone; a segment the
// end is in, of that zone), and it serves the interface, opens every port, or opens the interface's ports. A crossing no rule
// lets through and an allowing rule that lets no crossing through are to-dos, worked out here like the plan itself.
type Rule = Pick<
    RuleCoverageRow,
    | 'id'
    | 'name'
    | 'firewall'
    | 'action'
    | 'sourceScope'
    | 'sourceZone'
    | 'sourceSegment'
    | 'destinationScope'
    | 'destinationZone'
    | 'destinationSegment'
    | 'ports'
    | 'serves'
    | 'state'
>;

/** A zone crossing of a flow that no rule lets through. */
export interface Gap {
    readonly flowId: string;
    readonly flowName: string;
    readonly from: string;
    readonly to: string;
}

export interface Coverage {
    /** The rules that let each crossing through, by `flow id` and {@link cell}. */
    readonly rules: ReadonlyMap<string, readonly Rule[]>;
    readonly gaps: readonly Gap[];
    /** Allowing rules no crossing of the plan needs. */
    readonly unneeded: readonly Rule[];
}

export const crossingKey = (flowId: string, from: string, to: string): string => `${flowId} ${cell(from, to)}`;

const normalPorts = (ports: string | null): string | null =>
    ports === null ? null : ports.replace(/\s+/g, '').toLowerCase();

export function coverage(
    plan: NetworkPlan,
    rules: readonly Rule[],
    segments: readonly Pick<SegmentsRow, 'id' | 'zone'>[],
): Coverage {
    const zoneOf = new Map(segments.map((s) => [s.id, s.zone]));
    const allowing = rules.filter((r) => r.state === 'Active' && r.action === 'Allow');
    const covers = (
        scope: Rule['sourceScope'],
        zone: string | null,
        segment: string | null,
        crossingZone: string,
        end: FlowEnd,
    ): boolean => {
        switch (scope) {
            case 'Any':
                return true;
            case 'Outside':
                return crossingZone === outside;
            case 'InZone':
                return zone === crossingZone;
            case 'InSegment':
                return segment !== null && end.segments.includes(segment) && zoneOf.get(segment) === crossingZone;
        }
    };
    const found = new Map<string, Rule[]>();
    const used = new Set<string>();
    const gaps: Gap[] = [];
    for (const f of plan.flows)
        for (const [from, to] of f.crossings) {
            const letting = allowing.filter(
                (r) =>
                    covers(r.sourceScope, r.sourceZone, r.sourceSegment, from, f.from) &&
                    covers(r.destinationScope, r.destinationZone, r.destinationSegment, to, f.to) &&
                    (r.serves.includes(f.id) || r.ports === null || normalPorts(r.ports) === normalPorts(f.ports)),
            );
            found.set(crossingKey(f.id, from, to), letting);
            for (const r of letting) used.add(r.id);
            if (letting.length === 0) gaps.push({ flowId: f.id, flowName: f.name, from, to });
        }
    return {
        rules: found,
        gaps,
        unneeded: allowing.filter((r) => !used.has(r.id)).sort((a, b) => a.name.localeCompare(b.name)),
    };
}
