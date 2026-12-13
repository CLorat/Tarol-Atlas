// The rows of the catalogue's lists, computed in the browser from every row of the generated lists (`load.ts`). What stays
// here needs the whole graph or what a rollup can't say (Tarol-Language D-50): protection needs inherited along every chain
// of links (D-11), a link that counts only while both its components are active (a rollup's condition can't read a copy),
// a framework's users per major. Pure functions, so every column is unit-tested.
import type {
    AccountsRow,
    CertificatesRow,
    ClientNetworksRow,
    ComponentKind,
    ComponentsRow,
    ComponentState,
    DataCategory,
    DataClassification,
    EnvironmentKind,
    FrameworkCategory,
    FrameworksRow,
    HaGroupsRow,
    HostsRow,
    IdentityProvidersRow,
    InterfacesRow,
    LinkKind,
    DeviceConnectionsRow,
    WirelessNetworksRow,
    LinksRow,
    MaintenanceWindowsRow,
    NetworkDevicesRow,
    NotesRow,
    BackupsRow,
    PeopleRow,
    ProtectionNeed,
    RecoveryObjective,
    RegimesRow,
    RetentionsRow,
    DevicesRow,
    SegmentsRow,
    SignInsRow,
    SiteConnectionsRow,
    SitesRow,
    SoftwareSystemState,
    SubsystemsRow,
    SystemsRow,
    TeamsRow,
    ReviewCampaignsRow,
    VendorsRow,
} from './api';

/** Everything the lists are computed from. */
export interface Snapshot {
    readonly systems: readonly SystemsRow[];
    readonly components: readonly ComponentsRow[];
    readonly frameworks: readonly FrameworksRow[];
    /** What the components offer; a link attaches to one. */
    readonly interfaces: readonly InterfacesRow[];
    readonly links: readonly LinksRow[];
    readonly accounts: readonly AccountsRow[];
    readonly certificates: readonly CertificatesRow[];
    readonly vendors: readonly VendorsRow[];
    /** The machines or VMs components run on (D-23). */
    readonly hosts: readonly HostsRow[];
    /** Where hosts are (D-24), and the lines and VPNs between them. */
    readonly sites: readonly SitesRow[];
    readonly siteConnections: readonly SiteConnectionsRow[];
    /** The zones or VLANs hosts sit in, with their trust levels (D-25). */
    readonly segments: readonly SegmentsRow[];
    /** Groups of clients that arrive over a point-to-site VPN (D-26). */
    readonly clientNetworks: readonly ClientNetworksRow[];
    /** Where people and accounts sign in (D-29). */
    readonly identityProviders: readonly IdentityProvidersRow[];
    /** How users sign in to each system (D-31). */
    readonly signIns: readonly SignInsRow[];
    /** The patch windows hosts are patched in (D-32). */
    readonly maintenanceWindows: readonly MaintenanceWindowsRow[];
    /** Notes pinned to items, pinned and unpinned (D-47). */
    readonly notes: readonly NotesRow[];
    /** Backups of systems and components (D-48). */
    readonly backups: readonly BackupsRow[];
    /** The compliance regimes systems fall under (D-36). */
    readonly regimes: readonly RegimesRow[];
    /** How long each system keeps each category of its data (D-37); cleared ones too, by their state. */
    /** Firewalls and switches (D-38) and the HA groups they act in (D-39). */
    readonly networkDevices: readonly NetworkDevicesRow[];
    readonly haGroups: readonly HaGroupsRow[];
    /** The cables between them: uplinks, port channels, stack and HA links (D-40). */
    readonly deviceConnections: readonly DeviceConnectionsRow[];
    readonly wirelessNetworks: readonly WirelessNetworksRow[];
    readonly retentions: readonly RetentionsRow[];
    /** Who owns what (D-42, D-43): the teams and their people. */
    readonly teams: readonly TeamsRow[];
    readonly people: readonly PeopleRow[];
    /** Review campaigns (D-56); a system names its latest. */
    readonly reviewCampaigns: readonly ReviewCampaignsRow[];
    /** The bounded parts of systems (D-66); a component names at most one (D-67). */
    readonly subsystems: readonly SubsystemsRow[];
    /** OT devices, printers and IoT devices (D-62): single devices or groups; links start or end at them (D-63). */
    readonly devices: readonly DevicesRow[];
}

