// "What is affected?" (ADR-006 E-1, catalogue D-46): from any starting item (a host, a site, a line, a segment, a client
// network, an identity provider, a framework major, a patch window, a system, a component, or several of them), every system
// it takes down or cuts off, directly and down every chain of links (the map's "what needs it", V3), most critical first.
// A start kind is a resolver in a registry, so items the model gains later (network devices) plug in with
// `registerImpactStart`. Devices (D-62) are ends like components (D-63): down with their site, segment, window or system, a
// start of their own, and a link in the chain. Computed over the snapshot like the lists (landscape.ts says why). Pure functions, unit-tested in
// impact.test.ts.
import type { ProtectionNeed, RecoveryObjective } from './api';
import { needRank, recoveryRank, type Snapshot } from './landscape';
import { neighbourhood } from './map/landscape-graph';
import { whenDown } from './devices';
import { clientReach } from './network';
import { partsTouched } from './subsystems';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** A starting item: its kind (`host`, `component`, … or a kind registered later) and its id. */
export interface Start {
    readonly kind: string;
    readonly id: string;
}

/** What a starting item takes out by itself, before the links carry it further. */
export interface Origin {
    /** Its name as the summary says it (`app-fra1-01`, `.NET 8`). */
    readonly name: string;
    /** Active components that go down with it. */
    readonly down: readonly string[];
    /** Active links it cuts (a line between two sites, an account in an identity provider): their sources lose them. */
    readonly cut?: readonly string[];
    /** Systems people can't sign in to any more (an identity provider). */
    readonly signIn?: readonly string[];
    /** Active components its clients can't reach any more (a client network). */
    readonly remote?: readonly string[];
    /** Network devices it takes down (D-38): their firewalls' cuts are worked out over every start together, so an HA pair
     * taken down by two starts is seen as down. */
    readonly devices?: readonly string[];
}

/** Resolves a start of one kind; `undefined` for an id the snapshot doesn't know. */
export type StartResolver = (s: Snapshot, id: string) => Origin | undefined;

const resolvers = new Map<string, StartResolver>();

/** Adds a start kind (a network device, say), or replaces one. */
export function registerImpactStart(kind: string, resolve: StartResolver): void {
    resolvers.set(kind, resolve);
}

/** The start kinds known, in registration order. */
export function startKinds(): string[] {
    return [...resolvers.keys()];
}

const activeOn = (s: Snapshot, hosts: ReadonlySet<string>): string[] =>
    s.components.filter((c) => c.state === 'Active' && c.host !== null && hosts.has(c.host)).map((c) => c.id);
const activeHosts = (s: Snapshot, where: (h: Snapshot['hosts'][number]) => boolean): Set<string> =>
    new Set(s.hosts.filter((h) => h.state === 'Active' && where(h)).map((h) => h.id));
// the active devices (D-62) a start takes down by itself: they sit at the site, in the segment, are patched in the window
const activeDevices = (s: Snapshot, where: (d: Snapshot['devices'][number]) => boolean): string[] =>
    s.devices.filter((d) => d.state === 'Active' && where(d)).map((d) => d.id);

registerImpactStart('host', (s, id) => {
    const h = s.hosts.find((x) => x.id === id);
    return h && { name: h.name, down: activeOn(s, new Set([id])) };
});
registerImpactStart('site', (s, id) => {
    const site = s.sites.find((x) => x.id === id);
    return (
        site && {
            name: site.name,
            down: [
                ...activeOn(
                    s,
                    activeHosts(s, (h) => h.site === id),
                ),
                ...activeDevices(s, (d) => d.site === id),
            ],
        }
    );
});
registerImpactStart('segment', (s, id) => {
    const segment = s.segments.find((x) => x.id === id);
    return (
        segment && {
            name: segment.name,
            down: [
                ...activeOn(
                    s,
                    activeHosts(s, (h) => h.segment === id),
                ),
                ...activeDevices(s, (d) => d.segment === id),
            ],
        }
    );
});
// the firewalls among `down` (D-38) cut the active links between two segments they separate, unless another active member
// of their HA group (D-39) stays up and takes over
function firewallCuts(s: Snapshot, down: ReadonlySet<string>): string[] {
    const devices = s.networkDevices.filter((d) => d.state === 'Active');
    const out = devices.filter(
        (d) =>
            down.has(d.id) &&
            d.kind === 'Firewall' &&
            !devices.some((o) => o.id !== d.id && d.haGroup !== null && o.haGroup === d.haGroup && !down.has(o.id)),
    );
    if (out.length === 0) return [];
    const segmentOf = new Map(s.hosts.filter((h) => h.state === 'Active').map((h) => [h.id, h.segment]));
    const at = new Map([
        ...s.components
            .filter((c) => c.state === 'Active')
            .map((c): [string, string | null | undefined] => [c.id, segmentOf.get(c.host ?? '')]),
        // a device sits in its own segment (D-62)
        ...s.devices
            .filter((d) => d.state === 'Active')
            .map((d): [string, string | null | undefined] => [d.id, d.segment]),
    ]);
    return s.links
        .filter((l) => {
            const from = at.get(l.source);
            const to = at.get(l.target);
            return (
                l.state === 'Active' &&
                !!from &&
                !!to &&
                from !== to &&
                out.some((f) => f.separates.includes(from) && f.separates.includes(to))
            );
        })
        .map((l) => l.id);
}

