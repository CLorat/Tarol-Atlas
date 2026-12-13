<!--
  @component
  The notes pinned to an item (D-47), the newest first, with their author and date; an editor pins a new one and unpins
  one that no longer holds. The snapshot reloads after a change (the client's onChange), so the list follows.
-->
<script lang="ts">
    import { Button, getMessages } from '@clorat/tarol-design';
    import { action } from '@clorat/tarol-svelte';
    import { requests, type NoteId, type NotesRow } from '../api';

    interface Props {
        /** The item's id. */
        about: string;
        notes: readonly NotesRow[];
        /** May pin and unpin (the server decides). */
        canEdit: boolean;
    }
    const { about, notes, canEdit }: Props = $props();
    const t = getMessages();
    const pin = action(requests.pinNote);
    const unpin = action(requests.unpinNote);
    let text = $state('');
    const uid = $props.id();

    async function add(e: SubmitEvent): Promise<void> {
        e.preventDefault();
        if (text.trim() === '') return;
        const result = await pin.run({ about, text: text.trim() });
        if (result?.ok) text = '';
    }
</script>

<section class="notes" aria-labelledby="notes-{uid}">
    <h2 id="notes-{uid}">{t('notes.title')}</h2>
    {#if notes.length === 0}
        <p class="none">{t('notes.none')}</p>
    {:else}
        <ul>
            {#each notes as n (n.id)}
                <li class="note">
                    <span aria-hidden="true">📌</span>
                    <span class="text">{n.text}</span>
                    <span class="by">{t('notes.by', { author: n.author, date: n.at.slice(0, 10) })}</span>
                    {#if canEdit}
                        <Button
                            variant="ghost"
                            onclick={() => void unpin.run({ note: n.id as NoteId })}
                            aria-label={t('notes.unpinOne', { text: n.text })}
                        >
                            {t('notes.unpin')}
                        </Button>
                    {/if}
                </li>
            {/each}
        </ul>
    {/if}
    {#if canEdit}
        <form onsubmit={(e) => void add(e)}>
            <label for="note-{uid}">{t('notes.new')}</label>
            <textarea id="note-{uid}" rows="2" maxlength="1000" bind:value={text}></textarea>
            <Button type="submit" variant="secondary" loading={pin.pending}>{t('notes.pin')}</Button>
            {#if pin.code}<p role="alert">{t(pin.code)}</p>{/if}
        </form>
    {/if}
</section>

<style>
    .notes ul {
        list-style: none;
        margin: 0 0 var(--t-space-2);
        padding: 0;
    }
    .note {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2);
        align-items: baseline;
        padding: var(--t-space-1) 0;
        border-block-end: 1px solid var(--t-color-border);
    }
    .text {
        flex: 1 1 16rem;
    }
    .by,
    .none {
        font-size: 0.875rem;
        color: var(--t-color-text-muted);
    }
    form {
        display: grid;
        gap: var(--t-space-1);
        max-inline-size: 40rem;
    }
    textarea {
        font: inherit;
    }
    form :global(button) {
        justify-self: start;
    }
</style>