/**
 * What a link starts or ends at (D-63): a component or a device. Protection needs, recovery objectives and data travel
 * over both alike; a device has its system's (if it belongs to one) and no own assessment.
 */
interface Node {
    readonly id: string;
    readonly system: string | null;
    readonly confidentiality: ProtectionNeed | null;
    readonly integrity: ProtectionNeed | null;
    readonly availability: ProtectionNeed | null;
    readonly assessmentReason: string | null;
}

/** Every component and device as an end of links (D-63). */
function nodes(s: Snapshot): Node[] {
    return [
        ...s.components,
        ...s.devices.map((d) => ({
            id: d.id,
            system: d.system,
            confidentiality: null,
            integrity: null,
            availability: null,
            assessmentReason: null,
        })),
    ];
}

/** The ids of the active components and devices: a link counts while both its ends are active (D-63). */
export function activeEnds(s: Snapshot): Set<string> {
    return new Set([
        ...s.components.filter((c) => c.state === 'Active').map((c) => c.id),
        ...s.devices.filter((d) => d.state === 'Active').map((d) => d.id),
    ]);
}

/** One end of a link, as a list shows it. */
export interface Neighbour {
    readonly component: string;
    /** `System/component`, unique in the landscape. */
    readonly label: string;
    readonly kind: LinkKind;
}

export interface SystemRow {
    readonly id: string;
    readonly name: string;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
    /** Which copy it is (D-34): production, QA/test or development. */
    readonly environment: EnvironmentKind;
    /** The data it holds (D-35): its classification (null: not classified), its special categories, the regimes it falls under (D-36), by name. */
    readonly classification: DataClassification | null;
    readonly categories: readonly DataCategory[];
    readonly regimes: readonly string[];
    /** The confidentiality its data suggests (D-35): above its own, the column marks it. */
    readonly dataSuggests: ProtectionNeed;
    /** The personal categories it holds outside production (D-34, D-35): "production data in test". */
    readonly personalOutsideProduction: readonly DataCategory[];
    /** Its recovery objectives (D-30): how long it may be down, how much data it may lose; null where none is agreed. */
    readonly rto: RecoveryObjective | null;
    readonly rpo: RecoveryObjective | null;
    readonly state: SoftwareSystemState;
    /** Active components: the Systems list's rollup (`count Components by system where state == Active`). */
    readonly components: number;
    /** `Name major` of every framework the active components use, sorted. */
    readonly frameworks: readonly string[];
}

export interface ComponentRow {
    readonly id: string;
    readonly name: string;
    readonly system: string;
    readonly systemId: string;
    /** Its subsystem (D-67): its name and id; empty and null for the system's core, "(core)" in the app. */
    readonly subsystem: string;
    readonly subsystemId: string | null;
    /** Its system's environment (D-34). */
    readonly environment: EnvironmentKind;
    /** The data categories it holds (D-35): its own system's and those that reach it along the links. */
    readonly data: readonly HeldData[];
    /** The confidentiality its data suggests: its system's classification and every category it holds. */
    readonly dataSuggests: ProtectionNeed;
    readonly kind: ComponentKind;
    readonly state: ComponentState;
    readonly frameworks: readonly string[];
    /** The host it runs on (D-23): its name, empty when none is recorded, and its id. */
    readonly host: string;
    readonly hostId: string | null;
    /** Its protection needs: inherited from the systems it serves, or its own assessment. */
    readonly protection: Protection;
    /** Its recovery objectives: the strictest of the systems it serves (D-30). */
    readonly recovery: Recovery;
    /** Active links from this component to active components. */
    readonly needs: readonly Neighbour[];
    /** Active links to this component from active components. */
    readonly neededBy: readonly Neighbour[];
}

