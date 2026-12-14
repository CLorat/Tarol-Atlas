import type {
    BusinessProcessesRow,
    NeedsRow,
    ProtectionLevel,
    ProtectionNeed,
    SpaceTypeNeedsRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
} from './api';

// D-23: a process sets what it requires on each need. A need of a space, or of a kind of space, sets the protection level;
// a need of a technical system sets confidentiality, integrity and availability. A space earns the highest level among the
// active needs on it, the active needs of its type by an active process at the space's site, and the active spaces inside
// it; a technical system earns the highest of each of C, I and A among the active needs on it. Computed here because a list
// can't roll up the highest value of an enum yet (Tarol-Language 36).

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
}

export interface ProtectionNeeds {
    readonly spaces: readonly SpaceProtection[];
    readonly systems: readonly SystemProtection[];
    /** Active spaces and technical systems in use that nothing needs: no protection need is decided for them. */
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
    /** For a need of a kind of space: whether its process is active, and at which sites. */
    readonly processes: readonly BusinessProcessesRow[];
    readonly systems: readonly TechnicalSystemsRow[];
    readonly systemNeeds: readonly SystemNeedsRow[];
}

const higher = <T>(order: readonly T[], a: T | undefined, b: T | undefined): T | undefined =>
    a === undefined ? b : b === undefined ? a : order.indexOf(a) >= order.indexOf(b) ? a : b;

const byLevelThenName = (a: SpaceProtection, b: SpaceProtection) =>
    levels.indexOf(b.protection ?? 'Public') - levels.indexOf(a.protection ?? 'Public') ||
    (b.protection === undefined ? 0 : 1) - (a.protection === undefined ? 0 : 1) ||
    a.name.localeCompare(b.name);

const weight = (s: SystemProtection) =>
    [s.confidentiality, s.integrity, s.availability].reduce(
        (sum, n) => sum + (n === undefined ? -1 : scale.indexOf(n)),
        0,
    );
const byNeedsThenName = (a: SystemProtection, b: SystemProtection) =>
    weight(b) - weight(a) || a.name.localeCompare(b.name);

const highest = (
    needs: readonly SystemNeedsRow[],
    of: (n: SystemNeedsRow) => ProtectionNeed,
): ProtectionNeed | undefined => needs.reduce<ProtectionNeed | undefined>((m, n) => higher(scale, m, of(n)), undefined);

export function protectionNeeds(input: ProtectionInput): ProtectionNeeds {
    const active = input.spaces.filter((s) => s.state === 'Active');
    const ids = new Set(active.map((s) => s.id));
    const process = new Map(input.processes.map((p) => [p.id, p]));

    // the needs on each space: its own, then those of its type by an active process at its site
    const direct = new Map<string, { source: Source; protection: ProtectionLevel }[]>();
    const add = (space: string, source: Source, protection: ProtectionLevel) =>
        direct.set(space, [...(direct.get(space) ?? []), { source, protection }]);
    for (const n of input.spaceNeeds)
        if (n.state === 'Active' && ids.has(n.space)) add(n.space, { process: n.processName ?? '' }, n.protection);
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

    const earned = new Map<string, ProtectionLevel | undefined>();
    // depth first; a space already on the path is not entered again (the model has no cycle check yet, D-20)
    const earn = (id: string, path: ReadonlySet<string>): ProtectionLevel | undefined => {
        if (earned.has(id)) return earned.get(id);
        let level: ProtectionLevel | undefined;
        for (const n of direct.get(id) ?? []) level = higher(levels, level, n.protection);
        for (const child of inside.get(id) ?? [])
            if (!path.has(child.id)) level = higher(levels, level, earn(child.id, new Set([...path, child.id])));
        earned.set(id, level);
        return level;
    };

    const spaces = active
        .map((s): SpaceProtection => ({
            id: s.id,
            name: s.name,
            where: s.siteName ?? '',
            protection: earn(s.id, new Set([s.id])),
            neededBy: (direct.get(s.id) ?? []).map((n) => n.source),
            through: (inside.get(s.id) ?? [])
                .filter((c) => earn(c.id, new Set([s.id, c.id])) !== undefined)
                .map((c) => c.name),
        }))
        .sort(byLevelThenName);

    const systems = input.systems
        .filter((a) => a.state === 'InUse')
        .map((a): SystemProtection => {
            const mine = input.systemNeeds.filter((n) => n.state === 'Active' && n.technicalSystem === a.id);
            return {
                id: a.id,
                name: a.name,
                where: a.typeName ?? '',
                confidentiality: highest(mine, (n) => n.confidentiality),
                integrity: highest(mine, (n) => n.integrity),
                availability: highest(mine, (n) => n.availability),
                neededBy: mine.map((n) => ({ process: n.processName ?? '' })),
            };
        })
        .sort(byNeedsThenName);

    return {
        spaces,
        systems,
        unneeded: [
            ...spaces
                .filter((s) => s.protection === undefined)
                .map((s) => ({ kind: 'space' as const, id: s.id, name: s.name })),
            ...systems
                .filter((a) => a.neededBy.length === 0)
                .map((a) => ({ kind: 'system' as const, id: a.id, name: a.name })),
        ],
    };
}
