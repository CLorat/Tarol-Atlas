// The process landscape and the business to-dos, computed from the business areas, processes and issues (pure, so it is
// tested without a server). The landscape follows the usual process map (D-6): management on top, the value-creating core
// in the middle, the supporting areas below.
import type { AreaKind, BusinessAreasRow, BusinessProcessesRow, IssuesRow } from './api';

/** One business area on the map, with its active processes by name. */
export interface LandscapeArea {
    readonly id: string;
    readonly name: string;
    readonly owner: string | null;
    readonly processes: readonly { readonly id: string; readonly name: string }[];
}

/** The active business areas by kind, each band ordered by name. */
export type Landscape = Readonly<Record<AreaKind, readonly LandscapeArea[]>>;

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** The map of the active business areas and their active processes; retired ones don't show. */
export function landscape(areas: readonly BusinessAreasRow[], processes: readonly BusinessProcessesRow[]): Landscape {
    const map: Record<AreaKind, LandscapeArea[]> = { Management: [], Core: [], Supporting: [] };
    for (const a of areas.filter((x) => x.state === 'Active').sort(byName)) {
        map[a.kind].push({
            id: a.id,
            name: a.name,
            owner: a.ownerName ?? null,
            processes: processes
                .filter((p) => p.area === a.id && p.state === 'Active')
                .map((p) => ({ id: p.id, name: p.name }))
                .sort(byName),
        });
    }
    return map;
}

/** What the business domain shows as to do (to-dos, not findings). */
export interface BusinessToDos {
    /** Open issues whose review date is today or past, the oldest first. */
    readonly issuesDue: readonly { readonly id: string; readonly title: string; readonly reviewOn: string }[];
    /** Open issues without a review date: nobody looks at them again. */
    readonly issuesWithoutReview: readonly { readonly id: string; readonly title: string }[];
    /** Active core areas without an active process: the value creation they stand for is not described. */
    readonly coreAreasWithoutProcesses: readonly { readonly id: string; readonly name: string }[];
}

/** The business to-dos on `today` (yyyy-mm-dd, the server's date format). */
export function businessToDos(
    areas: readonly BusinessAreasRow[],
    issues: readonly IssuesRow[],
    today: string,
): BusinessToDos {
    const open = issues.filter((i) => i.state === 'Open');
    return {
        issuesDue: open
            .flatMap((i) =>
                i.reviewOn !== null && i.reviewOn <= today ? [{ id: i.id, title: i.title, reviewOn: i.reviewOn }] : [],
            )
            .sort((a, b) => a.reviewOn.localeCompare(b.reviewOn) || a.title.localeCompare(b.title)),
        issuesWithoutReview: open
            .filter((i) => i.reviewOn === null)
            .map((i) => ({ id: i.id, title: i.title }))
            .sort((a, b) => a.title.localeCompare(b.title)),
        coreAreasWithoutProcesses: areas
            .filter((a) => a.state === 'Active' && a.kind === 'Core' && (a.processes ?? 0) === 0)
            .map((a) => ({ id: a.id, name: a.name }))
            .sort(byName),
    };
}