/** Support of a framework's major on a day. */
export type Support = 'supported' | 'ending' | 'ended' | 'unknown';

export interface MajorRow {
    /** `<framework id>/<major>`. */
    readonly id: string;
    readonly frameworkId: string;
    readonly framework: string;
    readonly category: FrameworkCategory;
    readonly major: string;
    readonly endOfSupport: string | null;
    readonly support: Support;
    /** Active components using this major, as `System/component`, and for an operating system the active hosts running it, sorted. */
    readonly usedBy: readonly string[];
    /** Systems of those components, sorted. */
    readonly systems: readonly string[];
}

export interface StoreRow {
    readonly id: string;
    readonly name: string;
    readonly system: string;
    readonly systemId: string;
    readonly kind: ComponentKind;
    /** The store's protection needs: inherited from the systems it serves, or its own assessment. */
    readonly protection: Protection;
    /** The engine: the frameworks the store component uses. */
    readonly engine: readonly string[];
    /** Active components with an active link to the store, with how they use it. */
    readonly users: readonly Neighbour[];
}

/** One protection need of a component: inherited, or set by its own assessment. */
export interface Need {
    readonly need: ProtectionNeed;
    /** `true`: the component's own assessment set it (raised or lowered). */
    readonly local: boolean;
    /** The highest need of the systems it serves: what it would be without its own assessment. */
    readonly inherited: ProtectionNeed;
}

/** The protection needs of a component. */
export interface Protection {
    readonly confidentiality: Need;
    readonly integrity: Need;
    readonly availability: Need;
    /** The systems it serves: its own and those of every active component that uses it, directly or through others, sorted. */
    readonly servedSystems: readonly string[];
    /** Why its own assessment differs, if it has one. */
    readonly reason: string | null;
}

/** One recovery objective of a component (D-30): the strictest of the systems it serves, and the system that sets it. */
export interface Objective {
    readonly objective: RecoveryObjective;
    readonly systemId: string;
    readonly system: string;
    /** `true`: its own system sets it; else a system that uses it, directly or along a chain of links. */
    readonly own: boolean;
}

/** The recovery objectives of a component; null where none of the systems it serves has one. */
export interface Recovery {
    readonly rto: Objective | null;
    readonly rpo: Objective | null;
}

/** The recovery objectives, strictest first (the model's enum order). */
export const recoveryOrder: readonly RecoveryObjective[] = [
    'Minutes15',
    'Hour1',
    'Hours4',
    'Hours8',
    'Day1',
    'Days3',
    'Week1',
];
/** 0 is the strictest; none sorts after every objective. */
export const recoveryRank = (o: RecoveryObjective | null | undefined): number =>
    o ? recoveryOrder.indexOf(o) : recoveryOrder.length;

/** One data category a component holds (D-35): its own system's, or carried to it along the links from other systems. */
export interface HeldData {
    readonly category: DataCategory;
    /** The systems it comes from, by name, sorted (its own among them when `own`). */
    readonly systems: readonly string[];
    /** `true`: its own system holds this category. */
    readonly own: boolean;
}

/** The data categories in the model's order (personal data first). */
export const dataOrder: readonly DataCategory[] = [
    'PersonalData',
    'SpecialPersonalData',
    'MinorsData',
    'FinancialData',
    'PaymentCardData',
    'Credentials',
    'TradeSecrets',
];
/** The categories that are personal data (GDPR): the ones "production data in test" is about. */
export const personalCategories: ReadonlySet<DataCategory> = new Set([
    'PersonalData',
    'SpecialPersonalData',
    'MinorsData',
]);

