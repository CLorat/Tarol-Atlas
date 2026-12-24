<!--
  @component
  The change history of one item, beside its fields on the detail page (D-132): every change with its time, who made it and
  the values before and after, newest first, from `/api/history`. The list, its labels (the model's `event.…`, `field.…`
  and `enum.…` texts) and its loading, empty and error states are Tarol-Svelte's `ChangeHistory`. An id in a value is named
  by the item it refers to: the lists of those aggregates are read once the history shows such an id, whole, and only those.
-->
<script lang="ts">
    import { readAll } from '@clorat/tarol-client';
    import { batchLabels, ChangeHistory } from '@clorat/tarol-components';
    import { getMessages } from '@clorat/tarol-design';
    import { changeHistory, getTarol, type ReadRequest } from '@clorat/tarol-svelte';
    import { limits, requests } from './api';
    import { referencedIds, rowNames } from './history';
    import { fieldEnums } from './tarol/messages';
    import { pickers, reads } from './tarol/screens';

    interface Props {
        /** The item's id. */
        id: string;
        /** The signed-in person (their actor id and the name to show), so their own changes carry their name. */
        self?: { readonly id: string; readonly name: string } | undefined;
        /** The locale of dates and numbers, as on the generated pages. */
        locale?: string | undefined;
    }
    let { id, self, locale }: Props = $props();

    const t = getMessages();
    const { client } = getTarol();
    const history = changeHistory(requests.tarolAudit, () => [id], { limits: limits.tarolAudit });

    // an aggregate's names, read once per page: its picker's list, whole (a failed or cut read names what it has)
    const lists: Record<string, Promise<ReadonlyMap<string, string>> | undefined> = {};
    const builds = requests as unknown as Readonly<Record<string, (() => ReadRequest) | undefined>>;
    const namesOf = (aggregate: string): Promise<ReadonlyMap<string, string>> =>
        (lists[aggregate] ??= (async () => {
            const picker = (pickers as Readonly<Record<string, { list: string; label: string } | undefined>>)[
                aggregate
            ];
            const path = picker ? builds[picker.list]?.().path : undefined;
            if (!picker || path === undefined) return new Map<string, string>();
            const rows = await readAll<Readonly<Record<string, unknown>>>(client, path);
            return rows.ok ? rowNames(rows.value.items, picker.label) : new Map<string, string>();
        })());
    const label = batchLabels(async (ids) => {
        const out: Record<string, string> = {};
        if (self && ids.includes(self.id)) out[self.id] = self.name;
        const referenced = referencedIds(history.items, reads);
        for (const i of ids) {
            const aggregate = referenced.get(i);
            const name = aggregate === undefined ? undefined : (await namesOf(aggregate)).get(i);
            if (name !== undefined) out[i] = name;
        }
        return out;
    });
</script>

<section class="history" aria-labelledby="history-title">
    <h2 id="history-title">{t('ui.history')}</h2>
    <ChangeHistory {history} {label} enums={fieldEnums} {locale} />
</section>

<style>
    h2 {
        margin: 0 0 var(--t-space-3);
        font-size: var(--t-text-lg);
    }
</style>