// a patch window takes down its hosts' components, its firewalls cut what they separate, and what loses connectivity
// behind its switches goes down (its devices are taken with every other start's)
registerImpactStart('patchWindow', (s, id) => {
    const w = s.maintenanceWindows.find((x) => x.id === id);
    const devices = new Set(s.networkDevices.filter((d) => d.patchWindow === id).map((d) => d.id));
    return (
        w && {
            name: w.name,
            down: [
                ...activeOn(
                    s,
                    activeHosts(s, (h) => h.patchWindow === id),
                ),
                ...activeDevices(s, (d) => d.patchWindow === id),
            ],
            devices: [...devices],
        }
    );
});
// a network device (D-38): a firewall cuts the links between the segments it separates, unless its HA partner takes over;
// the hosts that lose connectivity (on it, or on a switch cut off behind it, D-40) take their components down. Both are
// worked out over the devices of every start together (`impactOf`), so a redundant pair is down only when both are.
registerImpactStart('networkDevice', (s, id) => {
    const d = s.networkDevices.find((x) => x.id === id);
    return d && { name: d.name, down: [], devices: [id] };
});
// a line between two sites cuts the links between components at its two sites, unless another active line joins them
registerImpactStart('siteConnection', (s, id) => {
    const c = s.siteConnections.find((x) => x.id === id);
    if (!c) return undefined;
    const pair = (a: string, b: string): string => [a, b].sort().join('|');
    const own = pair(c.site, c.peer);
    const other = s.siteConnections.some((o) => o.id !== id && o.state === 'Active' && pair(o.site, o.peer) === own);
    const siteOf = new Map(s.hosts.filter((h) => h.state === 'Active').map((h) => [h.id, h.site]));
    const at = new Map([
        ...s.components
            .filter((x) => x.state === 'Active' && x.host)
            .map((x): [string, string | null] => [x.id, siteOf.get(x.host ?? '') ?? null]),
        // a device is at its own site (D-62)
        ...s.devices.filter((d) => d.state === 'Active').map((d): [string, string | null] => [d.id, d.site]),
    ]);
    const cut =
        c.state !== 'Active' || other
            ? []
            : s.links
                  .filter((l) => {
                      const from = at.get(l.source);
                      const to = at.get(l.target);
                      return l.state === 'Active' && from && to && from !== to && pair(from, to) === own;
                  })
                  .map((l) => l.id);
    return { name: c.name, down: [], cut };
});
// a client network's clients lose what it reaches
registerImpactStart('clientNetwork', (s, id) => {
    const n = s.clientNetworks.find((x) => x.id === id);
    return n && { name: n.name, down: [], remote: [...(clientReach(s).get(id) ?? [])] };
});
// an identity provider: people can't sign in where it is the way in, links authenticating with its accounts fail, and
// the client networks signing in through it are closed
registerImpactStart('identityProvider', (s, id) => {
    const p = s.identityProviders.find((x) => x.id === id);
    if (!p) return undefined;
    const accounts = new Set(
        s.accounts.filter((a) => a.identityProvider === id && a.state === 'Active').map((a) => a.id),
    );
    const reach = clientReach(s);
    return {
        name: p.name,
        down: [],
        signIn: sorted(s.signIns.filter((x) => x.identityProvider === id && x.state === 'Active').map((x) => x.system)),
        cut: s.links
            .filter((l) => l.state === 'Active' && l.account !== null && accounts.has(l.account))
            .map((l) => l.id),
        remote: s.clientNetworks
            .filter((n) => n.identityProvider === id && n.state === 'Active')
            .flatMap((n) => [...(reach.get(n.id) ?? [])]),
    };
});
// a framework's major (`<framework id>/<major>`): the active components that use it, and for an operating system those on
// the active hosts that run it (patching it restarts them)
registerImpactStart('major', (s, id) => {
    const cut = id.indexOf('/');
    const framework = s.frameworks.find((f) => f.id === id.slice(0, cut));
    const major = id.slice(cut + 1);
    if (!framework || cut < 0) return undefined;
    const hosts = activeHosts(s, (h) => h.operatingSystem === framework.id && h.osVersion === major);
    const using = s.components.filter(
        (c) => c.state === 'Active' && c.frameworks.some((u) => u.framework === framework.id && u.major === major),
    );
    return { name: `${framework.name} ${major}`, down: sorted([...using.map((c) => c.id), ...activeOn(s, hosts)]) };
});
registerImpactStart('system', (s, id) => {
    const x = s.systems.find((y) => y.id === id);
    return (
        x && {
            name: x.name,
            down: [
                ...s.components.filter((c) => c.system === id && c.state === 'Active').map((c) => c.id),
                ...activeDevices(s, (d) => d.system === id),
            ],
        }
    );
});
registerImpactStart('component', (s, id) => {
    const c = s.components.find((x) => x.id === id);
    const system = c ? s.systems.find((x) => x.id === c.system) : undefined;
    return c && { name: `${system?.name ?? c.system}/${c.name}`, down: c.state === 'Active' ? [id] : [] };
});

