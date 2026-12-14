<!--
  @component
  The process landscape (D-6, D-19): the management processes on top, the value-creating processes in the middle as one
  pillar per business domain between the customer's need and the customer, the supporting processes below. A process shows
  its area and, outside the pillars, the domains it supports. A domain's subdomains (D-25) are grouped inside its pillar,
  each with its own processes. Every process links to its page; changes happen there.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import { requests, type BusinessAreasRow, type BusinessDomainsRow, type BusinessProcessesRow } from './api';
    import { landscape, type LandscapeProcess } from './landscape';

    const t = getMessages();
    const domains = query<Page<BusinessDomainsRow>>(() => requests.businessDomains({ limit: 200 }));
    const areas = query<Page<BusinessAreasRow>>(() => requests.businessAreas({ limit: 200 }));
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const failed = $derived(domains.violation ?? areas.violation ?? processes.violation);
    const ready = $derived(domains.value !== undefined && areas.value !== undefined && processes.value !== undefined);
    const map = $derived(landscape(domains.value?.items ?? [], areas.value?.items ?? [], processes.value?.items ?? []));
</script>

{#snippet chain(domain: string, list: readonly LandscapeProcess[])}
    <ul class="chain" aria-label={t('landscape.processesOf', { domain })}>
        {#each list as p (p.id)}
            <li>
                <a href="#/processes/{p.id}">{p.name}</a>
                {#if p.area}<span class="meta">{p.area}</span>{/if}
            </li>
        {/each}
    </ul>
{/snippet}

{#snippet band(kind: 'Management' | 'Supporting', list: readonly LandscapeProcess[])}
    <section class="band {kind.toLowerCase()}" aria-labelledby="band-{kind}">
        <h2 id="band-{kind}">{t(`landscape.band.${kind}`)}</h2>
        {#if list.length === 0}
            <p class="none">{t('landscape.empty')}</p>
        {:else}
            <ul class="processes" aria-label={t(`landscape.band.${kind}`)}>
                {#each list as p (p.id)}
                    <li>
                        <a href="#/processes/{p.id}">{p.name}</a>
                        <span class="meta">{[p.area, p.domains.join(', ')].filter((x) => x).join(' · ')}</span>
                    </li>
                {/each}
            </ul>
        {/if}
    </section>
{/snippet}

<article class="landscape">
    <h1>{t('landscape.title')}</h1>
    <p class="lead">{t('landscape.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('landscape.loading')}</p>
    {:else}
        {@render band('Management', map.Management)}
        <section class="band value" aria-labelledby="band-value">
            <h2 id="band-value">{t('landscape.band.ValueCreating')}</h2>
            {#if map.pillars.length === 0}
                <p class="none">{t('landscape.noDomains')}</p>
            {:else}
                <div class="flow">
                    <span class="end">{t('landscape.need')}</span>
                    <ul class="pillars">
                        {#each map.pillars as d (d.id)}
                            <li class="pillar">
                                <h3><a href="#/business-domains/{d.id}">{d.name}</a></h3>
                                {#if d.processes.length > 0}
                                    {@render chain(d.name, d.processes)}
                                {:else if d.subdomains.length === 0}
                                    <p class="none">{t('landscape.noProcesses')}</p>
                                {/if}
                                {#if d.subdomains.length > 0}
                                    <ul class="subdomains" aria-label={t('landscape.subdomainsOf', { domain: d.name })}>
                                        {#each d.subdomains as s (s.id)}
                                            <li class="subdomain">
                                                <h4><a href="#/business-domains/{s.id}">{s.name}</a></h4>
                                                {#if s.processes.length === 0}
                                                    <p class="none">{t('landscape.noProcesses')}</p>
                                                {:else}
                                                    {@render chain(s.name, s.processes)}
                                                {/if}
                                            </li>
                                        {/each}
                                    </ul>
                                {/if}
                            </li>
                        {/each}
                    </ul>
                    <span class="end">{t('landscape.customer')}</span>
                </div>
            {/if}
        </section>
        {@render band('Supporting', map.Supporting)}
    {/if}
</article>

<style>
    .landscape {
        max-width: 72rem;
    }
    .lead {
        max-width: 48rem;
        color: var(--t-color-fg-muted);
    }
    .band {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        padding: var(--t-space-3) var(--t-space-4);
        margin-block: var(--t-space-3);
    }
    .band h2 {
        margin-block: 0 var(--t-space-2);
        font-size: var(--t-text-lg);
    }
    .value {
        border-width: 2px;
        border-color: var(--t-color-accent);
    }
    .flow {
        display: flex;
        align-items: stretch;
        gap: var(--t-space-3);
    }
    .end {
        writing-mode: vertical-rl;
        transform: rotate(180deg);
        text-align: center;
        font-weight: 600;
        color: var(--t-color-fg-muted);
    }
    .pillars {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: var(--t-space-3);
        list-style: none;
        margin: 0;
        padding: 0;
    }
    .pillar {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        padding: var(--t-space-2) var(--t-space-3);
    }
    .pillar h3 {
        margin: 0 0 var(--t-space-2);
        font-size: var(--t-text-md);
    }
    .subdomains {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-3);
        list-style: none;
        margin: var(--t-space-2) 0 0;
        padding: 0;
    }
    .subdomain {
        flex: 1 1 18rem;
        border-inline-start: 3px solid var(--t-color-border);
        padding-inline-start: var(--t-space-3);
    }
    .subdomain h4 {
        margin: 0 0 var(--t-space-2);
        font-size: var(--t-text-sm);
    }
    .processes,
    .chain {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2);
        list-style: none;
        margin: 0;
        padding: 0;
    }
    .processes li {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        padding: var(--t-space-1) var(--t-space-3);
        display: flex;
        flex-direction: column;
    }
    .chain li {
        clip-path: polygon(0 0, calc(100% - 0.6rem) 0, 100% 50%, calc(100% - 0.6rem) 100%, 0 100%, 0.6rem 50%);
        padding: var(--t-space-1) var(--t-space-4);
        background: var(--t-color-bg-muted);
        display: flex;
        flex-direction: column;
    }
    .meta {
        font-size: var(--t-text-sm);
        color: var(--t-color-fg-muted);
    }
    .none {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
</style>
