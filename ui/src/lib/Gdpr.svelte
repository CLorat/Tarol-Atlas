<!--
  @component
  GDPR (D-80): every data category that is personal data, with whose it is and whether it is a special category (Art. 9),
  and where it is stored and processed, each use with its purpose, legal basis (Art. 6) and how long it is kept; close to a
  record of processing activities (Art. 30). Below, personal data an interface carries into a data store that doesn't
  declare storing it: worked out on this page, since the model can't say it yet (upstream suggestion 77). The other to-dos
  (no legal basis, no retention, a special category without a purpose) are the server's, on the overview.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        requests,
        type DataCategoriesRow,
        type DataProcessingsRow,
        type DataStoragesRow,
        type InterfacesRow,
    } from './api';
    import { gdpr, type GdprUse } from './gdpr';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const storages = query<Page<DataStoragesRow>>(() => requests.dataStorages({ limit: 200 }));
    const processings = query<Page<DataProcessingsRow>>(() => requests.dataProcessings({ limit: 200 }));
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const lists = [categories, storages, processings, interfaces];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    const record = $derived(
        gdpr({
            categories: categories.value?.items ?? [],
            storages: storages.value?.items ?? [],
            processings: processings.value?.items ?? [],
            interfaces: interfaces.value?.items ?? [],
        }),
    );
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
</script>

<article class="gdpr">
    <h1>{t('gdpr.title')}</h1>
    <p>{t('gdpr.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('gdpr.loading')}</p>
    {:else}
        <section aria-labelledby="gdpr-record">
            <h2 id="gdpr-record">{t('gdpr.record')}</h2>
            {#if record.categories.length === 0}
                <p>{t('gdpr.empty')}</p>
            {:else}
                <table aria-labelledby="gdpr-record">
                    <thead>
                        <tr>
                            <th scope="col">{t('gdpr.category')}</th>
                            <th scope="col">{t('gdpr.where')}</th>
                            <th scope="col">{t('gdpr.purpose')}</th>
                            <th scope="col">{t('gdpr.basis')}</th>
                            <th scope="col">{t('gdpr.keptFor')}</th>
                        </tr>
                    </thead>
                    {#each record.categories as c (c.id)}
                        <tbody>
                            <tr>
                                <th scope="rowgroup" rowspan={Math.max(c.uses.length, 1)}>
                                    <a href="#/data-categories/{c.id}">{c.name}</a>
                                    {#if c.special}<span class="special">{t('gdpr.special')}</span>{/if}
                                    <div class="muted">
                                        {c.subjects.map((s) => label(`enum.DataSubject.${s}`)).join(', ')}
                                    </div>
                                </th>
                                {#if c.uses.length === 0}
                                    <td colspan="4" class="muted">{t('gdpr.unused')}</td>
                                {:else}
                                    {#each c.uses.slice(0, 1) as u (u.id)}{@render use(u)}{/each}
                                {/if}
                            </tr>
                            {#each c.uses.slice(1) as u (u.id)}
                                <tr>{@render use(u)}</tr>
                            {/each}
                        </tbody>
                    {/each}
                </table>
            {/if}
        </section>
        <section aria-labelledby="gdpr-undeclared">
            <h2 id="gdpr-undeclared">{t('gdpr.undeclared')}</h2>
            <p class="muted">{t('gdpr.undeclaredLead')}</p>
            {#if record.undeclared.length === 0}
                <p>{t('gdpr.undeclaredNone')}</p>
            {:else}
                <ul>
                    {#each record.undeclared as u (`${u.interfaceId} ${u.categoryId}`)}
                        <li>
                            {t('gdpr.undeclaredItem', {
                                category: u.categoryName,
                                store: u.storeName,
                            })}
                            (<a href="#/interfaces/{u.interfaceId}">{u.interfaceName}</a>)
                        </li>
                    {/each}
                </ul>
            {/if}
        </section>
    {/if}
</article>

{#snippet use(u: GdprUse)}
    <td>
        <a href={u.href}>{t(u.kind === 'stored' ? 'gdpr.storedIn' : 'gdpr.processedBy')}</a>
        <a href={u.where.href}>{u.where.name}</a>
    </td>
    <td>
        {#if u.purpose}{u.purpose}{:else}<span class="muted">{t('gdpr.none')}</span>{/if}
    </td>
    <td>
        {#if u.basis}{label(`enum.LegalBasis.${u.basis}`)}{:else}<span class="muted">{t('gdpr.none')}</span>{/if}
    </td>
    <td>
        {#if u.keptFor}{u.keptFor}{:else}<span class="muted">{t('gdpr.none')}</span>{/if}
    </td>
{/snippet}

<style>
    .gdpr {
        max-width: 72rem;
    }
    table {
        border-collapse: collapse;
        width: 100%;
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    th[scope='rowgroup'] {
        font-weight: normal;
    }
    .special {
        margin-left: var(--t-space-1);
        font-size: 0.85em;
        color: var(--t-color-fg-muted);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
</style>
