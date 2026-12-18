// A scope's statement and the scopes' to-dos (ISO/IEC 27001 4.3), computed from the scope and the lists it names (pure, so it
// is tested without a server).
import type {
    BusinessAreasRow,
    BusinessProcessesRow,
    InterfaceKind,
    RegimeKind,
    RegimesRow,
    RequirementSource,
    RequirementsRow,
    ScopeDetails,
    ScopesRow,
    SitesRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
} from './api';

interface Named {
    readonly id: string;
    readonly name: string;
}

/** What a scope statement shows: what is in, what is out and why, what is undecided, what crosses the boundary. */
export interface Statement {
    readonly areasIn: readonly (Named & { readonly processes: readonly string[] })[];
    readonly sitesIn: readonly Named[];
    readonly areasOut: readonly (Named & { readonly reason: string })[];
    readonly sitesOut: readonly (Named & { readonly reason: string })[];
    /** Active business areas and open sites the scope neither covers nor leaves out. */
    readonly undecided: readonly Named[];
    readonly interfaces: readonly {
        readonly kind: InterfaceKind;
        readonly counterpart: string;
        readonly description: string | null;
    }[];
    /**
     * The requirements in force that the management system addresses (4.2 c) and that apply to a business area or site in
     * the scope, or to an asset in it (D-22): an active space at a site in scope or its type, a technical system in use that
     * an active process of an area in scope needs, or its type. Standards first, then laws, contracts and the rest, each by title. A scope is integrated (D-14): ISO/IEC
     * 27001, ISO 9001 or GDP are among these requirements, not a property of the scope.
     */
    readonly requirements: readonly {
        readonly id: string;
        readonly title: string;
        readonly source: RequirementSource;
        readonly party: string | null;
        readonly reference: string | null;
    }[];
    /**
     * The regimes the scope's processes fall under (D-17): every regime named by an active process of a business area in
     * scope, by name, each with those processes by name. A scope is integrated: it takes its regimes from its processes.
     */
    readonly regimes: readonly (Named & { readonly kind: RegimeKind | null; readonly processes: readonly string[] })[];
}

/** The assets a scope reaches through its sites and the processes of its areas (D-22); without them only areas and sites count. */
export interface Assets {
    readonly spaces: readonly SpacesRow[];
    readonly systems: readonly TechnicalSystemsRow[];
    readonly systemNeeds: readonly SystemNeedsRow[];
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);
const sourceOrder: Record<RequirementSource, number> = { Standard: 0, Law: 1, Contract: 2, Treatment: 3, Other: 4 };

