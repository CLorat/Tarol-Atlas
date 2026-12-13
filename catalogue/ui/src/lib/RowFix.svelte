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
    }
    const { fix, label, item }: Props = $props();
    const t = getMessages();
    let open = $state(false);
</script>

<Button variant="secondary" aria-label="{label}: {item}" onclick={() => (open = true)}>{label}</Button>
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
