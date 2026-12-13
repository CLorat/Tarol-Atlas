<!--
  @component
  A fix in place (D-52): a button in a list row that opens the model's form of one command for that row, with the row's
  item filled in (`ids`, `fixed`) and its current values (`from`). The form is tarol-components' CommandForm, so the
  validation and the server's errors are the same as everywhere; after success the snapshot reloads (the client's
  onChange) and the row goes away once its question is answered.
-->
<script lang="ts">
    import { CommandForm } from '@clorat/tarol-components';
    import { Button, Dialog, getMessages } from '@clorat/tarol-design';
    import type { RowFix } from './questions';

    interface Props {
        fix: RowFix;
        /** The button's text and the dialog's title: the command's label. */
        label: string;
        /** What the row is about, for the button's accessible name: "Assign host: CRM/crm-db". */
        item: string;
        /** A pencil instead of the label (an edit next to a value, D-53); the accessible name stays "label: item". */
        compact?: boolean;
    }
    const { fix, label, item, compact = false }: Props = $props();
    const t = getMessages();
    let open = $state(false);
</script>

{#if compact}
    <button type="button" class="edit" aria-label="{label}: {item}" title={label} onclick={() => (open = true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16ZM14 6l4 4" /></svg>
    </button>
{:else}
    <Button variant="secondary" aria-label="{label}: {item}" onclick={() => (open = true)}>{label}</Button>
{/if}
<Dialog bind:open title={label}>
    {#if open}
        <CommandForm
            command={fix.command}
            ids={fix.ids}
            fixed={fix.fixed}
            from={() => fix.from}
            onsuccess={() => (open = false)}
        >
            {#snippet actions()}
                <Button variant="ghost" onclick={() => (open = false)}>{t('ui.cancel')}</Button>
            {/snippet}
        </CommandForm>
    {/if}
</Dialog>

<style>
    .edit {
        display: inline-flex;
        align-items: center;
        margin-inline-start: var(--t-space-2);
        padding: 2px;
        border: 1px solid transparent;
        border-radius: var(--t-radius-sm);
        background: none;
        color: var(--t-color-fg-muted);
        cursor: pointer;
        vertical-align: middle;
    }
    .edit:hover,
    .edit:focus-visible {
        color: var(--t-color-fg);
        border-color: var(--t-color-border);
    }
    .edit svg {
        inline-size: 1em;
        block-size: 1em;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linejoin: round;
    }
</style>
