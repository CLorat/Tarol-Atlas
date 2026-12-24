<!--
  @component
  The frame of a table's page (D-121, D-123): its heading with the way back to the list, what the table does and its keys,
  "show retired ones too", and the reads' loading and failure; the table goes in its children once every read is in.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import type { Snippet } from 'svelte';
    import Incomplete from '../Incomplete.svelte';

    interface Props {
        title: string;
        /** The list's route (`#/interfaces`). */
        back: string;
        /** The whole lists the table needs (`all`); it shows once all of them are read. */
        reads: readonly { readonly ready: boolean; readonly truncated: boolean; readonly violation?: unknown }[];
        retired: boolean;
        retiredLabel: string;
        children: Snippet;
    }
    let { title, back, reads, retired = $bindable(), retiredLabel, children }: Props = $props();

    const t = getMessages();
    const failed = $derived(reads.find((r) => r.violation)?.violation as { kind: string; code?: string } | undefined);
    const ready = $derived(reads.every((r) => r.ready));
</script>

<header class="head">
    <h1>{title}</h1>
    <a href={back}>{t('table.back')}</a>
</header>
<p class="lead">{t('table.lead')}</p>
<p class="keys">{t('table.keys')}</p>
<label class="retired"><input type="checkbox" bind:checked={retired} /> {retiredLabel}</label>

<Incomplete lists={reads} />
{#if failed}
    <p role="alert">{t(failed.kind === 'error' && failed.code ? failed.code : 'error.generic')}</p>
{:else if !ready}
    <p>{t('app.loading')}</p>
{:else}
    {@render children()}
{/if}

<style>
    .head {
        display: flex;
        align-items: baseline;
        gap: var(--t-space-4);
    }
    .lead,
    .keys {
        max-width: 60rem;
        color: var(--t-color-fg-muted);
    }
    .keys {
        font-size: var(--t-text-sm);
    }
    .retired {
        display: inline-flex;
        gap: var(--t-space-2);
        align-items: center;
        margin-block-end: var(--t-space-3);
    }
</style>