// what confidentiality data asks for (D-35): a class, and each special category; nothing changes C/I/A by itself
const classificationNeed: Record<DataClassification, ProtectionNeed> = {
    Public: 'Normal',
    Internal: 'Normal',
    Confidential: 'High',
    StrictlyConfidential: 'VeryHigh',
};
const categoryNeed: Record<DataCategory, ProtectionNeed> = {
    PersonalData: 'High',
    FinancialData: 'High',
    TradeSecrets: 'High',
    SpecialPersonalData: 'VeryHigh',
    MinorsData: 'VeryHigh',
    PaymentCardData: 'VeryHigh',
    Credentials: 'VeryHigh',
};

/** The confidentiality a classification and data categories suggest (D-35): the highest any of them asks for. */
export function suggestedConfidentiality(
    classification: DataClassification | null,
    categories: readonly DataCategory[],
): ProtectionNeed {
    const needs = [
        classification ? classificationNeed[classification] : 'Normal',
        ...categories.map((c) => categoryNeed[c]),
    ];
    return needs.reduce<ProtectionNeed>((a, b) => (needRank[b] > needRank[a] ? b : a), 'Normal');
}

/** The environments (D-34), production first (the model's enum order). */
export const environmentOrder: readonly EnvironmentKind[] = ['Production', 'QaTest', 'Development'];

/** Normal < High < VeryHigh. */
export const needRank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };
const highest = (needs: readonly ProtectionNeed[]): ProtectionNeed =>
    needs.reduce<ProtectionNeed>((a, b) => (needRank[b] > needRank[a] ? b : a), 'Normal');

const normal: Need = { need: 'Normal', local: false, inherited: 'Normal' };
const emptyProtection: Protection = {
    confidentiality: normal,
    integrity: normal,
    availability: normal,
    servedSystems: [],
    reason: null,
};

/** A major ends within this many days: `ending`. */
export const endingWithinDays = 180;

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

function index(s: Snapshot) {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const devices = new Map(s.devices.map((d) => [d.id, d]));
    // a component as `System/component`, a device by its name (D-63)
    const label = (id: string): string => {
        const c = components.get(id);
        if (!c) return devices.get(id)?.name ?? id;
        return `${systems.get(c.system)?.name ?? c.system}/${c.name}`;
    };
    const uses = (c: ComponentsRow): string[] =>
        sorted(c.frameworks.map((u) => `${frameworks.get(u.framework)?.name ?? u.framework} ${u.major}`));
    // a link counts while it and both its ends (components or devices, D-63) are active
    const live = activeEnds(s);
    const active = s.links.filter((l) => l.state === 'Active' && live.has(l.source) && live.has(l.target));
    return { systems, components, label, uses, active };
}

/** The systems list: owner, protection needs (C, I, A), lifecycle, number of components, frameworks. */
export function systemRows(s: Snapshot): SystemRow[] {
    const { uses } = index(s);
    const regimes = new Map(s.regimes.map((r) => [r.id, r.name]));
    return s.systems.map((x) => {
        const own = s.components.filter((c) => c.system === x.id && c.state === 'Active');
        return {
            id: x.id,
            name: x.name,
            owner: x.teamName ?? '',
            ownerId: x.team,
            confidentiality: x.confidentiality,
            integrity: x.integrity,
            availability: x.availability,
            environment: x.environment,
            classification: x.dataClassification,
            categories: dataOrder.filter((k) => x.dataCategories.includes(k)),
            regimes: sorted(x.regimes.map((r) => regimes.get(r) ?? r)),
            dataSuggests: suggestedConfidentiality(x.dataClassification, x.dataCategories),
            personalOutsideProduction:
                x.environment === 'Production'
                    ? []
                    : dataOrder.filter((k) => personalCategories.has(k) && x.dataCategories.includes(k)),
            rto: x.recoveryTime,
            rpo: x.recoveryPoint,
            state: x.state,
            components: x.components ?? 0,
            frameworks: sorted(own.flatMap(uses)),
        };
    });
}

