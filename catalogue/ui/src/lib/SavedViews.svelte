<!--
  @component
  A list's saved views (ADR-005 M6, per browser): each a link to the list with its state, which applies the state in place,
  with a button that removes it; "Save view" names the list's current state. Kept in localStorage (saved-views.ts).
-->
<script lang="ts">
    import { Button, getMessages, TextField } from '@clorat/tarol-design';
    import { readViews, removeView, saveView, viewName, viewsOf, type SavedView } from './saved-views';

    interface Props {
        /** The list's key (`components`). */
        list: string;
        /** The list's current state as a query (`writeState`); empty for its defaults, which are no view. */
        query: string;
        /** Applies a view's state to the list. */
        onapply: (query: string) => void;
    }

    const { list, query, onapply }: Props = $props();
    const t = getMessages();
    let views = $state<SavedView[]>(readViews(localStorage));
    const mine = $derived(viewsOf(views, list));
    let naming = $state(false);
    let name = $state<string | null>('');
    const replaces = $derived(
        mine.some((v) => v.name.toLocaleLowerCase() === viewName(name ?? '').toLocaleLowerCase()),
    );

    function save(e: SubmitEvent): void {
        e.preventDefault();
        if (viewName(name ?? '') === '') return;
        views = saveView(localStorage, { name: name ?? '', list, query });
        naming = false;
        name = '';
    }
    function open(e: MouseEvent, view: SavedView): void {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // a new tab: the link
        e.preventDefault();
        onapply(view.query);
    }
</script>

<section class="views" aria-label={t('views.label')}>
    {#if mine.length > 0}
        <ul>
            {#each mine as view (view.name)}
                <li>
                    <a
                        href="{view.query}{location.hash}"
                        onclick={(e) => {
                            open(e, view);
                        }}
                        aria-current={view.query === query ? 'true' : undefined}
                    >
                        {view.name}
                    </a>
                    <button
                        type="button"
                        class="remove"
                        aria-label={t('views.remove', { name: view.name })}
                        title={t('views.remove', { name: view.name })}
                        onclick={() => (views = removeView(localStorage, list, view.name))}
                    >
                        ×
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
    {#if naming}
        <form onsubmit={save}>
            <TextField
                label={t('views.name')}
                bind:value={name}
                maxlength={80}
                hint={replaces ? t('views.replaces') : undefined}
                autofocus
            />
            <Button type="submit" disabled={viewName(name ?? '') === ''}>{t('views.save')}</Button>
            <Button variant="ghost" onclick={() => (naming = false)}>{t('views.cancel')}</Button>
        </form>
    {:else}
        <Button
            variant="secondary"
            disabled={query === ''}
            title={query === '' ? t('views.nothing') : undefined}
            onclick={() => (naming = true)}
        >
            {t('views.saveAs')}
        </Button>
    {/if}
</section>

<style>
    .views {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: var(--t-space-2);
    }
    ul {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2);
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: inline-flex;
        align-items: center;
        border: 1px solid var(--t-color-border-strong);
        border-radius: 999px;
        padding-inline-start: var(--t-space-3);
    }
    li a {
        color: var(--t-color-fg);
        text-decoration: none;
    }
    li a[aria-current='true'] {
        font-weight: var(--t-weight-medium);
        color: var(--t-color-accent);
    }
    .remove {
        min-inline-size: var(--t-control-height);
        min-block-size: var(--t-control-height);
        border: 0;
        background: none;
        color: var(--t-color-fg-muted);
        font: inherit;
        cursor: pointer;
        border-radius: 999px;
    }
    .remove:focus-visible,
    li a:focus-visible {
        outline: 2px solid var(--t-color-focus);
        outline-offset: 1px;
    }
    form {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: var(--t-space-2);
    }
</style>