/** A scope's statement from its details and the current lists; an id no list knows shows as the id. */
export function statement(
    scope: ScopeDetails,
    areas: readonly BusinessAreasRow[],
    processes: readonly BusinessProcessesRow[],
    sites: readonly SitesRow[],
    requirements: readonly RequirementsRow[],
    regimes: readonly RegimesRow[] = [],
    assets: Assets = { spaces: [], systems: [], systemNeeds: [] },
): Statement {
    const area = new Map(areas.map((a) => [a.id, a]));
    const site = new Map(sites.map((s) => [s.id, s]));
    const areaName = (id: string): string => area.get(id)?.name ?? id;
    const siteName = (id: string): string => site.get(id)?.name ?? id;
    const inAreas = new Set<string>(scope.areas);
    const regime = new Map(regimes.map((r) => [r.id, r]));
    const under = new Map<string, string[]>();
    for (const p of processes)
        if (p.state === 'Active' && inAreas.has(p.area))
            for (const r of p.regimes) under.set(r, [...(under.get(r) ?? []), p.name]);
    const inSites = new Set<string>(scope.sites);
    const decided = new Set<string>([
        ...scope.areas,
        ...scope.sites,
        ...scope.excludedAreas.map((x) => x.area),
        ...scope.excludedSites.map((x) => x.site),
    ]);
    const spacesIn = assets.spaces.filter((x) => x.state === 'Active' && inSites.has(x.site));
    const processesIn = new Set(processes.filter((p) => p.state === 'Active' && inAreas.has(p.area)).map((p) => p.id));
    const needed = new Set(
        assets.systemNeeds
            .filter((n) => n.state === 'Active' && processesIn.has(n.process))
            .map((n) => n.technicalSystem),
    );
    const systemsIn = assets.systems.filter((x) => x.state === 'InUse' && needed.has(x.id));
    const reached = new Set<string>([
        ...spacesIn.flatMap((x) => [x.id, x.type]),
        ...systemsIn.flatMap((x) => [x.id, x.type]),
    ]);
    const throughAssets = (r: RequirementsRow): boolean =>
        [...r.spaces, ...r.spaceTypes, ...r.systems, ...r.systemTypes].some((id) => reached.has(id));
    const taken = requirements
        .filter(
            (r) =>
                r.state === 'InForce' &&
                r.addressed &&
                (r.areas.some((a) => inAreas.has(a)) || r.sites.some((s) => inSites.has(s)) || throughAssets(r)),
        )
        .map((r) => ({
            id: r.id,
            title: r.title,
            source: r.source,
            party: r.partyName ?? null,
            reference: r.reference,
        }))
        .sort((a, b) => sourceOrder[a.source] - sourceOrder[b.source] || a.title.localeCompare(b.title));
    return {
        areasIn: scope.areas
            .map((id) => ({
                id,
                name: areaName(id),
                processes: processes
                    .filter((p) => p.area === id && p.state === 'Active')
                    .map((p) => p.name)
                    .sort((a, b) => a.localeCompare(b)),
            }))
            .sort(byName),
        sitesIn: scope.sites.map((id) => ({ id, name: siteName(id) })).sort(byName),
        areasOut: scope.excludedAreas
            .map((x) => ({ id: x.area, name: areaName(x.area), reason: x.reason }))
            .sort(byName),
        sitesOut: scope.excludedSites
            .map((x) => ({ id: x.site, name: siteName(x.site), reason: x.reason }))
            .sort(byName),
        undecided: [
            ...areas.filter((a) => a.state === 'Active' && !decided.has(a.id)).sort(byName),
            ...sites.filter((s) => s.state === 'Open' && !decided.has(s.id)).sort(byName),
        ].map((x) => ({ id: x.id, name: x.name })),
        interfaces: [...scope.interfaces].sort(
            (a, b) => a.kind.localeCompare(b.kind) || a.counterpart.localeCompare(b.counterpart),
        ),
        requirements: taken,
        regimes: [...under]
            .map(([id, names]) => ({
                id,
                name: regime.get(id)?.name ?? id,
                kind: regime.get(id)?.kind ?? null,
                processes: names.sort((a, b) => a.localeCompare(b)),
            }))
            .sort(byName),
    };
}

/** An active business area or open site that an active scope neither covers nor leaves out. */
export interface Undecided {
    readonly scope: Named;
    readonly item: Named & { readonly kind: 'area' | 'site' };
}

/** The undecided areas and sites of every active scope, by scope, areas before sites, each by name. */
export function undecided(
    scopes: readonly ScopesRow[],
    areas: readonly BusinessAreasRow[],
    sites: readonly SitesRow[],
): readonly Undecided[] {
    return scopes
        .filter((s) => s.state === 'Active')
        .sort(byName)
        .flatMap((s) => {
            const decided = new Set<string>([
                ...s.areas,
                ...s.sites,
                ...s.excludedAreas.map((x) => x.area),
                ...s.excludedSites.map((x) => x.site),
            ]);
            const scope = { id: s.id, name: s.name };
            return [
                ...areas
                    .filter((a) => a.state === 'Active' && !decided.has(a.id))
                    .sort(byName)
                    .map((a) => ({ scope, item: { id: a.id, name: a.name, kind: 'area' as const } })),
                ...sites
                    .filter((x) => x.state === 'Open' && !decided.has(x.id))
                    .sort(byName)
                    .map((x) => ({ scope, item: { id: x.id, name: x.name, kind: 'site' as const } })),
            ];
        });
}
