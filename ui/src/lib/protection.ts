import type {
    ApplicationsRow,
    BusinessProcessesRow,
    ContractState,
    DataStoresRow,
    DevicesRow,
    HostProtectionRow,
    ClusterMembersRow,
    EquipmentListRow,
    EquipmentProtectionRow,
    HostDependenciesRow,
    HostsRow,
    NeedsRow,
    ProtectionLevel,
    ProtectionNeed,
    SpaceTypeNeedsRow,
    SpaceTypeProtectionRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
    VendorProtectionRow,
    VendorsRow,
} from './api';

// D-23: a process sets what it requires on each need. A need of a space, or of a kind of space, sets the protection level;
// a need of a technical system sets confidentiality, integrity and availability. A space earns the highest level among the
// active needs on it, the active needs of its type by an active process at the space's site, and the active spaces inside
// it; a technical system earns the highest of each of C, I and A among the active needs on it and its parts in use (D-26),
// to any depth. A host in use earns the highest of each of C, I and A among the technical systems in use whose
// applications and data stores in use run on it (a part nothing needs by its whole's), and among the hosts in use that
// run on it, to any depth (D-28).
//
// D-29, D-34, D-41: what an item earns is the server's, to any depth: the Spaces list keeps the highest level (`protection`)
// over the active needs on a space and the active spaces inside it, the list SpaceTypeProtection the highest the needs of its
// type by an active process at its site require (a rollup matched by the space's type and site, Tarol-Language D-64), the
// TechnicalSystems list the highest of each of C, I and A over a system's parts in use, and the list HostProtection what the
// systems of the applications and data stores on a host and the hosts on it earn (a rollup over a rollup). Only a part
// nothing needs that runs on a host is added here: it is covered by its whole (D-26), which is no highest value (upstream
// suggestion 55, Tarol-Language N-43). The needs lists only name the processes here.
//
// D-43: a vendor's criticality is never set: it is the highest of what its contracts in force cover earns. The list
// VendorProtection keeps it for the technical systems, hosts and spaces they cover (rollups over the rollups of SystemHosts,
// HostProtection and SpaceTypeProtection). Added here: an application, data store or device a contract covers earns its
// system's (a part nothing needs its whole's), and a host what a part nothing needs adds to it (upstream suggestion 45).

const levels: readonly ProtectionLevel[] = ['Public', 'Internal', 'Restricted', 'HighSecurity'];
const scale: readonly ProtectionNeed[] = ['Normal', 'High', 'VeryHigh'];

/** A need an asset earns from: the process, and for a need of a kind of space that kind. */
export interface Source {
    readonly process: string;
    readonly spaceType?: string | undefined;
}

export interface SpaceProtection {
    readonly id: string;
    readonly name: string;
    /** The space's site. */
    readonly where: string;
    /** Undefined where nothing needs it, directly, through its type or through a space inside it. */
    readonly protection?: ProtectionLevel | undefined;
    /** The active needs on it and on its type, by process. */
    readonly neededBy: readonly Source[];
    /** The active spaces inside it that earn a level, by name. */
    readonly through: readonly string[];
}

export interface SystemProtection {
    readonly id: string;
    readonly name: string;
    /** The system's type. */
    readonly where: string;
    readonly confidentiality?: ProtectionNeed | undefined;
    readonly integrity?: ProtectionNeed | undefined;
    readonly availability?: ProtectionNeed | undefined;
    readonly neededBy: readonly Source[];
    /** Its parts in use that earn a need, by name (D-26). */
    readonly through: readonly string[];
    /** The system in use it is part of, by name: a part nothing needs is covered by its whole (D-26). */
    readonly partOf?: string | undefined;
}

export interface HostProtection {
    readonly id: string;
    readonly name: string;
    /** The host's kind. */
    readonly kind: HostsRow['kind'];
    readonly confidentiality?: ProtectionNeed | undefined;
    readonly integrity?: ProtectionNeed | undefined;
    readonly availability?: ProtectionNeed | undefined;
    /** The applications and data stores in use on it that earn a need, by name, with their system. */
    readonly runs: readonly { readonly name: string; readonly system: string }[];
    /** The hosts in use on it that earn a need, and the cluster it is a member of if that earns one (D-70), by name. */
    readonly through: readonly string[];
}

/**
 * D-43: what one contract covers, from one of its coverage lists (SystemContracts, ApplicationContracts, …): each row names
 * its vendor and one kind of item.
 */
