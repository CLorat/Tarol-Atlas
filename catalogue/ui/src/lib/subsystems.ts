// Subsystems (catalogue D-66 … D-68): the bounded parts of a system. A component names at most one; one without is part of
// its system's core, which the app names "(core)" (D-67), so every system's components are grouped the same way. A
// subsystem has no needs of its own: it shows the strictest of its active components (a rollup computed here, as D-11).
import type { DataCategory, ProtectionNeed, RecoveryObjective, SubsystemState } from './api';
import { dataOrder, needRank, recoveryRank, type ComponentRow, type Snapshot } from './landscape';

/** The app's name for a system's components outside any subsystem (D-67); no subsystem can take it (`SubsystemName`). */
export const core = '(core)';

/** "ERP / Finance", or "ERP / (core)" for the system's core: a facet's value, unique in the landscape. */
export const partLabel = (system: string, subsystem: string): string => `${system} / ${subsystem || core}`;

/** "ERP / Finance, HR": the parts of one system, in the order given; the system alone when none is named. */
export const partsLabel = (system: string, subsystems: readonly string[]): string =>
    subsystems.length === 0 ? system : `${system} / ${subsystems.join(', ')}`;

/** The strictest needs, objectives and data of a set of components: what a subsystem or the core shows. */
export interface Rollup {
    /** Active components counted. */
    readonly components: number;
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
    readonly rto: RecoveryObjective | null;
    readonly rpo: RecoveryObjective | null;
    /** The data categories any of them holds, in the model's order. */
    readonly data: readonly DataCategory[];
}

const highest = (needs: readonly ProtectionNeed[]): ProtectionNeed =>
    needs.reduce<ProtectionNeed>((a, b) => (needRank[b] > needRank[a] ? b : a), 'Normal');
const strictest = (objectives: readonly (RecoveryObjective | null)[]): RecoveryObjective | null =>
    objectives.reduce<RecoveryObjective | null>((a, b) => (recoveryRank(b) < recoveryRank(a) ? b : a), null);

/** The rollup of the active ones among `rows` (their effective needs, D-11; their objectives, D-30; their data, D-35). */
export function rollup(rows: readonly ComponentRow[]): Rollup {
    const active = rows.filter((r) => r.state === 'Active');
    const held = new Set(active.flatMap((r) => r.data.map((d) => d.category)));
    return {
        components: active.length,
        confidentiality: highest(active.map((r) => r.protection.confidentiality.need)),
        integrity: highest(active.map((r) => r.protection.integrity.need)),
        availability: highest(active.map((r) => r.protection.availability.need)),
        rto: strictest(active.map((r) => r.recovery.rto?.objective ?? null)),
        rpo: strictest(active.map((r) => r.recovery.rpo?.objective ?? null)),
        data: dataOrder.filter((k) => held.has(k)),
    };
}

/** A subsystem as the Subsystems list shows it: its system, team and the rollup of its components. */
export interface SubsystemRow extends Rollup {
    readonly id: string;
    readonly name: string;
    readonly system: string;
    readonly systemId: string;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly description: string;
    readonly state: SubsystemState;
}

/** Every subsystem with the rollup of its components (`components`: the rows of {@link componentRows}). */
export function subsystemRows(s: Snapshot, components: readonly ComponentRow[]): SubsystemRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const teams = new Map(s.teams.map((x) => [x.id, x.name]));
    return s.subsystems.map((x) => ({
        id: x.id,
        name: x.name,
        system: systems.get(x.system) ?? x.systemName ?? x.system,
        systemId: x.system,
        owner: x.team ? (teams.get(x.team) ?? x.teamName ?? '') : '',
        ownerId: x.team,
        description: x.description ?? '',
        state: x.state,
        ...rollup(components.filter((c) => c.subsystemId === x.id)),
    }));
}

/** One group of a system's page: a subsystem, or the core (`id` null), with its components and their rollup. */
export interface Part {
    readonly id: string | null;
    readonly name: string;
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: SubsystemState | null;
    readonly rows: readonly ComponentRow[];
    readonly rollup: Rollup;
}

/**
 * A system's components grouped by subsystem (D-67): its active subsystems by name, then the core. A retired subsystem
 * shows while a component still names it; the core shows when it has components or the system has no subsystem.
 */
export function partsOf(s: Snapshot, system: string, components: readonly ComponentRow[]): Part[] {
    const teams = new Map(s.teams.map((x) => [x.id, x.name]));
    const mine = components.filter((c) => c.systemId === system);
    const subsystems = s.subsystems
        .filter((x) => x.system === system && (x.state === 'Active' || mine.some((c) => c.subsystemId === x.id)))
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    const parts: Part[] = subsystems.map((x) => {
        const rows = mine.filter((c) => c.subsystemId === x.id);
        return {
            id: x.id,
            name: x.name,
            owner: x.team ? (teams.get(x.team) ?? x.teamName ?? '') : '',
            ownerId: x.team,
            state: x.state,
            rows,
            rollup: rollup(rows),
        };
    });
    const known = new Set(subsystems.map((x) => x.id));
    const rest = mine.filter((c) => c.subsystemId === null || !known.has(c.subsystemId));
    if (rest.length > 0 || parts.length === 0)
        parts.push({ id: null, name: core, owner: '', ownerId: null, state: null, rows: rest, rollup: rollup(rest) });
    return parts;
}

/** The subsystem name of every component (empty: the core), by component id. */
export function subsystemNames(s: Snapshot): Map<string, string> {
    const names = new Map(s.subsystems.map((x) => [x.id, x.name]));
    return new Map(
        s.components.map((c) => [c.id, c.subsystem ? (names.get(c.subsystem) ?? c.subsystemName ?? '') : '']),
    );
}

/** The systems split into subsystems: an active subsystem, or a component that names one. */
export function splitSystems(s: Snapshot): Set<string> {
    return new Set([
        ...s.subsystems.filter((x) => x.state === 'Active').map((x) => x.system),
        ...s.components.filter((c) => c.subsystem !== null).map((c) => c.system),
    ]);
}

/**
 * The parts of a system that `components` touch, for "what is affected" and "what goes down": the subsystem names, sorted,
 * the core last as "(core)"; none for a system that isn't split (its name says it all).
 */
export function partsTouched(s: Snapshot, components: Iterable<string>): Map<string, string[]> {
    const names = subsystemNames(s);
    const split = splitSystems(s);
    const systemOf = new Map(s.components.map((c) => [c.id, c.system]));
    const touched = new Map<string, Set<string>>();
    for (const c of components) {
        const system = systemOf.get(c);
        if (!system || !split.has(system)) continue;
        touched.set(system, (touched.get(system) ?? new Set()).add(names.get(c) ?? ''));
    }
    return new Map(
        [...touched].map(([system, set]) => [
            system,
            [...set].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'en'))).map((n) => n || core),
        ]),
    );
}