/** The components list: system, kind, frameworks, protection needs, what it needs and what needs it. */
export function componentRows(s: Snapshot): ComponentRow[] {
    const { systems, label, uses, active } = index(s);
    const protection = protections(s, systems, active);
    const recovery = recoveries(s, systems, active);
    const held = heldData(s, systems, active);
    const hosts = new Map(s.hosts.map((h) => [h.id, h.name]));
    const subsystems = new Map(s.subsystems.map((x) => [x.id, x.name]));
    const neighbour = (component: string, kind: LinkKind): Neighbour => ({ component, label: label(component), kind });
    const byLabel = (a: Neighbour, b: Neighbour): number => byText(a.label, b.label);
    return s.components.map((c) => {
        const neededBy = active
            .filter((l) => l.target === c.id)
            .map((l) => neighbour(l.source, l.kind))
            .sort(byLabel);
        return {
            id: c.id,
            name: c.name,
            system: systems.get(c.system)?.name ?? c.system,
            systemId: c.system,
            subsystem: c.subsystem ? (subsystems.get(c.subsystem) ?? c.subsystemName ?? '') : '',
            subsystemId: c.subsystem,
            environment: systems.get(c.system)?.environment ?? 'Production',
            data: held.get(c.id) ?? [],
            dataSuggests: suggestedConfidentiality(
                systems.get(c.system)?.dataClassification ?? null,
                (held.get(c.id) ?? []).map((d) => d.category),
            ),
            kind: c.kind,
            state: c.state,
            frameworks: uses(c),
            host: c.host ? (hosts.get(c.host) ?? c.hostName ?? c.host) : '',
            hostId: c.host,
            protection: protection.get(c.id) ?? emptyProtection,
            recovery: recovery.get(c.id) ?? noRecovery,
            needs: active
                .filter((l) => l.source === c.id)
                .map((l) => neighbour(l.target, l.kind))
                .sort(byLabel),
            neededBy,
        };
    });
}

type Dimension = 'confidentiality' | 'integrity' | 'availability';
const dimensions: readonly Dimension[] = ['confidentiality', 'integrity', 'availability'];

// D-9, D-10, D-11: a component inherits, per dimension, the highest of its own system's need and the effective needs of the
// active components that use it (active links), so a need travels down every chain of links: what a very-highly available
// system needs through three hops is very highly available too. Its own assessment replaces what it inherits, and what it
// passes on. Cycles: the needs only rise and have three levels, so repeating until nothing changes ends.
export function protections(
    s: Snapshot,
    systems: ReadonlyMap<string, SystemsRow>,
    active: readonly LinksRow[],
): Map<string, Protection> {
    const all = nodes(s);
    const users = new Map<string, string[]>();
    for (const l of active) users.set(l.target, [...(users.get(l.target) ?? []), l.source]);
    const own = (c: Node, d: Dimension): ProtectionNeed => (c.system ? systems.get(c.system)?.[d] : null) ?? 'Normal';
    const effective = new Map(
        all.map((c) => [
            c.id,
            Object.fromEntries(dimensions.map((d) => [d, c[d] ?? own(c, d)])) as Record<Dimension, ProtectionNeed>,
        ]),
    );
    const inherited = (c: Node, d: Dimension): ProtectionNeed =>
        highest([own(c, d), ...(users.get(c.id) ?? []).map((u) => effective.get(u)?.[d] ?? 'Normal')]);
    for (let changed = true; changed;) {
        changed = false;
        for (const c of all) {
            const e = effective.get(c.id);
            if (!e) continue;
            for (const d of dimensions) {
                const next = c[d] ?? inherited(c, d);
                if (next !== e[d]) {
                    e[d] = next;
                    changed = true;
                }
            }
        }
    }
    // the systems it serves: its own and those of everything that uses it, directly or through other components
    const components = new Map(all.map((c) => [c.id, c]));
    const served = (id: string): Set<string> => {
        const seen = new Set<string>([id]);
        const out = new Set<string>();
        for (const next = [id]; next.length > 0;) {
            const at = next.pop() ?? id;
            const system = components.get(at)?.system;
            if (system) out.add(system);
            for (const u of users.get(at) ?? []) {
                if (seen.has(u)) continue;
                seen.add(u);
                next.push(u);
            }
        }
        return out;
    };
    return new Map(
        all.map((c): [string, Protection] => {
            const need = (d: Dimension): Need => {
                const from = inherited(c, d);
                const local = c[d];
                return local !== null
                    ? { need: local, local: true, inherited: from }
                    : { need: from, local: false, inherited: from };
            };
            return [
                c.id,
                {
                    confidentiality: need('confidentiality'),
                    integrity: need('integrity'),
                    availability: need('availability'),
                    servedSystems: sorted([...served(c.id)].map((id) => systems.get(id)?.name ?? id)),
                    reason: c.assessmentReason,
                },
            ];
        }),
    );
}

