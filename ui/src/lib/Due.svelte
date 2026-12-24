<!--
  @component
  The Due list: what the server says is due now (a policy past its review day, D-13, …), each linking to its item, where it
  is done. Only what is due: the server's to-dos are on the overview (D-31). Due, never "findings": the words are the app's
  (`due.<code>`), the values the server's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import { requests, type TarolFindingsRow } from './api';
    import Incomplete from './Incomplete.svelte';
    import { due, dueCodes } from './leadership';

    const t = getMessages();
    const rows = all<TarolFindingsRow>(() => requests.tarolFindings({ code: dueCodes }));
    const items = $derived(due(rows.items));
</script>

<article>
    <h1>{t('due.title')}</h1>
    <p>{t('due.lead')}</p>
    <Incomplete lists={[rows]} />
    {#if rows.violation}
        <p role="alert">{t(rows.violation.kind === 'invalid' ? 'error.generic' : rows.violation.code)}</p>
    {:else if !rows.ready}
        <p aria-busy="true">{t('due.loading')}</p>
    {:else if items.length === 0}
        <p>{t('due.none')}</p>
    {:else}
        <ul aria-label={t('due.title')}>
            {#each items as item (`${item.code}/${item.id}`)}
                <li><a href={item.href}>{t(item.text, item.values)}</a></li>
            {/each}
        </ul>
    {/if}
</article>
