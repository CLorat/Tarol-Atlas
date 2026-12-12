// Saved views per browser (ADR-005 §4 item 4, M6; O-8: per browser first). A view is a name for a list's state, kept as the
// list's query string (url-state.ts), so a saved view and a link are the same thing and a view outlives a change of the
// list's columns: what a list no longer has is ignored when it is read. Kept in localStorage under one key, newest last.

/** A saved view: its name, the list it belongs to, and the list's state as `writeState` writes it (`?list=…`). */
export interface SavedView {
    readonly name: string;
    readonly list: string;
    readonly query: string;
}

/** The localStorage key. */
export const viewsKey = 'tarol-atlas.views';

/** The longest name kept. */
export const maxName = 80;

/** The storage the views live in: localStorage, or a stand-in in tests. */
export type ViewStorage = Pick<Storage, 'getItem' | 'setItem'>;

const isView = (v: unknown): v is SavedView =>
    typeof v === 'object' &&
    v !== null &&
    typeof (v as SavedView).name === 'string' &&
    typeof (v as SavedView).list === 'string' &&
    typeof (v as SavedView).query === 'string' &&
    (v as SavedView).query.startsWith('?');

/** Every saved view; none when the storage holds nothing readable (another app's value, a hand edit). */
export function readViews(storage: ViewStorage): SavedView[] {
    try {
        const parsed: unknown = JSON.parse(storage.getItem(viewsKey) ?? '[]');
        return Array.isArray(parsed) ? parsed.filter(isView) : [];
    } catch {
        return [];
    }
}

/** The views of one list, in the order they were saved. */
export function viewsOf(views: readonly SavedView[], list: string): SavedView[] {
    return views.filter((v) => v.list === list);
}

/** The name as it is kept: white space collapsed, at most `maxName` characters; empty when nothing is left. */
export function viewName(name: string): string {
    return name.replace(/\s+/g, ' ').trim().slice(0, maxName);
}

/**
 * Saves a view and returns every view: a view of the same list with the same name (case ignored) is replaced. A state
 * without a query (the list's defaults) is no view, and an empty name is none either: both leave the views as they are.
 */
export function saveView(storage: ViewStorage, view: SavedView): SavedView[] {
    const name = viewName(view.name);
    const views = readViews(storage);
    if (name === '' || !view.query.startsWith('?')) return views;
    const same = (v: SavedView): boolean =>
        v.list === view.list && v.name.toLocaleLowerCase() === name.toLocaleLowerCase();
    const next = [...views.filter((v) => !same(v)), { name, list: view.list, query: view.query }];
    storage.setItem(viewsKey, JSON.stringify(next));
    return next;
}

/** Removes a list's view by its name and returns every view. */
export function removeView(storage: ViewStorage, list: string, name: string): SavedView[] {
    const next = readViews(storage).filter((v) => !(v.list === list && v.name === name));
    storage.setItem(viewsKey, JSON.stringify(next));
    return next;
}
