// Hosts (D-23): the rows of the Hosts list, computed over the snapshot like the other lists (landscape.ts says why): the
// operating system with its major's end of support, and the active components on a host with their systems. Pure
// functions, unit-tested in hosts.test.ts.
import type { EnvironmentKind, HostKind, HostState, MaintenanceWindowsRow } from './api';
import { nextOccurrence, type Occurrence } from './windows';
import {
    componentRows,
    environmentOrder,
    recoveryRank,
    support,
    type Objective,
    type Snapshot,
    type Support,
} from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

export interface HostRow {
    readonly id: string;
    readonly name: string;
    readonly kind: HostKind;
    /** The operating system's name (a framework, D-4); empty when none is recorded. */
    readonly os: string;
    /** Its major: `24.04`, `2019`; empty when none is recorded. */
    readonly osVersion: string;
    readonly endOfSupport: string | null;
    /** The support of the operating system's major on `today`; `null` without an operating system. */
    readonly support: Support | null;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    /** The site it is at (D-24): its name, empty when none is recorded, and its id. */
    readonly site: string;
    readonly siteId: string | null;
    /** The segment it sits in (D-25): its name, empty when none is recorded, and its id. */
    readonly segment: string;
    readonly segmentId: string | null;
    readonly state: HostState;
    /** Active components on it, as `System/component`, sorted. */
    readonly components: readonly string[];
    /** Their systems, sorted, and their ids (for "Show on map"). */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The environments of those systems (D-34), production first; more than one: a host shared across environments. */
    readonly environments: readonly EnvironmentKind[];
    /** Its patch window (D-32): its name, empty when none is agreed, its id, and the window's next coming at `now`. */
    readonly patchWindow: string;
    readonly patchWindowId: string | null;
    /** The switch it is connected to (D-40), by name; empty when none is recorded. */
    readonly connectedTo: string;
    readonly nextPatch: Occurrence | null;
    /** The strictest RTO of its active components (D-30): when the host is down, everything on it is; null without one. */
    readonly rto: HostObjective | null;
}

/** A host's strictest objective, with the component that needs it (`System/component`). */
export interface HostObjective extends Objective {
    readonly component: string;
}

/** Every host, with its operating system's support on `today` and the active components that run on it. */
export function hostRows(s: Snapshot, today: string, now: Date = new Date(`${today}T12:00:00Z`)): HostRow[] {
    const windows = new Map(s.maintenanceWindows.map((w) => [w.id, w]));
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    const sites = new Map(s.sites.map((x) => [x.id, x.name]));
    const segments = new Map(s.segments.map((x) => [x.id, x.name]));
    const rows = componentRows(s);
    const environmentOf = new Map(s.systems.map((x) => [x.id, x.environment]));
    // an active window's next coming; none without a window
    const nextPatch = (w: MaintenanceWindowsRow | undefined): Occurrence | null =>
        w?.state === 'Active' ? nextOccurrence(w, now) : null;
    return s.hosts.map((h) => {
        const on = s.components.filter((c) => c.host === h.id && c.state === 'Active');
        const environments = new Set(on.map((c) => environmentOf.get(c.system) ?? 'Production'));
        // the strictest first; on a tie the component first by its label, so the row is the same on every load
        const strictest = rows
            .filter((r) => r.hostId === h.id && r.state === 'Active' && r.recovery.rto !== null)
            .sort(
                (a, b) =>
                    recoveryRank(a.recovery.rto?.objective) - recoveryRank(b.recovery.rto?.objective) ||
                    byText(`${a.system}/${a.name}`, `${b.system}/${b.name}`),
            )[0];
        const os = h.operatingSystem ? frameworks.get(h.operatingSystem) : undefined;
        const major = os?.majors.find((m) => m.version === h.osVersion);
        const endOfSupport = major?.endOfSupport ?? null;
        return {
            id: h.id,
            name: h.name,
            kind: h.kind,
            os: os?.name ?? h.operatingSystemName ?? '',
            osVersion: h.osVersion ?? '',
            endOfSupport,
            support: h.operatingSystem ? support(endOfSupport, today) : null,
            owner: h.teamName ?? '',
            ownerId: h.team,
            site: h.site ? (h.siteName ?? sites.get(h.site) ?? '') : '',
            siteId: h.site,
            segment: h.segment ? (h.segmentName ?? segments.get(h.segment) ?? '') : '',
            segmentId: h.segment,
            state: h.state,
            components: sorted(on.map((c) => `${systems.get(c.system) ?? c.system}/${c.name}`)),
            systems: sorted(on.map((c) => systems.get(c.system) ?? c.system)),
            systemIds: sorted(on.map((c) => c.system)),
            environments: environmentOrder.filter((e) => environments.has(e)),
            patchWindow: h.patchWindow ? (h.patchWindowName ?? windows.get(h.patchWindow)?.name ?? '') : '',
            connectedTo: h.connectedTo ? (h.connectedToName ?? '') : '',
            patchWindowId: h.patchWindow,
            nextPatch: nextPatch(h.patchWindow ? windows.get(h.patchWindow) : undefined),
            rto:
                strictest?.recovery.rto != null
                    ? { ...strictest.recovery.rto, component: `${strictest.system}/${strictest.name}` }
                    : null,
        };
    });
}
