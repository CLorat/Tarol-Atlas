// Required openings (D-28, ADR-006 E-22): the firewall openings the landscape needs, derived from its links, interfaces,
// hosts and segments, as the prototype's RequiredFlows derives its flows (src/Tarol.Atlas.Analysis/Views.cs): each active
// link maps to its ends' endpoints (the hosts the components run on; a component on no host is its own endpoint), one
// opening per source endpoint, target endpoint, protocol and port, the links as its reason; an opening on one endpoint is
// none. It goes through a firewall when it crosses a segment boundary (the prototype's "filtered"); without a rule base
// (not wanted, ADR-006) there is no allowed/missing/denied status. A client network (D-26) needs an opening from its pool to
// every interface it may reach. Addresses are the segments' ranges (no IP addresses: no IPAM). Pure, unit-tested in
// openings.test.ts. Since D-38 an opening through a firewall names the firewalls it passes: those that separate its source's
// or its target's segment, and the device a client network arrives at; the members of one HA group (D-39) are one entry.
// A device (D-62) is an endpoint of its own, in its own segment (D-63): "what can reach the OT segment?" is the openings into it.
// A wireless network (D-41) needs openings as a client network does, from the segment its clients drop into.
import type { HaMode, Transport, TrustLevel } from './api';
import type { Snapshot } from './landscape';
import { clientReach, trustRank, wirelessReach, type Crossing } from './network';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** Whether an opening passes a segment boundary: yes, no (inside one segment), or unknown (an end in no known segment). */
export type Firewall = 'yes' | 'no' | 'unknown';

export interface OpeningRow {
    readonly id: string;
    /** The source: a host's name, a component on no host (`System/component`), a device (D-62), or a client network. */
    readonly from: string;
    readonly fromSegment: string;
    readonly fromTrust: TrustLevel | null;
    /** The source's addresses: its segment's ranges, a client network's pool. */
    readonly sources: readonly string[];
    readonly to: string;
    readonly toSegment: string;
    readonly toTrust: TrustLevel | null;
    readonly destinations: readonly string[];
    readonly protocol: string;
    readonly port: number | null;
    readonly transport: Transport | null;
    readonly firewall: Firewall;
    /** How it crosses trust levels; `null` when an end's level is unknown. */
    readonly crossing: Crossing | null;
    /** Why it is needed: the links (`System/a → System/b`), or `remote access: <client network>`. */
    readonly reasons: readonly string[];
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The client network it is for, if it is one's. */
    readonly remote: string | null;
    /** The firewalls it passes (D-38): an HA group (D-39) once, a firewall in none on its own; empty when none is recorded. */
    readonly through: readonly Passing[];
}

/** A firewall an opening passes, or the HA group whose members it is. */
export interface Passing {
    /** The group's or the device's id. */
    readonly id: string;
    readonly name: string;
    /** The group's mode; `null` for a firewall in no group. */
    readonly mode: HaMode | null;
    /** The member devices' ids (one for a firewall in no group). */
    readonly devices: readonly string[];
}

interface End {
    readonly key: string;
    readonly name: string;
    readonly segment:
        | { readonly id: string; readonly name: string; readonly trust: TrustLevel; readonly cidrs: readonly string[] }
        | undefined;
}

const crossingOf = (a: TrustLevel | null, b: TrustLevel | null, same: boolean): Crossing | null => {
    if (same) return 'inside';
    if (!a || !b) return null;
    const step = trustRank(b) - trustRank(a);
    return step > 0 ? 'up' : step < 0 ? 'down' : 'level';
};

