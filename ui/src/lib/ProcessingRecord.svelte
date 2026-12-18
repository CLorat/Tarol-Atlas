<!--
  @component
  Record of processing (D-90, GDPR Art. 30 (1)): one entry per active process whose flows carry personal data, with its
  purpose and legal basis, the personal data and whose it is, where it comes from and goes to, the applications it goes
  through and how long they keep it. Worked out on this page from the server's lists.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        requests,
        type ApplicationsRow,
        type BusinessProcessesRow,
        type DataCategoriesRow,
        type DataProcessingsRow,
        type ProcessFlowsRow,
        type ProcessingActivitiesRow,
    } from './api';
    import { record, type Named } from './record';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const activities = query<Page<ProcessingActivitiesRow>>(() => requests.processingActivities({ limit: 200 }));
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const flows = query<Page<ProcessFlowsRow>>(() => requests.processFlows({ limit: 200 }));
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const processings = query<Page<DataProcessingsRow>>(() => requests.dataProcessings({ limit: 200 }));
    const lists = [activities, processes, flows, categories, applications, processings];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    const entries = $derived(
        record({
            activities: activities.value?.items ?? [],
            processes: processes.value?.items ?? [],
            flows: flows.value?.items ?? [],
            categories: categories.value?.items ?? [],
            applications: applications.value?.items ?? [],
            processings: processings.value?.items ?? [],
        }),
    );
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
    const separator = ', ';
</script>

{#snippet names(list: readonly Named[])}
    {#if list.length === 0}<span class="muted">{t('record.none')}</span>{:else}
        {#each list as n, i (n.id)}{#if i > 0}{separator}{/if}<a href={n.href}>{n.name}</a>{/each}
    {/if}
{/snippet}

<article class="record">
    <h1>{t('record.title')}</h1>
    <p>{t('record.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('record.loading')}</p>
    {:else if entries.length === 0}
        <p>{t('record.empty')}</p>
    {:else}
        {#each entries as entry (entry.process.id)}
            <section aria-labelledby="record-{entry.process.id}">
                <h2 id="record-{entry.process.id}"><a href={entry.process.href}>{entry.process.name}</a></h2>
                <dl>
                    <dt>{t('record.purpose')}</dt>
                    <dd>
                        {#if entry.purpose}{entry.purpose}{:else}<span class="badge">{t('record.missing')}</span>{/if}
                    </dd>
                    <dt>{t('record.basis')}</dt>
                    <dd>
                        {#if entry.basis}{label(`enum.LegalBasis.${entry.basis}`)}{:else}<span class="badge">
                                {t('record.missing')}
                            </span>{/if}
                    </dd>
                    <dt>{t('record.categories')}</dt>
                    <dd>
                        {#each entry.categories as c, i (c.id)}{#if i > 0}{separator}{/if}<a href={c.href}>
                                {c.name}
                            </a>{#if c.special}
                                ({t('record.special')}){/if}{/each}
                    </dd>
                    <dt>{t('record.subjects')}</dt>
                    <dd>{entry.subjects.map((s) => label(`enum.DataSubject.${s}`)).join(', ') || '–'}</dd>
                    <dt>{t('record.sources')}</dt>
                    <dd>{@render names(entry.sources)}</dd>
                    <dt>{t('record.recipients')}</dt>
                    <dd>{@render names(entry.recipients)}</dd>
                    <dt>{t('record.applications')}</dt>
                    <dd>{@render names(entry.applications)}</dd>
                    <dt>{t('record.retention')}</dt>
                    <dd>
                        {#if entry.retention.length === 0}<span class="muted">{t('record.noRetention')}</span>{:else}
                            {#each entry.retention as r (`${r.application} ${r.category}`)}
                                <div>{t('record.keptFor', r)}</div>
                            {/each}
                        {/if}
                    </dd>
                </dl>
            </section>
        {/each}
    {/if}
</article>

<style>
    .record {
        max-width: 72rem;
    }
    dl {
        display: grid;
        grid-template-columns: minmax(10rem, max-content) 1fr;
        gap: var(--t-space-1) var(--t-space-3);
    }
    dt {
        font-weight: 600;
    }
    dd {
        margin: 0;
    }
    section {
        border-bottom: 1px solid var(--t-color-border);
        padding-bottom: var(--t-space-2);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
    .badge {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-1, 4px);
        padding: 0 var(--t-space-1);
        font-size: 0.875em;
    }
</style>