// a device or device group (D-62): it goes down, and what needs it along the links needs what goes down
registerImpactStart('device', (s, id) => {
    const d = s.devices.find((x) => x.id === id);
    return d && { name: d.name, down: d.state === 'Active' ? [id] : [] };
});

/**
 * How a system is affected, worst first: its components go `down`; a link it needs is `cut`; it `needs` something that
 * goes down or is cut off, along the links; people can't `signIn`; clients can't reach it (`remote`).
 */
export type ImpactHow = 'down' | 'cut' | 'needs' | 'signIn' | 'remote';
const howOrder: readonly ImpactHow[] = ['down', 'cut', 'needs', 'signIn', 'remote'];

export interface AffectedSystem {
    readonly id: string;
    readonly name: string;
    readonly owner: string;
    /** The owner team's id, for its contact card (D-44). */
    readonly ownerId: string | null;
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
    readonly rto: RecoveryObjective | null;
    readonly rpo: RecoveryObjective | null;
    readonly how: ImpactHow;
    /** Its own components that go down, or what it loses (`System/component`, a link as `a → b`), sorted. */
    readonly through: readonly string[];
    /** The subsystems of it that are hit, "(core)" last; none for a system that isn't split (D-67). */
    readonly subsystems: readonly string[];
}

export interface Impact {
    /** The starts the snapshot knows, with their names. */
    readonly starts: readonly (Start & { readonly name: string })[];
    /** Most critical first: the strictest RTO, then the highest availability need, then by name. */
    readonly systems: readonly AffectedSystem[];
    /** Every affected active component: down, cut off or needing what is: the chain the mini map draws. */
    readonly components: ReadonlySet<string>;
}