const noRecovery: Recovery = { rto: null, rpo: null };
type Kind = 'rto' | 'rpo';
const kinds: readonly Kind[] = ['rto', 'rpo'];

// D-30: a component inherits, per objective, the strictest of its own system's and the effective objectives of the active
// components that use it (active links), along every chain of links like the protection needs (D-11): a shared database
// used by a 1-hour system must be back in an hour, whatever its own system says. Nothing overrides it: an objective is what
// the business needs, not an assessment of the component. Cycles: an objective only becomes stricter and has seven steps,
// and only a strictly stricter one replaces it, so repeating until nothing changes ends; on a tie the own system stays.
export function recoveries(
    s: Snapshot,
    systems: ReadonlyMap<string, SystemsRow>,
    active: readonly LinksRow[],
): Map<string, Recovery> {
    const all = nodes(s);
    const users = new Map<string, string[]>();
    for (const l of active) users.set(l.target, [...(users.get(l.target) ?? []), l.source]);
    type Found = { readonly objective: RecoveryObjective; readonly systemId: string } | null;
    const field = { rto: 'recoveryTime', rpo: 'recoveryPoint' } as const;
    const ownOf = (c: Node, k: Kind): Found => {
        const objective = c.system ? systems.get(c.system)?.[field[k]] : null;
        return objective && c.system ? { objective, systemId: c.system } : null;
    };
    const effective = new Map(
        all.map((c) => [c.id, Object.fromEntries(kinds.map((k) => [k, ownOf(c, k)])) as Record<Kind, Found>]),
    );
    for (let changed = true; changed;) {
        changed = false;
        for (const c of all) {
            const e = effective.get(c.id);
            if (!e) continue;
            for (const k of kinds) {
                for (const u of users.get(c.id) ?? []) {
                    const theirs = effective.get(u)?.[k] ?? null;
                    if (theirs && recoveryRank(theirs.objective) < recoveryRank(e[k]?.objective)) {
                        e[k] = theirs;
                        changed = true;
                    }
                }
            }
        }
    }
    const objective = (c: Node, found: Found): Objective | null =>
        found && {
            objective: found.objective,
            systemId: found.systemId,
            system: systems.get(found.systemId)?.name ?? found.systemId,
            own: found.systemId === c.system,
        };
    return new Map(
        all.map((c): [string, Recovery] => {
            const e = effective.get(c.id);
            return [c.id, { rto: objective(c, e?.rto ?? null), rpo: objective(c, e?.rpo ?? null) }];
        }),
    );
}

// which way data travels over an active link (D-35): a component holds what it reads, consumes or calls for (the target's
// data comes back to the source), and what is written or published to it (the source's data goes to the target)
const toSource: ReadonlySet<LinkKind> = new Set(['Calls', 'Reads', 'ReadsWrites', 'Mounts', 'Consumes']);
const toTarget: ReadonlySet<LinkKind> = new Set(['Writes', 'ReadsWrites', 'Mounts', 'Publishes']);