export interface Coverage {
    readonly vendor: string;
    readonly state: ContractState;
    readonly systems?: readonly string[];
    readonly applications?: readonly string[];
    readonly dataStores?: readonly string[];
    readonly devices?: readonly string[];
    readonly hosts?: readonly string[];
    readonly spaces?: readonly string[];
}

/** D-43: what a vendor earns from what its contracts in force cover; never set by hand. */
export interface VendorCriticality {
    readonly id: string;
    readonly name: string;
    /** The vendor's kind. */
    readonly kind: string;
    /** The highest of each over the technical systems, components and hosts covered. */
    readonly confidentiality?: ProtectionNeed | undefined;
    readonly integrity?: ProtectionNeed | undefined;
    readonly availability?: ProtectionNeed | undefined;
    /** The highest protection level over the spaces covered. */
    readonly protection?: ProtectionLevel | undefined;
    /** What its contracts in force cover that earns something, by name. */
    readonly through: readonly string[];
}

/** D-74: what a piece of equipment earns from the hosts and the equipment in use that depend on it. */
export interface EquipmentProtection {
    readonly id: string;
    readonly name: string;
    /** Its kind. */
    readonly kind: EquipmentListRow['kind'];
    readonly confidentiality?: ProtectionNeed | undefined;
    readonly integrity?: ProtectionNeed | undefined;
    readonly availability?: ProtectionNeed | undefined;
    /** The hosts and the equipment in use that depend on it and earn a need, by name. */
    readonly through: readonly string[];
}

export interface ProtectionNeeds {
    readonly spaces: readonly SpaceProtection[];
    readonly systems: readonly SystemProtection[];
    readonly hosts: readonly HostProtection[];
    readonly equipment: readonly EquipmentProtection[];
    readonly vendors: readonly VendorCriticality[];
    /**
     * Active spaces, and technical systems in use relevant to ISO 27001, that nothing needs: no protection need is decided for
     * them (D-42).
     */
    readonly unneeded: readonly {
        readonly kind: 'space' | 'system';
        readonly id: string;
        readonly name: string;
    }[];
}

export interface ProtectionInput {
    readonly spaces: readonly SpacesRow[];
    readonly spaceNeeds: readonly NeedsRow[];
    readonly spaceTypeNeeds: readonly SpaceTypeNeedsRow[];
    /** For a need of a kind of space: whether its process is active, and at which sites (to name the needs). */
    readonly processes: readonly BusinessProcessesRow[];
    /** D-41: what each space earns through its type, as the server keeps it. */
    readonly spaceTypeProtection: readonly SpaceTypeProtectionRow[];
    readonly systems: readonly TechnicalSystemsRow[];
    readonly systemNeeds: readonly SystemNeedsRow[];
    /** D-28: the hosts, and the applications and data stores that run on them. */
    readonly hosts: readonly HostsRow[];
    readonly applications: readonly ApplicationsRow[];
    readonly dataStores: readonly DataStoresRow[];
    /** D-41: what each host earns from the systems on it and the hosts on it, as the server keeps it. */
    readonly hostProtection: readonly HostProtectionRow[];
    /** D-70: what each member of a virtualization cluster earns through its cluster, as the server keeps it. */
    readonly clusterMembers?: readonly ClusterMembersRow[];
    /** D-74: the equipment, what the server keeps of what the hosts depending on it earn, and what each host depends on. */
    readonly equipment?: readonly EquipmentListRow[];
    readonly equipmentProtection?: readonly EquipmentProtectionRow[];
    readonly hostDependencies?: readonly HostDependenciesRow[];
    /** D-43: the vendors, what their contracts cover, what the server keeps of it, and the devices (on a system). */
    readonly vendors: readonly VendorsRow[];
    readonly coverage: readonly Coverage[];
    readonly vendorProtection: readonly VendorProtectionRow[];
    readonly devices: readonly DevicesRow[];
}

const higher = <T>(order: readonly T[], a: T | undefined, b: T | undefined): T | undefined =>
    a === undefined ? b : b === undefined ? a : order.indexOf(a) >= order.indexOf(b) ? a : b;

const byLevelThenName = (a: SpaceProtection, b: SpaceProtection) =>
    levels.indexOf(b.protection ?? 'Public') - levels.indexOf(a.protection ?? 'Public') ||
    (b.protection === undefined ? 0 : 1) - (a.protection === undefined ? 0 : 1) ||
    a.name.localeCompare(b.name);

