<!--
  @component
  The notice of a page that works on whole lists (`all`): shown when one of them has more rows than a read takes, so what the
  page counts, joins or draws is then only a part. A read that failed is the page's own alert.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';

    interface Props {
        /** The page's whole-list reads. */
        lists: readonly { readonly truncated: boolean }[];
    }
    let { lists }: Props = $props();

    const t = getMessages();
</script>

{#if lists.some((l) => l.truncated)}
    <p class="incomplete" role="note">{t('list.incomplete')}</p>
{/if}

<style>
    .incomplete {
        max-width: 60rem;
        padding: var(--t-space-2) var(--t-space-3);
        border: 1px solid var(--t-color-warning);
        border-radius: var(--t-radius-1);
        color: var(--t-color-warning);
        font-weight: var(--t-weight-medium);
    }
</style>