/** What the starts affect, together. */
export function impactOf(s: Snapshot, starts: readonly Start[]): Impact {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    // the ends of links (D-63): active components and devices; a device of no system is an end that marks no system
    const active = [
        ...s.components
            .filter((c) => c.state === 'Active')
            .map((c) => ({
                id: c.id,
                system: c.system,
                label: `${systems.get(c.system)?.name ?? c.system}/${c.name}`,
            })),
        ...s.devices
            .filter((d) => d.state === 'Active')
            .map((d) => ({ id: d.id, system: d.system ?? '', label: d.name })),
    ];
    const byId = new Map(active.map((c) => [c.id, c]));
    const links = s.links.filter((l) => l.state === 'Active' && byId.has(l.source) && byId.has(l.target));
    const linkById = new Map(links.map((l) => [l.id, l]));
    const label = (id: string): string => byId.get(id)?.label ?? id;

    const known = starts.flatMap((st) => {
        const origin = resolvers.get(st.kind)?.(s, st.id);
        return origin ? [{ ...st, origin }] : [];
    });
    // per system: how it is affected and through what
    const affected = new Map<string, { how: ImpactHow; through: Set<string> }>();
    const mark = (system: string, how: ImpactHow, through: string): void => {
        const a = affected.get(system);
        if (!a || howOrder.indexOf(how) < howOrder.indexOf(a.how))
            affected.set(system, { how, through: new Set([through]) });
        else if (a.how === how) a.through.add(through);
    };
    const components = new Set<string>();
    // everything that needs `from`, directly or along a chain, needs what it lost (`what`)
    const upstream = (from: string, what: string): void => {
        for (const n of neighbourhood(active, links, from, Infinity, 'neededBy')) {
            components.add(n);
            const system = byId.get(n)?.system;
            if (system && n !== from) mark(system, 'needs', what);
        }
    };
    // the devices of every start together: firewalls cut (an HA pair only when both are down), and the hosts that lose
    // connectivity behind them go down (a switch with two uplinks only when both are, D-40)
    const devicesDown = new Set(known.flatMap((k) => k.origin.devices ?? []));
    const deviceCuts = firewallCuts(s, devicesDown);
    const deviceHosts = devicesDown.size > 0 ? new Set(whenDown(s, devicesDown).hostIds) : new Set<string>();
    const names = new Map(s.networkDevices.map((d) => [d.id, d.name]));
    const origins = [
        ...known.map((k) => k.origin),
        {
            name: [...devicesDown].map((d) => names.get(d) ?? d).join(', '),
            down: activeOn(s, deviceHosts),
            cut: deviceCuts,
        },
    ];
    for (const origin of origins) {
        const down = origin.down.filter((c) => byId.has(c));
        for (const c of down) {
            const system = byId.get(c)?.system;
            if (system) mark(system, 'down', label(c));
            components.add(c);
        }
        for (const c of down) upstream(c, label(c));
        for (const id of origin.cut ?? []) {
            const l = linkById.get(id);
            if (!l) continue;
            const what = `${label(l.source)} → ${label(l.target)}`;
            const system = byId.get(l.source)?.system;
            if (system) mark(system, 'cut', what);
            components.add(l.target);
            upstream(l.source, what);
        }
        for (const system of origin.signIn ?? []) if (systems.has(system)) mark(system, 'signIn', origin.name);
        for (const c of origin.remote ?? []) {
            const system = byId.get(c)?.system;
            if (system) mark(system, 'remote', origin.name);
            if (byId.has(c)) components.add(c);
        }
    }
    const parts = partsTouched(s, components);
    const rows = [...affected].map(([id, a]): AffectedSystem => {
        const x = systems.get(id);
        return {
            id,
            name: x?.name ?? id,
            owner: x?.teamName ?? '',
            ownerId: x?.team ?? null,
            confidentiality: x?.confidentiality ?? 'Normal',
            integrity: x?.integrity ?? 'Normal',
            availability: x?.availability ?? 'Normal',
            rto: x?.recoveryTime ?? null,
            rpo: x?.recoveryPoint ?? null,
            how: a.how,
            through: sorted(a.through),
            subsystems: parts.get(id) ?? [],
        };
    });
    return {
        starts: known.map((k) => ({ kind: k.kind, id: k.id, name: k.origin.name })),
        systems: rows.sort(
            (a, b) =>
                recoveryRank(a.rto) - recoveryRank(b.rto) ||
                needRank[b.availability] - needRank[a.availability] ||
                byText(a.name, b.name),
        ),
        components,
    };
}

/** The systems with an RTO stricter than 4 h ("under 4 h": 15 min, 1 h). */
export const underFourHours = (rto: RecoveryObjective | null): boolean => recoveryRank(rto) < recoveryRank('Hours4');

/** The starts in a query (`?impact=host:<id>&impact=component:<id>`); the kind is up to the first colon. */
export function startsOf(query: string): Start[] {
    return new URLSearchParams(query).getAll('impact').flatMap((v) => {
        const at = v.indexOf(':');
        return at > 0 ? [{ kind: v.slice(0, at), id: v.slice(at + 1) }] : [];
    });
}

/** The query that opens the impact page for these starts (`?impact=host:<id>`). */
export function impactQuery(starts: readonly Start[]): string {
    return `?${new URLSearchParams(starts.map((x) => ['impact', `${x.kind}:${x.id}`])).toString()}`;
}