/** Every opening the active links and the active client networks need. */
export function openingRows(s: Snapshot): OpeningRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const hosts = new Map(s.hosts.filter((h) => h.state === 'Active').map((h) => [h.id, h]));
    const segments = new Map(s.segments.filter((x) => x.state === 'Active').map((x) => [x.id, x]));
    const components = new Map(s.components.filter((c) => c.state === 'Active').map((c) => [c.id, c]));
    // a device (D-62) is its own endpoint: its segment and site stand in for a host's
    const things = new Map(s.devices.filter((d) => d.state === 'Active').map((d) => [d.id, d]));
    const interfaces = new Map(s.interfaces.map((i) => [i.id, i]));
    const label = (id: string): string => {
        const c = components.get(id);
        return c ? `${systemNames.get(c.system) ?? c.system}/${c.name}` : (things.get(id)?.name ?? id);
    };
    const systemOf = (id: string): string => components.get(id)?.system ?? things.get(id)?.system ?? '';
    const live = (id: string): boolean => components.has(id) || things.has(id);
    // a component's endpoint: its active host, else itself; a device's: itself, in its own segment
    const endOf = (id: string): End => {
        const d = things.get(id);
        if (d) return { key: `device:${id}`, name: d.name, segment: d.segment ? segments.get(d.segment) : undefined };
        const c = components.get(id);
        const h = c?.host ? hosts.get(c.host) : undefined;
        if (!h) return { key: `component:${id}`, name: label(id), segment: undefined };
        const x = h.segment ? segments.get(h.segment) : undefined;
        return { key: `host:${h.id}`, name: h.name, segment: x };
    };

    // the active firewalls by the segments they separate, and what to call them: their HA group, or themselves
    const groups = new Map(s.haGroups.filter((g) => g.state === 'Active').map((g) => [g.id, g]));
    const firewalls = s.networkDevices.filter((d) => d.state === 'Active' && d.kind === 'Firewall');
    const devices = new Map(s.networkDevices.filter((d) => d.state === 'Active').map((d) => [d.id, d]));
    const separating = (segment: string | null): string[] =>
        segment ? firewalls.filter((d) => d.separates.includes(segment)).map((d) => d.id) : [];
    const passing = (ids: Iterable<string>): Passing[] => {
        const out = new Map<string, { id: string; name: string; mode: HaMode | null; devices: string[] }>();
        for (const id of ids) {
            const d = devices.get(id);
            if (!d) continue;
            const g = d.haGroup ? groups.get(d.haGroup) : undefined;
            const key = g?.id ?? d.id;
            const entry = out.get(key) ?? { id: key, name: g?.name ?? d.name, mode: g?.mode ?? null, devices: [] };
            if (!entry.devices.includes(d.id)) entry.devices.push(d.id);
            out.set(key, entry);
        }
        return [...out.values()].sort((a, b) => byText(a.name, b.name));
    };

    const rows = new Map<
        string,
        { row: Omit<OpeningRow, 'reasons' | 'systems' | 'systemIds'>; reasons: string[]; systems: string[] }
    >();
    const add = (
        from: {
            key: string;
            name: string;
            segment: string;
            trust: TrustLevel | null;
            cidrs: readonly string[];
            segmentId: string | null;
        },
        to: End,
        i: { protocol: string; port: number | null; transport: Transport | null },
        reason: string,
        systems: readonly string[],
        remote: string | null,
        // the firewalls it passes besides those separating its segments: a client network's gateway device
        via: readonly string[] = [],
        // the segment its source really sits in, for a client network its gateway's
        fromSegmentId: string | null = from.segmentId,
    ): void => {
        if (from.key === to.key) return;
        const id = `${from.key}>${to.key}|${i.protocol}|${String(i.port ?? '')}|${i.transport ?? ''}`;
        const toTrust = to.segment?.trust ?? null;
        const same = from.segmentId !== null && from.segmentId === (to.segment?.id ?? null);
        const firewall: Firewall = same ? 'no' : from.segmentId && to.segment ? 'yes' : 'unknown';
        const through =
            firewall === 'no'
                ? []
                : passing([
                      ...via,
                      ...(via.length > 0 ? [] : separating(fromSegmentId)),
                      ...separating(to.segment?.id ?? null),
                  ]);
        const entry = rows.get(id) ?? {
            row: {
                id,
                from: from.name,
                fromSegment: from.segment,
                fromTrust: from.trust,
                sources: from.cidrs,
                to: to.name,
                toSegment: to.segment?.name ?? '',
                toTrust,
                destinations: to.segment?.cidrs ?? [],
                protocol: i.protocol,
                port: i.port,
                transport: i.transport,
                firewall,
                crossing: crossingOf(from.trust, toTrust, same),
                remote,
                through,
            },
            reasons: [],
            systems: [],
        };
        entry.reasons.push(reason);
        entry.systems.push(...systems);
        rows.set(id, entry);
    };

    for (const l of s.links) {
        const i = interfaces.get(l.interface);
        if (l.state !== 'Active' || !i || !live(l.source) || !live(l.target)) continue;
        const a = endOf(l.source);
        add(
            {
                key: a.key,
                name: a.name,
                segment: a.segment?.name ?? '',
                trust: a.segment?.trust ?? null,
                cidrs: a.segment?.cidrs ?? [],
                segmentId: a.segment?.id ?? null,
            },
            endOf(l.target),
            i,
            `${label(l.source)} → ${label(l.target)}`,
            [systemOf(l.source), systemOf(l.target)],
            null,
        );
    }

    // remote access: from the client network's pool to every active interface of what it may reach
    const reach = clientReach(s);
    for (const n of s.clientNetworks) {
        const reached = reach.get(n.id);
        if (!reached) continue;
        const gateway = segments.get(n.segment);
        for (const i of s.interfaces)
            if (i.state === 'Active' && reached.has(i.offeredBy))
                add(
                    {
                        key: `clients:${n.id}`,
                        name: n.name,
                        segment: gateway?.name ?? '',
                        trust: n.trust,
                        cidrs: n.pool,
                        // its own network: every opening it needs passes the VPN gateway's firewall
                        segmentId: `clients:${n.id}`,
                    },
                    endOf(i.offeredBy),
                    i,
                    `remote access: ${n.name}`,
                    [systemOf(i.offeredBy)],
                    n.name,
                    n.gatewayDevice ? [n.gatewayDevice] : [],
                    n.segment,
                );
    }

    // wireless: from the segment an SSID drops its clients into to every active interface of what it may reach (D-41)
    const air = wirelessReach(s);
    for (const n of s.wirelessNetworks) {
        const reached = air.get(n.id);
        const into = segments.get(n.segment);
        if (!reached) continue;
        for (const i of s.interfaces)
            if (i.state === 'Active' && reached.has(i.offeredBy))
                add(
                    {
                        key: `wireless:${n.id}`,
                        name: `Wi-Fi ${n.ssid}`,
                        segment: into?.name ?? '',
                        trust: n.trust,
                        cidrs: into?.cidrs ?? [],
                        segmentId: n.segment,
                    },
                    endOf(i.offeredBy),
                    i,
                    `wireless: ${n.ssid}`,
                    [components.get(i.offeredBy)?.system ?? ''],
                    `Wi-Fi ${n.ssid}`,
                );
    }

    return [...rows.values()]
        .map(({ row, reasons, systems }) => {
            const systemIds = sorted(systems.filter((x) => x !== ''));
            return {
                ...row,
                reasons: sorted(reasons),
                systems: sorted(systemIds.map((x) => systemNames.get(x) ?? x)),
                systemIds,
            };
        })
        .sort((a, b) => byText(`${a.from} ${a.to} ${a.protocol}`, `${b.from} ${b.to} ${b.protocol}`));
}