// D-35: every component holds its own system's data categories, and along every chain of active links the categories of the
// components it reads from or is written by, as protection needs travel (D-11), each with the systems it comes from. The
// sets only grow and are finite, so repeating until nothing changes ends, also on cycles.
export function heldData(
    s: Snapshot,
    systems: ReadonlyMap<string, SystemsRow>,
    active: readonly LinksRow[],
): Map<string, HeldData[]> {
    const all = nodes(s);
    const held = new Map(
        all.map((c) => [
            c.id,
            new Map(
                ((c.system ? systems.get(c.system)?.dataCategories : null) ?? []).map((k) => [
                    k,
                    new Set([c.system ?? '']),
                ]),
            ),
        ]),
    );
    const from = new Map<string, string[]>();
    const add = (to: string, source: string): void => {
        from.set(to, [...(from.get(to) ?? []), source]);
    };
    for (const l of active) {
        if (toSource.has(l.kind)) add(l.source, l.target);
        if (toTarget.has(l.kind)) add(l.target, l.source);
    }
    for (let changed = true; changed;) {
        changed = false;
        for (const [id, sources] of from) {
            const mine = held.get(id);
            if (!mine) continue;
            for (const other of sources)
                for (const [k, origins] of held.get(other) ?? new Map<DataCategory, Set<string>>()) {
                    const set = mine.get(k) ?? new Set<string>();
                    for (const o of origins)
                        if (!set.has(o)) {
                            set.add(o);
                            changed = true;
                        }
                    mine.set(k, set);
                }
        }
    }
    return new Map(
        all.map((c): [string, HeldData[]] => {
            const mine = held.get(c.id) ?? new Map<DataCategory, Set<string>>();
            return [
                c.id,
                dataOrder
                    .filter((k) => mine.has(k))
                    .map((k) => {
                        const ids = [...(mine.get(k) ?? [])];
                        return {
                            category: k,
                            systems: sorted(ids.map((id) => systems.get(id)?.name ?? id)),
                            own: c.system !== null && ids.includes(c.system),
                        };
                    }),
            ];
        }),
    );
}

/** Support of a major with this end of support (ISO date or null) on `today` (ISO date). */
export function support(endOfSupport: string | null, today: string): Support {
    if (!endOfSupport) return 'unknown';
    if (endOfSupport < today) return 'ended';
    const days = (Date.parse(endOfSupport) - Date.parse(today)) / 86_400_000;
    return days <= endingWithinDays ? 'ending' : 'supported';
}

/** Frameworks by major: one row per major, with its support on `today` and the active components using it. */
export function majorRows(s: Snapshot, today: string): MajorRow[] {
    const { systems, label } = index(s);
    return s.frameworks.flatMap((f) =>
        f.majors.map((m) => {
            const users = s.components.filter(
                (c) => c.state === 'Active' && c.frameworks.some((u) => u.framework === f.id && u.major === m.version),
            );
            // an operating system's major is used by the active hosts that run it (D-23), and so by their active components
            const hosts = s.hosts.filter(
                (h) => h.state === 'Active' && h.operatingSystem === f.id && h.osVersion === m.version,
            );
            const onHosts = s.components.filter((c) => c.state === 'Active' && hosts.some((h) => h.id === c.host));
            return {
                id: `${f.id}/${m.version}`,
                frameworkId: f.id,
                framework: f.name,
                category: f.category,
                major: m.version,
                endOfSupport: m.endOfSupport,
                support: support(m.endOfSupport, today),
                usedBy: sorted([...users.map((c) => label(c.id)), ...hosts.map((h) => h.name)]),
                systems: sorted([...users, ...onHosts].map((c) => systems.get(c.system)?.name ?? c.system)),
            };
        }),
    );
}

/** Databases and shares with the components that use them. */
export function storeRows(s: Snapshot): StoreRow[] {
    return componentRows(s)
        .filter((r) => (r.kind === 'Database' || r.kind === 'Share') && r.state === 'Active')
        .map((r) => ({
            id: r.id,
            name: r.name,
            system: r.system,
            systemId: r.systemId,
            kind: r.kind,
            protection: r.protection,
            engine: r.frameworks,
            users: r.neededBy,
        }));
}
