<!--
  @component
  The scope statements: one link per active scope to its printable statement (the generated scope page can't link it yet,
  Tarol-Svelte 49).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import { requests, type ScopesRow } from './api';
    import Incomplete from './Incomplete.svelte';

    const t = getMessages();
    const scopes = all<ScopesRow>(() => requests.scopes({ state: 'Active' }));
</script>

<article>
    <h1>{t('statements.title')}</h1>
    <p>{t('statements.lead')}</p>
    <Incomplete lists={[scopes]} />
    {#if scopes.violation}
        <p role="alert">{t(scopes.violation.kind === 'invalid' ? 'error.generic' : scopes.violation.code)}</p>
    {:else if !scopes.ready}
        <p aria-busy="true">{t('statement.loading')}</p>
    {:else if scopes.items.length === 0}
        <p>{t('statements.none')} <a href="#/scopes">{t('statements.set')}</a></p>
    {:else}
        <ul>
            {#each scopes.items as s (s.id)}
                <li>
                    <a href="#/scopes/{s.id}/statement">{s.name}</a>
                </li>
            {/each}
        </ul>
    {/if}
</article>
