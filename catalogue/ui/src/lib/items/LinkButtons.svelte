<!--
  @component
  An item's typed links (D-47) as buttons: the runbook first, then the monitoring dashboard, the logs, the ticket queue, the
  repository, the documentation and the rest. Each opens its address in a new tab.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import type { DocLink, LinkTarget } from '../api';

    interface Props {
        links: readonly DocLink[];
        /** Smaller, for a table cell. */
        compact?: boolean;
    }
    const { links, compact = false }: Props = $props();
    const t = getMessages();
    const order: readonly LinkTarget[] = [
        'Runbook',
        'Monitoring',
        'Logs',
        'Tickets',
        'Repository',
        'Documentation',
        'Other',
    ];
    const sorted = $derived(
        [...links].sort((a, b) => order.indexOf(a.target) - order.indexOf(b.target) || a.title.localeCompare(b.title)),
    );
</script>

{#if sorted.length > 0}
    <ul class="links" class:compact aria-label={t('links.label')}>
        {#each sorted as l (l.url)}
            <li>
                <a class="link-button" href={l.url} target="_blank" rel="noopener noreferrer">
                    <span class="kind">{t(`enum.LinkTarget.${l.target}`)}</span>
                    {l.title}
                </a>
            </li>
        {/each}
    </ul>
{/if}

<style>
    .links {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2);
        list-style: none;
        margin: 0 0 var(--t-space-3);
        padding: 0;
    }
    .link-button {
        display: inline-flex;
        gap: var(--t-space-1);
        align-items: baseline;
        border: 1px solid var(--t-color-border-strong);
        border-radius: var(--t-radius-2, 6px);
        padding: var(--t-space-1) var(--t-space-2);
        text-decoration: none;
        color: var(--t-color-link, inherit);
    }
    .link-button:hover {
        background: var(--t-color-surface-2, transparent);
    }
    .kind {
        font-size: 0.8em;
        color: var(--t-color-text-muted);
    }
    .compact {
        margin: 0;
    }
    .compact .link-button {
        padding: 0 var(--t-space-1);
        font-size: 0.875rem;
    }
</style>
