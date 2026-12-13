<!--
  @component
  The process landscape: the active business areas as a process map (D-6) — management on top, the value-creating core in
  the middle as one flow from the customer's need to the customer, the supporting areas below. Every area and process links
  to its page; changes happen there.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import type { AreaKind } from './api';
    import { requests, type BusinessAreasRow, type BusinessProcessesRow } from './api';
    import { landscape } from './landscape';

    const t = getMessages();
    const areas = query<Page<BusinessAreasRow>>(() => requests.businessAreas({ limit: 200 }));
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const failed = $derived(areas.violation ?? processes.violation);
    const ready = $derived(areas.value !== undefined && processes.value !== undefined);
    const map = $derived(landscape(areas.value?.items ?? [], processes.value?.items ?? []));
    const bands: readonly AreaKind[] = ['Management', 'Core', 'Supporting'];
</script>

<article class="landscape">
    <h1>{t('landscape.title')}</h1>
    <p class="lead">{t('landscape.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('landscape.loading')}</p>
    {:else}
        {#each bands as kind (kind)}
            <section class="band {kind.toLowerCase()}" aria-labelledby="band-{kind}">
                <h2 id="band-{kind}">{t(`landscape.band.${kind}`)}</h2>
                {#if map[kind].length === 0}
                    <p>{t('landscape.empty')}</p>
                {:else}
                    <div class={kind === 'Core' ? 'flow' : 'areas'}>
                        {#if kind === 'Core'}<span class="end">{t('landscape.need')}</span>{/if}
                        <ul class="area-list">
                            {#each map[kind] as area (area.id)}
                                <li class="area">
                                    <h3><a href="#/business-areas/{area.id}">{area.name}</a></h3>
                                    {#if area.processes.length === 0}
                                        <p class="none">{t('landscape.noProcesses')}</p>
                                    {:else}
                                        <ul
                                            class="processes"
                                            aria-label={t('landscape.processesOf', { area: area.name })}
                                        >
                                            {#each area.processes as p (p.id)}
                                                <li><a href="#/processes/{p.id}">{p.name}</a></li>
                                            {/each}
                                        </ul>
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                        {#if kind === 'Core'}<span class="end">{t('landscape.customer')}</span>{/if}
                    </div>
                {/if}
            </section>
        {/each}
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
    .core {
        border-width: 2px;
        border-color: var(--t-color-accent);
    }
    .flow {
        display: flex;
        align-items: stretch;
        gap: var(--t-space-3);
    }
    .flow .area-list {
        flex: 1;
        flex-direction: column;
    }
    .end {
        writing-mode: vertical-rl;
        transform: rotate(180deg);
        text-align: center;
        font-weight: 600;
        color: var(--t-color-fg-muted);
    }
    .area-list {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-3);
        list-style: none;
        margin: 0;
        padding: 0;
    }
    .area {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        padding: var(--t-space-2) var(--t-space-3);
        min-width: 12rem;
    }
    .area h3 {
        margin: 0 0 var(--t-space-2);
        font-size: var(--t-text-md);
    }
    .processes {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2);
        list-style: none;
        margin: 0;
        padding: 0;
    }
    .processes li {
        border: 1px solid var(--t-color-border);
        border-radius: 999px;
        padding: 0 var(--t-space-3);
    }
    .flow .processes li {
        border-radius: 0;
        clip-path: polygon(0 0, calc(100% - 0.6rem) 0, 100% 50%, calc(100% - 0.6rem) 100%, 0 100%, 0.6rem 50%);
        padding: var(--t-space-1) var(--t-space-4);
        background: var(--t-color-bg-muted);
        border: none;
    }
    .none {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
</style>
