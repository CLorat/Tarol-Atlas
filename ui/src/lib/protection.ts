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
// it; a technical system earns the highest of each of C, I and A among the active needs on it and its parts in use (D-26),
// to any depth. Computed here because a list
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
    /** Its parts in use that earn a need, by name (D-26). */
    readonly through: readonly string[];
    /** The system in use it is part of, by name: a part nothing needs is covered by its whole (D-26). */
    readonly partOf?: string | undefined;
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

    // a whole earns what its parts in use earn (D-26), depth first; a part is set when it is added, so there is no cycle,
    // but a system already on the path is not entered again
    const inUse = input.systems.filter((a) => a.state === 'InUse');
    const inUseIds = new Set(inUse.map((a) => a.id));
    const nameOf = new Map(inUse.map((a) => [a.id, a.name]));
    const parts = new Map<string, TechnicalSystemsRow[]>();
    for (const a of inUse)
        if (a.parent !== null && inUseIds.has(a.parent)) parts.set(a.parent, [...(parts.get(a.parent) ?? []), a]);
    type Cia = Pick<SystemProtection, 'confidentiality' | 'integrity' | 'availability'>;
    const needsOf = (id: string) => input.systemNeeds.filter((n) => n.state === 'Active' && n.technicalSystem === id);
    const cia = new Map<string, Cia>();
    const earnCia = (id: string, path: ReadonlySet<string>): Cia => {
        const known = cia.get(id);
        if (known !== undefined) return known;
        const mine = needsOf(id);
        let c: Cia = {
            confidentiality: highest(mine, (n) => n.confidentiality),
            integrity: highest(mine, (n) => n.integrity),
            availability: highest(mine, (n) => n.availability),
        };
        for (const part of parts.get(id) ?? []) {
            if (path.has(part.id)) continue;
            const p = earnCia(part.id, new Set([...path, part.id]));
            c = {
                confidentiality: higher(scale, c.confidentiality, p.confidentiality),
                integrity: higher(scale, c.integrity, p.integrity),
                availability: higher(scale, c.availability, p.availability),
            };
        }
        cia.set(id, c);
        return c;
    };
    const earnsAny = (c: Cia) =>
        c.confidentiality !== undefined || c.integrity !== undefined || c.availability !== undefined;

    const systems = inUse
        .map((a): SystemProtection => ({
            id: a.id,
            name: a.name,
            where: a.typeName ?? '',
            ...earnCia(a.id, new Set([a.id])),
            neededBy: needsOf(a.id).map((n) => ({ process: n.processName ?? '' })),
            through: (parts.get(a.id) ?? [])
                .filter((p) => earnsAny(earnCia(p.id, new Set([a.id, p.id]))))
                .map((p) => p.name)
                .sort((x, y) => x.localeCompare(y)),
            partOf: a.parent === null ? undefined : nameOf.get(a.parent),
        }))
        .sort(byNeedsThenName);

    return {
        spaces,
        systems,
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

/**
 * Parts in use whose whole is no longer used (D-26): retiring a system can't also ask about its parts yet (a command asks
 * one list, Tarol-Language 40), so they are a to-do: retire the part, or keep it as a system of its own by adding it anew.
 */
export function partsOfRetiredSystems(
    systems: readonly TechnicalSystemsRow[],
): readonly { readonly id: string; readonly name: string; readonly whole: string }[] {
    const retired = new Map(systems.filter((a) => a.state === 'Retired').map((a) => [a.id, a.name]));
    return systems
        .filter((a) => a.state === 'InUse' && a.parent !== null && retired.has(a.parent))
        .map((a) => ({ id: a.id, name: a.name, whole: retired.get(a.parent ?? '') ?? '' }))
        .sort((x, y) => x.name.localeCompare(y.name));
}