const weight = (s: Pick<SystemProtection, 'confidentiality' | 'integrity' | 'availability'>) =>
    [s.confidentiality, s.integrity, s.availability].reduce(
        (sum, n) => sum + (n === undefined ? -1 : scale.indexOf(n)),
        0,
    );
const byNeedsThenName = (a: SystemProtection, b: SystemProtection) =>
    weight(b) - weight(a) || a.name.localeCompare(b.name);

export function protectionNeeds(input: ProtectionInput): ProtectionNeeds {
    const active = input.spaces.filter((s) => s.state === 'Active');
    const ids = new Set(active.map((s) => s.id));
    const process = new Map(input.processes.map((p) => [p.id, p]));
    const own = new Map(active.map((s) => [s.id, s.protection]));

    // the needs on each space: its own, then those of its type by an active process at its site
    // a need of the space itself names its process; its level is already in the row's `protection` (D-29)
    const direct = new Map<string, { source: Source; protection?: ProtectionLevel | undefined }[]>();
    const add = (space: string, source: Source, protection?: ProtectionLevel) =>
        direct.set(space, [...(direct.get(space) ?? []), { source, protection }]);
    for (const n of input.spaceNeeds)
        if (n.state === 'Active' && ids.has(n.space)) add(n.space, { process: n.processName ?? '' });
    for (const n of input.spaceTypeNeeds) {
        const p = process.get(n.process);
        if (n.state !== 'Active' || p?.state !== 'Active') continue;
        for (const s of active)
            if (s.type === n.spaceType && p.sites.includes(s.site))
                add(s.id, { process: n.processName ?? p.name, spaceType: n.spaceTypeName ?? '' }, n.protection);
    }
    const inside = new Map<string, SpacesRow[]>();
    for (const s of active)
        if (s.parent !== null && ids.has(s.parent)) inside.set(s.parent, [...(inside.get(s.parent) ?? []), s]);

    // what reaches a space through its type, on it and on the active spaces inside it, is the server's (D-41)
    const typed = new Map(input.spaceTypeProtection.map((s) => [s.id, s.protection ?? undefined]));
    const earn = (id: string): ProtectionLevel | undefined => higher(levels, own.get(id) ?? undefined, typed.get(id));

    const spaces = active
        .map((s): SpaceProtection => ({
            id: s.id,
            name: s.name,
            where: s.siteName ?? '',
            protection: earn(s.id),
            neededBy: (direct.get(s.id) ?? []).map((n) => n.source),
            through: (inside.get(s.id) ?? []).filter((c) => earn(c.id) !== undefined).map((c) => c.name),
        }))
        .sort(byLevelThenName);

    // a whole earns what its parts in use earn (D-26): the list's C, I and A already cover them, to any depth (D-34)
    const inUse = input.systems.filter((a) => a.state === 'InUse');
    const inUseIds = new Set(inUse.map((a) => a.id));
    const nameOf = new Map(inUse.map((a) => [a.id, a.name]));
    const parts = new Map<string, TechnicalSystemsRow[]>();
    for (const a of inUse)
        if (a.parent !== null && inUseIds.has(a.parent)) parts.set(a.parent, [...(parts.get(a.parent) ?? []), a]);
    type Cia = Pick<SystemProtection, 'confidentiality' | 'integrity' | 'availability'>;
    const systemOf = new Map(inUse.map((a) => [a.id, a]));
    const needsOf = (id: string) => input.systemNeeds.filter((n) => n.state === 'Active' && n.technicalSystem === id);
    const earnCia = (id: string): Cia => {
        const row = systemOf.get(id);
        return {
            confidentiality: row?.confidentiality ?? undefined,
            integrity: row?.integrity ?? undefined,
            availability: row?.availability ?? undefined,
        };
    };
    const earnsAny = (c: Cia) =>
        c.confidentiality !== undefined || c.integrity !== undefined || c.availability !== undefined;

    // D-42: only a system relevant to the ISMS (ISO 27001) has confidentiality, integrity and availability to show; the list
    // already counts only the needs on relevant systems, so another one earns nothing and is left off the page
    const systems = inUse
        .filter((a) => a.isoRelevant)
        .map((a): SystemProtection => ({
            id: a.id,
            name: a.name,
            where: a.typeName ?? '',
            ...earnCia(a.id),
            neededBy: needsOf(a.id).map((n) => ({ process: n.processName ?? '' })),
            through: (parts.get(a.id) ?? [])
                .filter((p) => earnsAny(earnCia(p.id)))
                .map((p) => p.name)
                .sort((x, y) => x.localeCompare(y)),
            partOf: a.parent === null ? undefined : nameOf.get(a.parent),
        }))
        .sort(byNeedsThenName);

    // a host earns from the systems of what runs on it, and from the hosts on it (D-28), depth first; a host may name
    // itself or a loop as the host it runs on (Tarol-Language 43), so a host already on the path is not entered again
    const hostsInUse = input.hosts.filter((h) => h.state === 'InUse');
    const hostIds = new Set(hostsInUse.map((h) => h.id));
    const onHost = new Map<string, HostsRow[]>();
    for (const h of hostsInUse)
        if (h.runsOn !== null && hostIds.has(h.runsOn)) onHost.set(h.runsOn, [...(onHost.get(h.runsOn) ?? []), h]);
    const components = [
        ...input.applications.filter((a) => a.state === 'InUse'),
        ...input.dataStores.filter((d) => d.state === 'InUse'),
    ].filter((c) => inUseIds.has(c.system));
    const runsOn = (host: string) => components.filter((c) => c.hosts.includes(host));
    // what a component's system earns; a part nothing needs is covered by its whole (D-26), so it earns its whole's
    const parentOf = new Map(inUse.map((a) => [a.id, a.parent]));
    const covering = (system: string): Cia => {
        const seen = new Set<string>();
        let at: string | null | undefined = system;
        while (at !== null && at !== undefined && inUseIds.has(at) && !seen.has(at)) {
            seen.add(at);
            const c = earnCia(at);
            if (earnsAny(c)) return c;
            at = parentOf.get(at);
        }
        return {};
    };
    const max = (a: Cia, b: Cia): Cia => ({
        confidentiality: higher(scale, a.confidentiality, b.confidentiality),
        integrity: higher(scale, a.integrity, b.integrity),
        availability: higher(scale, a.availability, b.availability),
    });
    // the server's: the highest of each over the systems in use of what runs on it and over the hosts in use on it (D-41)
    const server = new Map(
        input.hostProtection.map((h): [string, Cia] => [
            h.id,
            max(
                {
                    confidentiality: h.applicationConfidentiality ?? undefined,
                    integrity: h.applicationIntegrity ?? undefined,
                    availability: h.applicationAvailability ?? undefined,
                },
                {
                    confidentiality: h.storeConfidentiality ?? undefined,
                    integrity: h.storeIntegrity ?? undefined,
                    availability: h.storeAvailability ?? undefined,
                },
            ),
        ]),
    );
    // D-70: a member of a virtualization cluster earns what its cluster earns, since any member may run any machine on it;
    // the server keeps it (ClusterMembers, a rollup over HostProtection)
    const clusterOf = new Map<string, string>();
    for (const m of input.clusterMembers ?? []) {
        if (m.state !== 'InUse' || m.memberOf === null || !hostIds.has(m.memberOf)) continue;
        clusterOf.set(m.id, m.memberOf);
        server.set(
            m.id,
            max(
                server.get(m.id) ?? {},
                max(
                    {
                        confidentiality: m.applicationConfidentiality ?? undefined,
                        integrity: m.applicationIntegrity ?? undefined,
                        availability: m.applicationAvailability ?? undefined,
                    },
                    {
                        confidentiality: m.storeConfidentiality ?? undefined,
                        integrity: m.storeIntegrity ?? undefined,
                        availability: m.storeAvailability ?? undefined,
                    },
                ),
            ),
        );
    }
    // added here: a part nothing needs is covered by its whole (D-26), on the host, on the hosts in use on it and on a
    // member's cluster, depth first; a host may name itself or a loop as the host it runs on (Tarol-Language 43), so one on
    // the path is not entered
    const coveredOnly = new Map<string, Cia>();
    const covered = (id: string, path: ReadonlySet<string>): Cia => {
        const known = coveredOnly.get(id);
        if (known !== undefined) return known;
        let c: Cia = {};
        for (const component of runsOn(id))
            if (!earnsAny(earnCia(component.system))) c = max(c, covering(component.system));
        for (const h of onHost.get(id) ?? []) if (!path.has(h.id)) c = max(c, covered(h.id, new Set([...path, h.id])));
        const cluster = clusterOf.get(id);
        if (cluster !== undefined && !path.has(cluster)) c = max(c, covered(cluster, new Set([...path, cluster])));
        coveredOnly.set(id, c);
        return c;
    };
    const earnHost = (id: string, path: ReadonlySet<string>): Cia => max(server.get(id) ?? {}, covered(id, path));
    const byHostNeedsThenName = (a: HostProtection, b: HostProtection) =>
        weight(b) - weight(a) || a.name.localeCompare(b.name);
    const hosts = hostsInUse
        .map((h): HostProtection => ({
            id: h.id,
            name: h.name,
            kind: h.kind,
            ...earnHost(h.id, new Set([h.id])),
            runs: runsOn(h.id)
                .filter((c) => earnsAny(covering(c.system)))
                .map((c) => ({ name: c.name, system: nameOf.get(c.system) ?? '' }))
                .sort((x, y) => x.name.localeCompare(y.name)),
            through: [
                ...(onHost.get(h.id) ?? []).filter(
                    (x) => x.id !== h.id && earnsAny(earnHost(x.id, new Set([h.id, x.id]))),
                ),
                ...hostsInUse.filter(
                    (x) => x.id === clusterOf.get(h.id) && earnsAny(earnHost(x.id, new Set([h.id, x.id]))),
                ),
            ]
                .map((x) => x.name)
                .sort((x, y) => x.localeCompare(y)),
        }))
        .sort(byHostNeedsThenName);

    // D-74: equipment earns what the hosts in use that depend on it earn (the server's, EquipmentProtection, and here what a part
    // nothing needs adds to a host), and what the equipment in use that depends on it earns, through the chain (a rollup within
    // a list of references, upstream suggestion 76), depth first; a loop is not entered twice
    const equipmentInUse = (input.equipment ?? []).filter((e) => e.state === 'InUse');
    const equipmentIds = new Set(equipmentInUse.map((e) => e.id));
    const hostById = new Map(hosts.map((h) => [h.id, h]));
    const dependentHosts = new Map<string, HostProtection[]>();
    for (const d of input.hostDependencies ?? [])
        for (const e of d.dependsOn) {
            const h = hostById.get(d.id);
            if (h !== undefined && d.state === 'InUse') dependentHosts.set(e, [...(dependentHosts.get(e) ?? []), h]);
        }
    const dependentEquipment = new Map<string, EquipmentListRow[]>();
    for (const d of equipmentInUse)
        for (const e of d.dependsOn)
            if (equipmentIds.has(e)) dependentEquipment.set(e, [...(dependentEquipment.get(e) ?? []), d]);
    const equipmentServer = new Map(
        (input.equipmentProtection ?? []).map((r): [string, Cia] => {
            const of = (c?: ProtectionNeed | null, i?: ProtectionNeed | null, a?: ProtectionNeed | null): Cia => ({
                confidentiality: c ?? undefined,
                integrity: i ?? undefined,
                availability: a ?? undefined,
            });
            return [
                r.id,
                [
                    of(r.hostApplicationConfidentiality, r.hostApplicationIntegrity, r.hostApplicationAvailability),
                    of(r.hostStoreConfidentiality, r.hostStoreIntegrity, r.hostStoreAvailability),
                    of(
                        r.memberApplicationConfidentiality,
                        r.memberApplicationIntegrity,
                        r.memberApplicationAvailability,
                    ),
                    of(r.memberStoreConfidentiality, r.memberStoreIntegrity, r.memberStoreAvailability),
                ].reduce(max, {}),
            ];
        }),
    );
    const earnEquipment = (id: string, path: ReadonlySet<string>): Cia => {
        let c = equipmentServer.get(id) ?? {};
        for (const h of dependentHosts.get(id) ?? []) c = max(c, h);
        for (const d of dependentEquipment.get(id) ?? [])
            if (!path.has(d.id)) c = max(c, earnEquipment(d.id, new Set([...path, d.id])));
        return c;
    };
    const equipment = equipmentInUse
        .map((e): EquipmentProtection => ({
            id: e.id,
            name: e.name,
            kind: e.kind,
            ...earnEquipment(e.id, new Set([e.id])),
            through: [
                ...(dependentHosts.get(e.id) ?? []).filter((h) => earnsAny(h)).map((h) => h.name),
                ...(dependentEquipment.get(e.id) ?? [])
                    .filter((d) => d.id !== e.id && earnsAny(earnEquipment(d.id, new Set([e.id, d.id]))))
                    .map((d) => d.name),
            ].sort((x, y) => x.localeCompare(y)),
        }))
        .sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name));

    // D-43: a vendor earns from what its contracts in force cover: the server's for systems, hosts and spaces, and here what
    // a component's system earns and what a part nothing needs adds to a host (upstream suggestion 45)
    const componentsInUse = new Map(
        [
            ...input.applications.filter((a) => a.state === 'InUse'),
            ...input.dataStores.filter((d) => d.state === 'InUse'),
            ...input.devices.filter((d) => d.state === 'InUse'),
        ]
            .filter((c) => inUseIds.has(c.system))
            .map((c) => [c.id, c]),
    );
    const systemEarned = new Map(systems.map((a) => [a.id, a]));
    const hostEarned = new Map(hosts.map((h) => [h.id, h]));
    const spaceEarned = new Map(spaces.map((s) => [s.id, s]));
    const vendorServer = new Map(input.vendorProtection.map((v) => [v.id, v]));
    const serverCia = (v: VendorProtectionRow | undefined): Cia => {
        if (v === undefined) return {};
        const of = (c?: ProtectionNeed | null, i?: ProtectionNeed | null, a?: ProtectionNeed | null): Cia => ({
            confidentiality: c ?? undefined,
            integrity: i ?? undefined,
            availability: a ?? undefined,
        });
        return [
            of(v.systemConfidentiality, v.systemIntegrity, v.systemAvailability),
            of(v.hostApplicationConfidentiality, v.hostApplicationIntegrity, v.hostApplicationAvailability),
            of(v.hostStoreConfidentiality, v.hostStoreIntegrity, v.hostStoreAvailability),
            of(v.memberApplicationConfidentiality, v.memberApplicationIntegrity, v.memberApplicationAvailability),
            of(v.memberStoreConfidentiality, v.memberStoreIntegrity, v.memberStoreAvailability),
        ].reduce(max, {});
    };
    const vendors = input.vendors
        .filter((v) => v.state === 'Active')
        .map((v): VendorCriticality => {
            const server = vendorServer.get(v.id);
            let cia = serverCia(server);
            const protection = higher(
                levels,
                server?.spaceProtection ?? undefined,
                server?.spaceTypeProtection ?? undefined,
            );
            const through = new Set<string>();
            for (const c of input.coverage.filter((x) => x.state === 'Active' && x.vendor === v.id)) {
                for (const id of c.systems ?? []) {
                    const s = systemEarned.get(id);
                    if (s !== undefined && earnsAny(s)) through.add(s.name);
                }
                for (const id of [...(c.applications ?? []), ...(c.dataStores ?? []), ...(c.devices ?? [])]) {
                    const component = componentsInUse.get(id);
                    if (component === undefined) continue;
                    const earned = covering(component.system);
                    if (!earnsAny(earned)) continue;
                    cia = max(cia, earned);
                    through.add(component.name);
                }
                for (const id of c.hosts ?? []) {
                    const h = hostEarned.get(id);
                    if (h === undefined || !earnsAny(h)) continue;
                    cia = max(cia, h);
                    through.add(h.name);
                }
                for (const id of c.spaces ?? []) {
                    const s = spaceEarned.get(id);
                    if (s?.protection !== undefined) through.add(s.name);
                }
            }
            return {
                id: v.id,
                name: v.name,
                kind: v.kindName ?? '',
                ...cia,
                protection,
                through: [...through].sort((x, y) => x.localeCompare(y)),
            };
        })
        .sort(
            (a, b) =>
                weight(b) - weight(a) ||
                levels.indexOf(b.protection ?? 'Public') - levels.indexOf(a.protection ?? 'Public') ||
                (b.protection === undefined ? 0 : 1) - (a.protection === undefined ? 0 : 1) ||
                a.name.localeCompare(b.name),
        );

    return {
        spaces,
        systems,
        hosts,
        equipment,
        vendors,
        unneeded: [
            ...spaces
                .filter((s) => s.protection === undefined)
                .map((s) => ({ kind: 'space' as const, id: s.id, name: s.name })),
            ...systems
                .filter((a) => a.neededBy.length === 0 && a.through.length === 0 && a.partOf === undefined)
                .map((a) => ({ kind: 'system' as const, id: a.id, name: a.name })),
        ],
    };
}
