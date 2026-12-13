// A system's lifecycle in place (ADR-006 E-8, D-55): the step that usually follows where it stands, and the systems that
// still depend on it. Shown on the system's page as a suggestion with the form that does it, never as a finding (D-22).
// Pure functions, unit-tested in lifecycle.test.ts.
import type { Snapshot } from './landscape';

export type NextStep =
    /** Planned without a go-live date. */
    | 'planGoLive'
    /** Its go-live date passed and it is still planned. */
    | 'goLiveOverdue'
    /** Its sunset date passed and it is still live. */
    | 'sunsetOverdue'
    /** In sunset without a retirement date. */
    | 'planRetirement'
    /** Its retirement date passed and it is still in sunset. */
    | 'retirementOverdue';

export interface Lifecycle {
    readonly next: NextStep | null;
    /** Other systems with an active component that needs one of its active components (an active link), by name. */
    readonly dependants: readonly string[];
}

/** Where a system stands and what usually follows, on `today` (`YYYY-MM-DD`). */
export function lifecycle(s: Snapshot, systemId: string, today: string): Lifecycle {
    const system = s.systems.find((x) => x.id === systemId);
    if (!system) return { next: null, dependants: [] };
    const components = new Map(s.components.map((c) => [c.id, c]));
    const names = new Map(s.systems.map((x) => [x.id, x.name]));
    const dependants = new Set<string>();
    for (const l of s.links) {
        if (l.state !== 'Active') continue;
        const source = components.get(l.source);
        const target = components.get(l.target);
        if (source?.state !== 'Active' || target?.state !== 'Active') continue;
        if (target.system === systemId && source.system !== systemId)
            dependants.add(names.get(source.system) ?? source.system);
    }
    const passed = (day: string | null): boolean => day !== null && day < today;
    let next: NextStep | null = null;
    if (system.state === 'Planned')
        next = !system.goLiveOn ? 'planGoLive' : passed(system.goLiveOn) ? 'goLiveOverdue' : null;
    else if (system.state === 'Live') next = passed(system.sunsetOn) ? 'sunsetOverdue' : null;
    else if (system.state === 'Retiring')
        next = !system.retireOn ? 'planRetirement' : passed(system.retireOn) ? 'retirementOverdue' : null;
    return { next, dependants: [...dependants].sort((a, b) => a.localeCompare(b, 'en')) };
}
