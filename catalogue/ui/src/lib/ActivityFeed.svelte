<!--
  One filter set's feed (D-58): a change history over every object (or a system and its components) with the server's
  filters, the team's members kept among the pages read. ActivityPage re-creates it when the filters change.
-->
<script lang="ts">
    import { ChangeHistory, toCsv } from '@clorat/tarol-components';
    import { untrack } from 'svelte';
    import { Button, type Translate } from '@clorat/tarol-design';
    import { changeHistory, type ChangeHistory as HistoryState } from '@clorat/tarol-svelte';
    import { activityColumns, activityQuery, byTeam, type ActivityFilters } from './activity';
    import { limits, requests } from './api';
    import { fieldEnums } from './tarol/messages';

    interface Props {
        filters: ActivityFilters;
        /** The objects to read; empty for every object. */
        targets: readonly string[];
        /** The team's members' logins; `null` for no team filter. */
        logins: ReadonlySet<string> | null;
        names: ReadonlyMap<string, string>;
        t: Translate;
        /** Tells the page which actors the feed has seen, for its person menu. */
        onseen?: (changes: HistoryState['items']) => void;
    }
    const { filters, targets, logins, names, t, onseen }: Props = $props();

    // changeHistory reads its targets in requests of `maxTargets`, merged newest first. Without a team, "every object" is
    // one placeholder target the read leaves out (changeHistory reads nothing for none, Tarol-Svelte suggestion 38); with
    // a team, each member's login is one request as its `actor` (the audit takes one actor, Tarol-Net suggestion 11), and
    // the system's objects go along as the targets
    const every = '*';
    const query = $derived(activityQuery(filters));
    const members = $derived(logins === null ? null : [...logins].filter((l) => !filters.actor || l === filters.actor));
    const history = changeHistory(
        (q) =>
            requests.tarolAudit({
                ...query,
                ...(members === null
                    ? q.target.includes(every)
                        ? {}
                        : { target: q.target }
                    : { actor: q.target[0], ...(targets.length > 0 ? { target: targets } : {}) }),
                limit: q.limit,
                ...(q.after === undefined ? {} : { after: q.after }),
            }),
        () => members ?? (targets.length === 0 ? [every] : targets),
        // the page re-creates the feed for other filters, so the team's mode is read once
        { limits: limits.tarolAudit, limit: 200, ...(untrack(() => logins) === null ? {} : { maxTargets: 1 }) },
    );
    // the team's changes among those read; everything else as the history has it
    const shown: HistoryState = {
        get items() {
            return byTeam(history.items, logins);
        },
        get hasMore() {
            return history.hasMore;
        },
        get loading() {
            return history.loading;
        },
        get ready() {
            return history.ready;
        },
        get violation() {
            return history.violation;
        },
        get requestId() {
            return history.requestId;
        },
        get stale() {
            return history.stale;
        },
        more: () => history.more(),
        refresh: () => history.refresh(),
    };
    $effect(() => onseen?.(history.items));

    const label = (id: string): string | undefined => names.get(id);

    function download(): void {
        const csv = toCsv(activityColumns(t, names), shown.items);
        const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'activity.csv';
        a.click();
        URL.revokeObjectURL(url);
    }
</script>

<div class="bar">
    <p class="count" aria-live="polite">
        {t(shown.items.length === 1 ? 'activity.count.one' : 'activity.count.other', {
            count: shown.items.length,
        })}{#if shown.hasMore}<span class="more">{t('activity.more')}</span>{/if}
    </p>
    <Button variant="secondary" onclick={download} disabled={shown.items.length === 0}>{t('list.csv')}</Button>
</div>
<ChangeHistory history={shown} {label} enums={fieldEnums} showTarget title={t('activity.feed')} />

<style>
    .bar {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-3);
        align-items: center;
        justify-content: space-between;
        margin-block-end: var(--t-space-3);
    }
    .more {
        margin-inline-start: 0.25em;
    }
    .count {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
</style>
