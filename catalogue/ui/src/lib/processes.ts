// Business processes (catalogue D-78, ADR-006 E-30): what the business does with its systems. A process runs on systems,
// each optionally narrowed to a subsystem (P-22), needed or helpful (P-23).
import type { BusinessProcessState, ProtectionNeed, RecoveryObjective, Reliance } from './api';
import type { Snapshot } from './landscape';
import { partLabel } from './subsystems';

/** A system (or one of its subsystems) a process runs on. */
export interface ProcessPart {
    readonly systemId: string;
    /** "ERP / Finance", or the system's name when the process runs on all of it. */
    readonly label: string;
    readonly reliance: Reliance;
}

export interface ProcessRow {
    readonly id: string;
    readonly name: string;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly hours: string;
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
    readonly rto: RecoveryObjective | null;
    readonly rpo: RecoveryObjective | null;
    /** What it runs on, needed first, then by label. */
    readonly runsOn: readonly ProcessPart[];
    /** The systems it runs on, by name, sorted. */
    readonly systems: readonly string[];
    readonly state: BusinessProcessState;
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

/** Every process with what it runs on. */
export function processRows(s: Snapshot): ProcessRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const subsystems = new Map(s.subsystems.map((x) => [x.id, x.name]));
    const teams = new Map(s.teams.map((x) => [x.id, x.name]));
    return s.processes.map((p) => {
        const runsOn = p.uses
            .map((u): ProcessPart => {
                const system = systems.get(u.system) ?? u.system;
                return {
                    systemId: u.system,
                    label: u.subsystem ? partLabel(system, subsystems.get(u.subsystem) ?? u.subsystem) : system,
                    reliance: u.reliance,
                };
            })
            .sort((a, b) => (a.reliance === b.reliance ? byText(a.label, b.label) : a.reliance === 'Needed' ? -1 : 1));
        return {
            id: p.id,
            name: p.name,
            owner: p.team ? (teams.get(p.team) ?? p.teamName ?? '') : '',
            ownerId: p.team,
            hours: p.hours ?? '',
            confidentiality: p.confidentiality,
            integrity: p.integrity,
            availability: p.availability,
            rto: p.recoveryTime,
            rpo: p.recoveryPoint,
            runsOn,
            systems: [...new Set(runsOn.map((r) => systems.get(r.systemId) ?? r.systemId))].sort(byText),
            state: p.state,
        };
    });
}
