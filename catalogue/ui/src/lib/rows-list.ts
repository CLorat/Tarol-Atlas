import type { List } from '@clorat/tarol-svelte';

/**
 * Rows in memory as tarol-components' `DataTable` takes them (a `List` from `list(...)`): no paging, no revalidation.
 * Stop-gap until DataTable takes plain rows (catalogue/docs/upstream/tarol-svelte-01-list-screen.md).
 */
export function rowsList<T>(rows: () => readonly T[], loading: () => boolean): List<T> {
    return {
        get items() {
            return rows();
        },
        get total() {
            return rows().length;
        },
        hasMore: false,
        get loading() {
            return loading();
        },
        ready: true,
        violation: undefined,
        requestId: undefined,
        stale: false,
        more: () => Promise.resolve(),
        patch: () => () => undefined,
        refresh: () => Promise.resolve(),
    };
}
