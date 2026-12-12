// Required openings (D-28, ADR-006 E-22): the firewall openings the landscape needs, derived from its links, interfaces,
// hosts and segments, as the prototype's RequiredFlows derives its flows (src/Tarol.Atlas.Analysis/Views.cs): each active
// link maps to its ends' endpoints (the hosts the components run on; a component on no host is its own endpoint), one
// opening per source endpoint, target endpoint, protocol and port, the links as its reason; an opening on one endpoint is
// none. It goes through a firewall when it crosses a segment boundary (the prototype's "filtered"); without a rule base
// (not wanted, ADR-006) there is no allowed/missing/denied status. A client network (D-26) needs an opening from its pool to
// every interface it may reach. Addresses are the segments' ranges (no IP addresses: no IPAM). Pure, unit-tested in
// openings.test.ts.
import type { Transport, TrustLevel } from './api';
import type { Snapshot } from './landscape';
import { clientReach, trustRank, type Crossing } from './network';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** Whether an opening passes a segment boundary: yes, no (inside one segment), or unknown (an end in no known segment). */
export type Firewall = 'yes' | 'no' | 'unknown';

export interface OpeningRow {
    readonly id: string;
    /** The source: a host's name, a component on no host (`System/component`), or a client network. */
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
    const interfaces = new Map(s.interfaces.map((i) => [i.id, i]));
    const label = (id: string): string => {
        const c = components.get(id);
        return c ? `${systemNames.get(c.system) ?? c.system}/${c.name}` : id;
    };
    // a component's endpoint: its active host, else itself
    const endOf = (id: string): End => {
        const c = components.get(id);
        const h = c?.host ? hosts.get(c.host) : undefined;
        if (!h) return { key: `component:${id}`, name: label(id), segment: undefined };
        const x = h.segment ? segments.get(h.segment) : undefined;
        return { key: `host:${h.id}`, name: h.name, segment: x };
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
    ): void => {
        if (from.key === to.key) return;
        const id = `${from.key}>${to.key}|${i.protocol}|${String(i.port ?? '')}|${i.transport ?? ''}`;
        const toTrust = to.segment?.trust ?? null;
        const same = from.segmentId !== null && from.segmentId === (to.segment?.id ?? null);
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
                firewall: same ? 'no' : from.segmentId && to.segment ? 'yes' : 'unknown',
                crossing: crossingOf(from.trust, toTrust, same),
                remote,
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
        if (l.state !== 'Active' || !i || !components.has(l.source) || !components.has(l.target)) continue;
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
            [components.get(l.source)?.system ?? '', components.get(l.target)?.system ?? ''],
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
            if (i.state === 'Active' && reached.has(i.component))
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
                    endOf(i.component),
                    i,
                    `remote access: ${n.name}`,
                    [components.get(i.component)?.system ?? ''],
                    n.name,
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
