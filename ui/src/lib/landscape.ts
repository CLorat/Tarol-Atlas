// The process landscape and the business to-dos, computed from the business domains, areas and processes (pure, so
// it is tested without a server). The landscape follows the usual process map (D-6, D-19): the management processes on top,
// the value-creating processes in the middle as one pillar per business domain, the supporting processes below. A process's
// kind and its domains are its own, not its area's. A domain's subdomains (D-25) are grouped inside its pillar, and what
// a subdomain has counts toward its domain.
import type { BusinessAreasRow, BusinessDomainsRow, BusinessProcessesRow, ProcessKind } from './api';

/** One process on the map: its area and the domains it supports, by name. */
export interface LandscapeProcess {
    readonly id: string;
    readonly name: string;
    readonly area: string | null;
    readonly domains: readonly string[];
}

/** A subdomain inside a pillar, with its value-creating processes by name. */
export interface LandscapeSubdomain {
    readonly id: string;
    readonly name: string;
    readonly processes: readonly LandscapeProcess[];
}

/** A business domain, a pillar, with its own value-creating processes and its subdomains, each by name. */
export interface LandscapePillar {
    readonly id: string;
    readonly name: string;
    readonly processes: readonly LandscapeProcess[];
    readonly subdomains: readonly LandscapeSubdomain[];
}

/** The active processes by kind; the value-creating ones by domain, the pillars by name. */
export interface Landscape {
    readonly Management: readonly LandscapeProcess[];
    readonly pillars: readonly LandscapePillar[];
    readonly Supporting: readonly LandscapeProcess[];
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** The active domains a domain is the pillar of: those whose active domain it is (a subdomain is in one pillar only). */
function topLevel(active: readonly BusinessDomainsRow[]): {
    readonly pillars: readonly BusinessDomainsRow[];
    readonly subdomainsOf: (id: string) => readonly BusinessDomainsRow[];
} {
    const ids = new Set(active.map((d) => d.id));
    const isSub = (d: BusinessDomainsRow): boolean => d.parent !== null && ids.has(d.parent);
    return {
        pillars: active.filter((d) => !isSub(d)),
        subdomainsOf: (id) => active.filter((d) => isSub(d) && d.parent === id),
    };
}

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
    const valueOf = (id: string): LandscapeProcess[] =>
        live.filter((p) => p.kind === 'ValueCreating' && p.domains.includes(id)).map(entry);
    const tree = topLevel(active);
    return {
        Management: of('Management'),
        pillars: tree.pillars.map((d) => ({
            id: d.id,
            name: d.name,
            processes: valueOf(d.id),
            subdomains: tree.subdomainsOf(d.id).map((s) => ({ id: s.id, name: s.name, processes: valueOf(s.id) })),
        })),
        Supporting: of('Supporting'),
    };
}

/** What the business domain shows as to do (to-dos, not findings). */
export interface BusinessToDos {
    /**
     * Active domains without an active value-creating process: the value they stand for is not described. A domain's
     * subdomains' processes count toward it (D-25); a subdomain needs its own.
     */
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
    const active = domains.filter((d) => d.state === 'Active');
    const tree = topLevel(active);
    const described = (d: BusinessDomainsRow): boolean =>
        valueFor.has(d.id) || tree.subdomainsOf(d.id).some((s) => valueFor.has(s.id));
    return {
        domainsWithoutValueProcesses: active
            .filter((d) => !described(d))
            .map((d) => ({ id: d.id, name: d.name }))
            .sort(byName),
    };
}
