// A list's state in the URL (ADR-005 §4 item 3), so a filtered list is a link and survives a reload.
//
// The state is in the page's query string, before the hash: `?list=components&kind=Database&q=nightly#/components`.
// ScreenApp's router takes the whole hash as the route's path (`hashPath`), so `#/components?kind=…` matches no route;
// a URL-state helper for ScreenApp routes is an upstream suggestion (docs/upstream-suggestions.md, Tarol-Svelte 24).
// `list` names the list the state belongs to: another list's page starts from its defaults.
import type { ListTabModel, SortDirection } from '@clorat/tarol-components';
import type { ListDefinition } from './lists';
import { directions, type Direction } from './map/landscape-graph';

/** What a person chose on a list: ListScreen's bindable `chosen`, `search`, `sort`, `sortDirection` and `tab`. */
export interface ListState {
    readonly chosen: Readonly<Record<string, string | null>>;
    readonly search: string;
    /** undefined: the list's default sort. */
    readonly sort: string | undefined;
    readonly direction: SortDirection | undefined;
    /** `*`: "All". */
    readonly tab: string;
}

/** The query's own names; a filter's key must be none of them (lists.test.ts). */
export const reserved: readonly string[] = ['list', 'q', 'sort', 'dir', 'tab', 'show', 'isolate', 'follow', 'hops'];

export const initialState: ListState = { chosen: {}, search: '', sort: undefined, direction: undefined, tab: '*' };

/** The state of `list` in a query string (`location.search`); the initial state when the query is another list's. */
export function readState<T>(query: string, list: ListDefinition<T>): ListState {
    const p = new URLSearchParams(query);
    if (p.get('list') !== list.key) return initialState;
    const chosen: Record<string, string | null> = {};
    for (const f of list.filters) {
        const v = p.get(f.key);
        if (v !== null) chosen[f.key] = v;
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
export function writeState<T>(list: ListDefinition<T>, state: ListState, show = false): string {
    const p = new URLSearchParams();
    for (const f of list.filters) {
        const v = state.chosen[f.key];
        if (v != null) p.set(f.key, v);
    }
    if (state.search.trim() !== '') p.set('q', state.search);
    if (state.sort !== undefined) p.set('sort', state.sort);
    if (state.direction !== undefined) p.set('dir', state.direction);
    if (state.tab !== '*') p.set('tab', state.tab);
    if (p.size === 0 && !show) return '';
    p.set('list', list.key);
    if (show) p.set('show', 'map');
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

/**
 * The rows a ListScreen over `rows` keeps for a state: the selected tab's fixed values, the chosen values and the search
 * in a column's text. This is ListScreen's own rule (tarol-components 0.1.0-preview.24, ListScreen.svelte `all` and
 * `kept`), repeated because ListScreen doesn't give its rows out; map.spec.ts checks that the map highlights as many
 * systems as the list shows. Upstream suggestion Tarol-Svelte 25 removes this copy.
 */
export function keptRows<T>(
    list: ListDefinition<T>,
    rows: readonly T[],
    state: ListState,
    tabs: readonly ListTabModel[],
): T[] {
    const fixed = Object.entries(tabs.find((x) => x.key === state.tab)?.query ?? {}).map(([key, v]) => ({
        key,
        values: (Array.isArray(v) ? (v as unknown[]) : [v]).map(String),
    }));
    const needle = state.search.trim().toLocaleLowerCase();
    return rows.filter(
        (r) =>
            fixed.every(({ key, values }) => {
                const f = list.filters.find((x) => x.key === key);
                return !f || f.values(r).some((v) => values.includes(v));
            }) &&
            list.filters.every((f) => {
                if (fixed.some((x) => x.key === f.key)) return true;
                const want = state.chosen[f.key];
                return want == null || f.values(r).includes(want);
            }) &&
            (needle === '' || list.columns.some((c) => c.text(r).toLocaleLowerCase().includes(needle))),
    );
}
