<!--
  @component
  Statement of applicability (D-87): pick a regime and see each clause in force, whether it applies (and why not), and the
  requirements in force that cover it; an applicable clause nothing covers is marked. Worked out on this page from the
  server's lists of regimes, clauses and requirements.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import { requests, type ClausesRow, type RegimesRow, type RequirementsRow } from './api';
    import { soa } from './soa';

    const t = getMessages();
    const regimes = query<Page<RegimesRow>>(() => requests.regimes({ limit: 200 }));
    const clauses = query<Page<ClausesRow>>(() => requests.clauses({ limit: 200 }));
    const requirements = query<Page<RequirementsRow>>(() => requests.requirements({ limit: 200 }));
    const lists = [regimes, clauses, requirements];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    // the followed regimes that have clauses, by name; the first is chosen until the reader picks another
    const withClauses = $derived(
        (regimes.value?.items ?? [])
            .filter((g) => g.state === 'Active' && (clauses.value?.items ?? []).some((c) => c.regime === g.id))
            .sort((a, b) => a.name.localeCompare(b.name)),
    );
    let picked = $state('');
    const regime = $derived(picked !== '' ? picked : (withClauses[0]?.id ?? ''));
    const result = $derived(soa(regime, clauses.value?.items ?? [], requirements.value?.items ?? []));
</script>

<article class="soa">
    <h1>{t('soa.title')}</h1>
    <p>{t('soa.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('soa.loading')}</p>
    {:else if withClauses.length === 0}
        <p>{t('soa.empty')}</p>
    {:else}
        <label>
            {t('soa.regime')}
            <select bind:value={picked}>
                {#each withClauses as g (g.id)}
                    <option value={g.id} selected={g.id === regime}>{g.name}</option>
                {/each}
            </select>
        </label>
        <p role="status">
            {t('soa.summary', {
                applicable: result.applicable,
                covered: result.covered,
                uncovered: result.uncovered,
                excluded: result.excluded,
            })}
        </p>
        <table aria-label={t('soa.title')}>
            <thead>
                <tr>
                    <th scope="col">{t('soa.code')}</th>
                    <th scope="col">{t('soa.clause')}</th>
                    <th scope="col">{t('soa.applies')}</th>
                    <th scope="col">{t('soa.coveredBy')}</th>
                </tr>
            </thead>
            <tbody>
                {#each result.rows as row (row.clause.id)}
                    <tr class:muted={!row.applies}>
                        <td>{row.clause.code}</td>
                        <td><a href="#/clauses/{row.clause.id}">{row.clause.title}</a></td>
                        <td>
                            {#if row.applies}{t('soa.yes')}{:else}
                                {t('soa.no')}
                                {#if row.clause.justification}<div>{row.clause.justification}</div>{/if}
                            {/if}
                        </td>
                        <td>
                            {#if !row.applies}–{:else if row.coveredBy.length === 0}
                                <span class="badge">{t('soa.notCovered')}</span>
                            {:else}
                                {#each row.coveredBy as q (q.id)}
                                    <div><a href="#/requirements/{q.id}">{q.title}</a></div>
                                {/each}
                            {/if}
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
</article>

<style>
    .soa {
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
