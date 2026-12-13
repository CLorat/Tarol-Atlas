// A list's state in the URL (ADR-005 §4 item 3), so a filtered list is a link and survives a reload.
//
// The state is in the page's query string, before the hash:
// `?list=components&kind=Database&kind=FileShare&q=nightly#/components`. A filter's several values are repeated keys, not
// a comma list: an owner's or a system's name may hold a comma (port-notes).
// ScreenApp's router takes the whole hash as the route's path (`hashPath`), so `#/components?kind=…` matches no route;
// a URL-state helper for ScreenApp routes is an upstream suggestion (docs/upstream-suggestions.md, Tarol-Svelte 24).
// `list` names the list the state belongs to: another list's page starts from its defaults.
import type { ChosenValue, SortDirection } from '@clorat/tarol-components';
import type { ListDefinition } from './lists';
import { directions, type Direction } from './map/landscape-graph';

/** What a person chose on a list: ListScreen's bindable `chosen`, `search`, `sort`, `sortDirection` and `tab`. */
export interface ListState {
    /** The chosen values per filter key: an array (every filter takes several, LandscapeList), `null` for "All". */
    readonly chosen: Readonly<Record<string, ChosenValue>>;
    readonly search: string;
    /** undefined: the list's default sort. */
    readonly sort: string | undefined;
    readonly direction: SortDirection | undefined;
    /** `*`: "All". */
    readonly tab: string;
}

/** The query's own names; a filter's key must be none of them (lists.test.ts). */
export const reserved: readonly string[] = [
    'list',
    'q',
    'sort',
    'dir',
    'tab',
    'show',
    'impact',
    'isolate',
    'follow',
    'hops',
    'view',
];

export const initialState: ListState = { chosen: {}, search: '', sort: undefined, direction: undefined, tab: '*' };

/** The state of `list` in a query string (`location.search`); the initial state when the query is another list's. */
export function readState<T>(query: string, list: ListDefinition<T>): ListState {
    const p = new URLSearchParams(query);
    if (p.get('list') !== list.key) return initialState;
    const chosen: Record<string, ChosenValue> = {};
    for (const f of list.filters) {
        const v = [...new Set(p.getAll(f.key))];
        if (v.length > 0) chosen[f.key] = v;
    }
    const dir = p.get('dir');
    return {
        chosen,
        search: p.get('q') ?? '',
        sort: p.get('sort') ?? undefined,
        direction: dir === 'ascending' || dir === 'descending' ? dir : undefined,
        tab: p.get('tab') ?? '*',
    };
}

/** The query string of a list's state (`?list=…`), empty when nothing differs from the list's initial state. */
export function writeState<T>(
    list: ListDefinition<T>,
    state: ListState,
    show: boolean | 'map' | 'impact' = false,
): string {
    const p = new URLSearchParams();
    for (const f of list.filters) {
        const v = state.chosen[f.key];
        for (const x of v == null ? [] : typeof v === 'string' ? [v] : v) p.append(f.key, x);
    }
    if (state.search.trim() !== '') p.set('q', state.search);
    if (state.sort !== undefined) p.set('sort', state.sort);
    if (state.direction !== undefined) p.set('dir', state.direction);
    if (state.tab !== '*') p.set('tab', state.tab);
    if (p.size === 0 && !show) return '';
    p.set('list', list.key);
    // the map lights the rows' systems (M2); the impact page starts from the rows (D-46)
    if (show) p.set('show', show === 'impact' ? 'impact' : 'map');
    // `list` first, so the link reads from what it is about
    const rest = [...p].filter(([k]) => k !== 'list');
    return `?${new URLSearchParams([['list', list.key], ...rest]).toString()}`;
}

/** The list named by the query (`list=…`) when it asks to be shown on the map (`show=map`). */
export function shownList(query: string): string | undefined {
    const p = new URLSearchParams(query);
    return p.get('show') === 'map' ? (p.get('list') ?? undefined) : undefined;
}

/** The query without the map's request (`show=map`): the list's state stays. */
export function withoutShow(query: string): string {
    const p = new URLSearchParams(query);
    p.delete('show');
    return p.size === 0 ? '' : `?${p.toString()}`;
}

/** The map's isolation asked for by the query (`isolate=<id>&follow=needs|neededBy|both&hops=1|2|3|all`, V3). */
export function isolationOf(
    query: string,
): { readonly id: string; readonly hops: number; readonly direction: Direction } | undefined {
    const p = new URLSearchParams(query);
    const id = p.get('isolate');
    if (!id) return undefined;
    const follow = p.get('follow');
    const direction = directions.find((d) => d === follow) ?? 'both';
    const h = p.get('hops');
    const hops = h === 'all' ? Infinity : h === '2' || h === '3' ? Number(h) : 1;
    return { id, hops, direction };
}

/** The query without the map's isolation: a reload then shows everything. */
export function withoutIsolation(query: string): string {
    const p = new URLSearchParams(query);
    for (const k of ['isolate', 'follow', 'hops']) p.delete(k);
    return p.size === 0 ? '' : `?${p.toString()}`;
}

/** The query that opens the map with a box isolated, e.g. what needs a component (`hops`: `Infinity` for all). */
export function isolationQuery(id: string, direction: Direction, hops: number): string {
    const p = new URLSearchParams([
        ['isolate', id],
        ['follow', direction],
        ['hops', hops === Infinity ? 'all' : String(hops)],
    ]);
    return `?${p.toString()}`;
}

/** The map's view in a query (`?view=network`, D-25): the systems when absent. */
export function mapViewOf(search: string): 'systems' | 'network' {
    return new URLSearchParams(search).get('view') === 'network' ? 'network' : 'systems';
}

/** The query with the map's view set; the systems view leaves it out. */
export function withMapView(search: string, view: 'systems' | 'network'): string {
    const q = new URLSearchParams(search);
    if (view === 'network') q.set('view', 'network');
    else q.delete('view');
    const text = q.toString();
    return text ? `?${text}` : '';
}
