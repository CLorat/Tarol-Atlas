<!--
  @component
  Bulk edit (D-53, ADR-006 E-15): with rows selected in a list, choose one of the list's commands and its value, and run it
  for every selected row. Each row is its own change through the generated client, so each gets the model's checks; the
  summary says how many changed and lists what was refused with the model's message. The landscape reloads after the
  changes (the client's onChange).
-->
<script lang="ts" generics="T">
    import { Button, Select, getMessages } from '@clorat/tarol-design';
    import { getTarol } from '@clorat/tarol-svelte';
    import { tarol } from './api';
    import { runBulk, summary, type BulkAction, type BulkOutcome } from './bulk';
    import { commandLabel } from './commands';
    import type { Snapshot } from './landscape';

    interface Props {
        /** The rows selected, in the list's order. */
        selected: readonly T[];
        actions: readonly BulkAction<T>[];
        snapshot: Snapshot;
        /** A row's name in the summary. */
        name: (row: T) => string;
        /** Clears the selection. */
        onclear: () => void;
    }
    const { selected, actions, snapshot, name, onclear }: Props = $props();
    const t = getMessages();
    const changes = tarol(getTarol().client).changes;

    let command = $state<string | null>(null);
    let value = $state<string | null>(null);
    let running = $state(false);
    let done = $state(0);
    let outcomes = $state.raw<BulkOutcome[] | null>(null);
    const action = $derived(actions.find((a) => a.command === command));
    const options = $derived(action ? action.options(snapshot) : []);
    const result = $derived(outcomes ? summary(outcomes) : null);

    async function apply(): Promise<void> {
        if (!action || value === null) return;
        running = true;
        done = 0;
        outcomes = null;
        outcomes = await runBulk(changes, action, selected, value, name, (n) => (done = n));
        running = false;
    }
</script>

<section class="bulk" aria-label={t('bulk.title')}>
    <strong>{t('bulk.selected', { count: String(selected.length) })}</strong>
    <Select
        label={t('bulk.command')}
        options={actions.map((a) => ({ value: a.command, label: commandLabel(a.command) }))}
        value={command}
        placeholder="—"
        onchange={(e) => {
            command = e.currentTarget.value || null;
            value = null;
        }}
    />
    {#if action}
        <Select
            label={action.input}
            options={options.map((o) => ({ value: o.value === '' ? '-' : o.value, label: o.label }))}
            value={value === '' ? '-' : value}
            placeholder="—"
            onchange={(e) => {
                const v = e.currentTarget.value;
                value = v === '-' ? '' : v || null;
            }}
        />
    {/if}
    <Button
        disabled={!action || value === null || selected.length === 0}
        loading={running}
        onclick={() => void apply()}
    >
        {running
            ? t('bulk.running', { done: String(done), count: String(selected.length) })
            : t('bulk.apply', { count: String(selected.length) })}
    </Button>
    <Button variant="ghost" onclick={onclear}>{t('bulk.clear')}</Button>
    {#if result}
        <div class="summary" role="status">
            <p>{t('bulk.summary', { changed: String(result.changed), refused: String(result.refused.length) })}</p>
            {#if result.refused.length > 0}
                <ul aria-label={t('bulk.refused')}>
                    {#each result.refused as r, i (i)}
                        <li><strong>{r.item}</strong>: {t(r.code ?? 'error.generic')}</li>
                    {/each}
                </ul>
            {/if}
        </div>
    {/if}
</section>

<style>
    .bulk {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: var(--t-space-3);
        padding: var(--t-space-3);
        margin-block-end: var(--t-space-3);
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-md);
        background: var(--t-color-bg-subtle, transparent);
    }
    .summary {
        flex-basis: 100%;
    }
    .summary p,
    .summary ul {
        margin: 0;
    }
</style>
