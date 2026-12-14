import type { ApplicationNeedsRow, ApplicationsRow, NeedsRow, ProtectionLevel, ProtectionNeed, SpacesRow } from './api';

// D-21: a process says how sensitive it is (a protection level) and what harm a breach of confidentiality, integrity or
// availability would do; a space or application earns the highest of each among the active processes that need it, and a
// space also the highest of the active spaces inside it. Computed here because a list can't roll up the highest value of an
// enum yet (Tarol-Language 36).

const levels: readonly ProtectionLevel[] = ['Public', 'Internal', 'Restricted', 'HighSecurity'];
const needs: readonly ProtectionNeed[] = ['Normal', 'High', 'VeryHigh'];

/** What an asset earns: undefined where no process needs it (directly or, for a space, through what is inside it). */
export interface Earned {
    readonly protection?: ProtectionLevel | undefined;
    readonly confidentiality?: ProtectionNeed | undefined;
    readonly integrity?: ProtectionNeed | undefined;
    readonly availability?: ProtectionNeed | undefined;
}

export interface AssetProtection extends Earned {
    readonly id: string;
    readonly name: string;
    /** A space's site, an application's hosting kind. */
    readonly where: string;
    /** The active processes that need it directly, by name. */
    readonly neededBy: readonly string[];
    /** For a space: the active spaces inside it that earn something, by name. */
    readonly through: readonly string[];
}

export interface ProtectionNeeds {
    readonly spaces: readonly AssetProtection[];
    readonly applications: readonly AssetProtection[];
    /** Active spaces and applications in use that nothing needs: no protection need is decided for them. */
    readonly unneeded: readonly {
        readonly kind: 'space' | 'application';
        readonly id: string;
        readonly name: string;
    }[];
}

const higher = <T>(scale: readonly T[], a: T | undefined, b: T | undefined): T | undefined =>
    a === undefined ? b : b === undefined ? a : scale.indexOf(a) >= scale.indexOf(b) ? a : b;

const join = (a: Earned, b: Earned): Earned => ({
    protection: higher(levels, a.protection, b.protection),
    confidentiality: higher(needs, a.confidentiality, b.confidentiality),
    integrity: higher(needs, a.integrity, b.integrity),
    availability: higher(needs, a.availability, b.availability),
});

const fromNeed = (n: NeedsRow | ApplicationNeedsRow): Earned => ({
    protection: n.processProtection,
    confidentiality: n.processConfidentiality,
    integrity: n.processIntegrity,
    availability: n.processAvailability,
});

const rated = (e: Earned) =>
    e.protection !== undefined ||
    e.confidentiality !== undefined ||
    e.integrity !== undefined ||
    e.availability !== undefined;

// most sensitive first, then by name
const order = (a: AssetProtection, b: AssetProtection) =>
    levels.indexOf(b.protection ?? 'Public') - levels.indexOf(a.protection ?? 'Public') ||
    (rated(b) ? 1 : 0) - (rated(a) ? 1 : 0) ||
    a.name.localeCompare(b.name);

export function protectionNeeds(
    spaces: readonly SpacesRow[],
    spaceNeeds: readonly NeedsRow[],
    applications: readonly ApplicationsRow[],
    applicationNeeds: readonly ApplicationNeedsRow[],
): ProtectionNeeds {
    const active = spaces.filter((s) => s.state === 'Active');
    const ids = new Set(active.map((s) => s.id));
    const direct = new Map<string, NeedsRow[]>();
    for (const n of spaceNeeds)
        if (n.state === 'Active' && ids.has(n.space)) direct.set(n.space, [...(direct.get(n.space) ?? []), n]);
    const inside = new Map<string, SpacesRow[]>();
    for (const s of active)
        if (s.parent !== null && ids.has(s.parent)) inside.set(s.parent, [...(inside.get(s.parent) ?? []), s]);

    const earned = new Map<string, Earned>();
    // depth first; a space already on the path is not entered again (the model has no cycle check yet, D-20)
    const earn = (id: string, path: ReadonlySet<string>): Earned => {
        const known = earned.get(id);
        if (known) return known;
        let e: Earned = {};
        for (const n of direct.get(id) ?? []) e = join(e, fromNeed(n));
        for (const child of inside.get(id) ?? [])
            if (!path.has(child.id)) e = join(e, earn(child.id, new Set([...path, child.id])));
        earned.set(id, e);
        return e;
    };

    const spaceRows = active
        .map((s): AssetProtection => {
            const e = earn(s.id, new Set([s.id]));
            return {
                id: s.id,
                name: s.name,
                where: s.siteName ?? '',
                neededBy: (direct.get(s.id) ?? []).map((n) => n.processName ?? ''),
                through: (inside.get(s.id) ?? [])
                    .filter((c) => rated(earn(c.id, new Set([s.id, c.id]))))
                    .map((c) => c.name),
                ...e,
            };
        })
        .sort(order);

    const inUse = applications.filter((a) => a.state === 'InUse');
    const applicationRows = inUse
        .map((a): AssetProtection => {
            const mine = applicationNeeds.filter((n) => n.state === 'Active' && n.application === a.id);
            return {
                id: a.id,
                name: a.name,
                where: a.hosting,
                neededBy: mine.map((n) => n.processName ?? ''),
                through: [],
                ...mine.map(fromNeed).reduce(join, {}),
            };
        })
        .sort(order);

    return {
        spaces: spaceRows,
        applications: applicationRows,
        unneeded: [
            ...spaceRows.filter((s) => !rated(s)).map((s) => ({ kind: 'space' as const, id: s.id, name: s.name })),
            ...applicationRows
                .filter((a) => !rated(a))
                .map((a) => ({ kind: 'application' as const, id: a.id, name: a.name })),
        ],
    };
}
