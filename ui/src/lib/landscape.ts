// The process landscape and the business to-dos, computed from the business domains, areas and processes (pure, so
// it is tested without a server). The landscape follows the usual process map (D-6, D-19): the management processes on top,
// the value-creating processes in the middle as one pillar per business domain, the supporting processes below. A process's
// kind and its domains are its own, not its area's.
import type { BusinessAreasRow, BusinessDomainsRow, BusinessProcessesRow, ProcessKind } from './api';

/** One process on the map: its area and the domains it supports, by name. */
export interface LandscapeProcess {
    readonly id: string;
    readonly name: string;
    readonly area: string | null;
    readonly domains: readonly string[];
}

/** A business domain, a pillar, with its value-creating processes by name. */
export interface LandscapePillar {
    readonly id: string;
    readonly name: string;
    readonly processes: readonly LandscapeProcess[];
}

/** The active processes by kind; the value-creating ones by domain, the pillars by name. */
export interface Landscape {
    readonly Management: readonly LandscapeProcess[];
    readonly pillars: readonly LandscapePillar[];
    readonly Supporting: readonly LandscapeProcess[];
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** The map of the active domains and active processes; retired ones don't show. */
export function landscape(
    domains: readonly BusinessDomainsRow[],
    areas: readonly BusinessAreasRow[],
    processes: readonly BusinessProcessesRow[],
): Landscape {
    const active = domains.filter((d) => d.state === 'Active').sort(byName);
    const areaName = new Map(areas.map((a) => [a.id, a.name]));
    const live = processes.filter((p) => p.state === 'Active').sort(byName);
    const entry = (p: BusinessProcessesRow): LandscapeProcess => ({
        id: p.id,
        name: p.name,
        area: p.areaName ?? areaName.get(p.area) ?? null,
        domains: active.filter((d) => p.domains.includes(d.id)).map((d) => d.name),
    });
    const of = (kind: ProcessKind): LandscapeProcess[] => live.filter((p) => p.kind === kind).map(entry);
    return {
        Management: of('Management'),
        pillars: active.map((d) => ({
            id: d.id,
            name: d.name,
            processes: live.filter((p) => p.kind === 'ValueCreating' && p.domains.includes(d.id)).map(entry),
        })),
        Supporting: of('Supporting'),
    };
}

/** What the business domain shows as to do (to-dos, not findings). */
export interface BusinessToDos {
    /** Active domains without an active value-creating process: the value they stand for is not described. */
    readonly domainsWithoutValueProcesses: readonly { readonly id: string; readonly name: string }[];
}

/** The business to-dos. */
export function businessToDos(
    domains: readonly BusinessDomainsRow[],
    processes: readonly BusinessProcessesRow[],
): BusinessToDos {
    const valueFor = new Set(
        processes.filter((p) => p.state === 'Active' && p.kind === 'ValueCreating').flatMap((p) => p.domains),
    );
    return {
        domainsWithoutValueProcesses: domains
            .filter((d) => d.state === 'Active' && !valueFor.has(d.id))
            .map((d) => ({ id: d.id, name: d.name }))
            .sort(byName),
    };
}
