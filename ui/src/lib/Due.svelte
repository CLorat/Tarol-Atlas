<!--
  @component
  The Due list: what the server says is due now (a policy past its review day, D-13), each linking to its item, where it is
  done. Due, never "findings": the words are the app's (`due.<code>`), the values the server's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import { requests, type TarolFindingsRow } from './api';
    import { due } from './leadership';

    const t = getMessages();
    const rows = query<Page<TarolFindingsRow>>(() => requests.tarolFindings({ limit: 200 }));
    const items = $derived(due(rows.value?.items ?? []));
</script>

<article>
    <h1>{t('due.title')}</h1>
    <p>{t('due.lead')}</p>
    {#if rows.violation}
        <p role="alert">{t(rows.violation.kind === 'invalid' ? 'error.generic' : rows.violation.code)}</p>
    {:else if rows.value === undefined}
        <p aria-busy="true">{t('due.loading')}</p>
    {:else if items.length === 0}
        <p>{t('due.none')}</p>
    {:else}
        <ul aria-label={t('due.title')}>
            {#each items as item (`${item.code}/${item.id}`)}
                <li><a href={item.href}>{t(`due.${item.code}`, item.values)}</a></li>
            {/each}
        </ul>
    {/if}
</article>
